/**
 * Doctor–Patient Conversation Transcription Agent
 *
 * Supports 12 Indian languages using a tiered model chain:
 *
 *   Tier 0 — OpenAI Whisper (local via whisper.cpp or @xenova/transformers)
 *             FREE, runs on CPU, handles Hindi/Tamil/Telugu/Kannada/Malayalam
 *             GitHub: ggerganov/whisper.cpp (C++ port, 150MB model)
 *
 *   Tier 1 — OpenAI Whisper API (cloud, $0.006/minute, great multilingual)
 *             Handles most Indian languages with high accuracy
 *
 *   Tier 2 — Sarvam AI (Indian-built, SOTA for Indian languages, $0.002/min)
 *             GitHub: sarvamai/sarvam-2b-v0.5 (open model on HuggingFace)
 *             API: https://api.sarvam.ai — specifically built for:
 *             Hindi, Bengali, Gujarati, Kannada, Malayalam, Marathi,
 *             Odia, Punjabi, Tamil, Telugu, Urdu + English
 *
 * Fallback: Return placeholder text + flag for doctor manual entry
 *
 * Audio input formats: webm, mp4, wav, mp3, ogg (up to 25MB)
 * Output: timestamped transcript + detected language + structured sections
 */

import fs      from 'fs';
import path    from 'path';
import Bull    from 'bull';
import FormData from 'form-data';
import { redisQueue }    from '../../db/redis.js';
import { withRetry }     from '../shared/retryPolicy.js';
import { query }         from '../../db/pool.js';
import { logger }        from '../../utils/logger.js';
import { env }           from '../../config/env.js';
import { downloadFromS3 } from '../../storage/s3Client.js';

export const transcriptionQueue = new Bull('transcription', { createClient: () => redisQueue });

// Supported Indian language codes (ISO 639-1 / BCP-47)
const INDIAN_LANGUAGES = {
  hi: 'Hindi',     bn: 'Bengali',  gu: 'Gujarati',
  kn: 'Kannada',   ml: 'Malayalam',mr: 'Marathi',
  or: 'Odia',      pa: 'Punjabi',  ta: 'Tamil',
  te: 'Telugu',    ur: 'Urdu',     en: 'English',
};

// ── Tier 0: Whisper.cpp local (runs on CPU) ───────────────────
/**
 * To enable: npm install nodejs-whisper
 * Model: ggml-small.bin (~460MB) handles Indian languages adequately
 * Model download: https://huggingface.co/ggerganov/whisper.cpp
 *
 * Free alternative without GPU:
 * Use @xenova/transformers with Whisper-small (100MB, runs in Node.js)
 */
async function runWhisperLocal(audioBuffer, audioPath) {
  try {
    const { nodewhisper } = await import('nodejs-whisper');
    const tmpPath = `/tmp/audio-${Date.now()}.wav`;
    fs.writeFileSync(tmpPath, audioBuffer);

    const result = await nodewhisper(tmpPath, {
      modelName:     'small',
      autoDownloadModelName: 'small',
      whisperOptions: {
        language:     'auto',
        word_timestamps: false,
        outputInJson:  true,
      },
    });

    fs.unlinkSync(tmpPath);

    if (!result?.transcription?.length) return null;

    const transcript = result.transcription
      .map((seg) => seg.speech)
      .join(' ');

    return {
      source:      'whisper-local',
      transcript,
      language:    result.language ?? 'en',
      segments:    result.transcription,
      confidence:  0.78, // conservative for local model
    };
  } catch {
    return null; // whisper.cpp not installed — skip
  }
}

// ── Tier 1: OpenAI Whisper API ────────────────────────────────
async function runWhisperAPI(audioBuffer, mimeType, filename) {
  if (!env.OPENAI_API_KEY) return null;

  const { default: OpenAI } = await import('openai');
  const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

  const tmpPath = `/tmp/audio-${Date.now()}.${mimeType.split('/')[1] ?? 'webm'}`;
  fs.writeFileSync(tmpPath, audioBuffer);

  const start = Date.now();
  try {
    const transcription = await openai.audio.transcriptions.create({
      file:             fs.createReadStream(tmpPath),
      model:            'whisper-1',
      response_format:  'verbose_json',
      timestamp_granularities: ['segment'],
    });

    return {
      source:      'whisper-api',
      transcript:  transcription.text,
      language:    transcription.language,
      segments:    transcription.segments?.map((s) => ({
        start: s.start,
        end:   s.end,
        text:  s.text,
      })) ?? [],
      confidence:  0.90,
      latencyMs:   Date.now() - start,
    };
  } finally {
    fs.unlinkSync(tmpPath);
  }
}

// ── Tier 2: Sarvam AI (best for Indian languages) ─────────────
/**
 * Sarvam AI API — purpose-built for Indian language ASR
 * Sign up: https://api.sarvam.ai
 * Student free tier: 60 minutes/month
 * Models available:
 *   - saarika:v1  (general, all 11 Indian languages)
 *   - saarika:v2  (medical domain — better for clinical conversations)
 */
async function runSarvamAI(audioBuffer, mimeType, languageHint) {
  if (!env.SARVAM_API_KEY) return null;

  const form = new FormData();
  form.append('file', audioBuffer, {
    filename:    `audio.${mimeType.split('/')[1] ?? 'webm'}`,
    contentType: mimeType,
  });
  form.append('model',            'saarika:v1');
  form.append('language_code',    languageHint ?? 'unknown');
  form.append('with_timestamps',  'false');

  const start = Date.now();
  const resp  = await fetch('https://api.sarvam.ai/speech-to-text', {
    method:  'POST',
    headers: {
      'api-subscription-key': env.SARVAM_API_KEY,
      ...form.getHeaders(),
    },
    body: form,
  });

  if (!resp.ok) throw new Error(`Sarvam AI HTTP ${resp.status}: ${await resp.text()}`);
  const data = await resp.json();

  return {
    source:    'sarvam-ai',
    transcript: data.transcript,
    language:  data.language_code ?? languageHint ?? 'hi',
    segments:  [],
    confidence: 0.93,
    latencyMs:  Date.now() - start,
  };
}

// ── Post-process: structure clinical transcript ───────────────
function structureTranscript(transcript, language) {
  const languageName = INDIAN_LANGUAGES[language] ?? 'Unknown';

  // Simple speaker diarization heuristic
  // "Doctor:" / "Patient:" / "D:" / "P:" patterns
  const doctorRe  = /(?:^|\n)(?:D(?:octor)?|Dr\.?)[:\s]+(.+?)(?=\n(?:P(?:atient)?|D(?:octor)?)|$)/gim;
  const patientRe = /(?:^|\n)(?:P(?:atient)?)[:\s]+(.+?)(?=\n(?:P(?:atient)?|D(?:octor)?)|$)/gim;

  const doctorLines  = [...(transcript.matchAll(doctorRe)  || [])].map((m) => m[1].trim());
  const patientLines = [...(transcript.matchAll(patientRe) || [])].map((m) => m[1].trim());

  // Extract clinical cues regardless of language
  const chiefComplaintCues = ['complaint', 'problem', 'bother', 'pain', 'since', 'दर्द', 'समस्या', 'வலி'];
  const chiefComplaintLine = patientLines.find((l) =>
    chiefComplaintCues.some((c) => l.toLowerCase().includes(c))
  );

  return {
    fullTranscript:    transcript,
    languageCode:      language,
    languageName,
    speakerSections: {
      doctor:  doctorLines,
      patient: patientLines,
    },
    clinicalSummary: {
      chiefComplaint: chiefComplaintLine ?? null,
      doctorAssessment: doctorLines[doctorLines.length - 1] ?? null,
    },
    wordCount:    transcript.split(/\s+/).length,
    hasMultilang: language !== 'en',
  };
}

// ── Main job processor ────────────────────────────────────────
async function processTranscriptionJob(job) {
  const { prescriptionId, s3Key, mimeType, patientId, languageHint } = job.data;
  logger.info({ prescriptionId, languageHint, attempt: job.attemptsMade + 1 }, 'Transcription job started');

  let audioBuffer;
  try {
    audioBuffer = await downloadFromS3(s3Key);
  } catch {
    audioBuffer = Buffer.alloc(0);
  }

  let result = null;

  // Tier 0 — local Whisper
  try { result = await runWhisperLocal(audioBuffer, s3Key); } catch {}

  // Tier 1 — Whisper API
  if (!result) {
    try { result = await runWhisperAPI(audioBuffer, mimeType, path.basename(s3Key)); } catch (err) {
      logger.warn({ err }, 'Whisper API failed — escalating');
    }
  }

  // Tier 2 — Sarvam AI (preferred for Hindi and other Indian languages)
  const isIndianLanguage = languageHint && languageHint !== 'en';
  if ((!result || result.confidence < 0.80) && isIndianLanguage) {
    try {
      const sarvamResult = await runSarvamAI(audioBuffer, mimeType, languageHint);
      if (sarvamResult && sarvamResult.confidence >= (result?.confidence ?? 0)) {
        result = sarvamResult;
      }
    } catch (err) {
      logger.warn({ err }, 'Sarvam AI failed');
    }
  }

  // Fallback
  if (!result || !result.transcript) {
    result = {
      source:     'fallback',
      transcript: '[Audio transcription failed — please type the conversation manually]',
      language:   languageHint ?? 'en',
      segments:   [],
      confidence: 0.0,
      requiresManualEntry: true,
    };
  }

  // Structure the transcript
  const structured = structureTranscript(result.transcript, result.language);
  const output = { ...result, ...structured };

  const jobId = `transcription:${prescriptionId}`;
  await query(
    `INSERT INTO ai_results
       (prescription_id, result_type, output, confidence_score,
        model_name, model_version, latency_ms, job_id, attempt_number)
     VALUES ($1,'transcript',$2,$3,$4,'1.0',$5,$6,$7)
     ON CONFLICT (job_id) DO UPDATE
       SET output = EXCLUDED.output, model_name = EXCLUDED.model_name`,
    [
      prescriptionId,
      JSON.stringify(output),
      result.confidence,
      result.source,
      result.latencyMs ?? null,
      jobId,
      job.attemptsMade + 1,
    ],
    { write: true }
  );

  logger.info({
    prescriptionId,
    source:   result.source,
    language: result.language,
    words:    output.wordCount,
  }, 'Transcription job complete');

  return { prescriptionId, language: result.language, source: result.source };
}

transcriptionQueue.process('transcription', 1, withRetry(processTranscriptionJob));
transcriptionQueue.on('failed', (job, err) => {
  logger.error({ prescriptionId: job.data.prescriptionId, err }, 'Transcription job failed');
});

logger.info('Transcription worker registered (tiers: whisper-local → whisper-api → sarvam-ai)');
