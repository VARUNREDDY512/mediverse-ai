/**
 * Transcription Worker — converts audio to structured clinical transcript.
 *
 * Tier chain (language-aware):
 *   0. Whisper local (free) — good for English + Hindi
 *   1. Whisper API ($0.006/min) — reliable multilingual
 *   2. Sarvam AI ($0.002/min) — best for Dravidian + Indian languages
 *
 * For Indian languages (hi/ta/te/kn/ml/mr/bn/gu/pa):
 *   Sarvam AI is preferred when available — skip to it if language is known.
 */

import Bull                       from 'bull';
import { redisQueue }             from '../../db/redis.js';
import { withRetry }              from '../shared/retryPolicy.js';
import { saveResult, updatePrescriptionStatus, notifyJobComplete } from '../shared/resultStore.js';
import { attachFallbackHandler }  from '../shared/fallbackHandler.js';
import { runWhisperLocal, runWhisperAPI } from './whisperEngine.js';
import { runSarvamAI }            from './sarvamEngine.js';
import { resolveLanguage, selectBestEngine } from './languageDetector.js';
import { parseSpeakerTurns, extractPatientCues } from './diarizationParser.js';
import { downloadFromS3 }         from '../../storage/s3Client.js';
import { logger }                 from '../../utils/logger.js';
import { env }                    from '../../config/env.js';

export const transcriptionQueue = new Bull('transcription', { createClient: () => redisQueue });

const INDIAN_LANGS = new Set(['hi','bn','gu','kn','ml','mr','or','pa','ta','te','ur']);

async function processTranscriptionJob(job) {
  const { prescriptionId, s3Key, mimeType, patientId, languageHint } = job.data;
  logger.info({ prescriptionId, languageHint, attempt: job.attemptsMade + 1 }, 'Transcription job started');

  const audioBuffer = await downloadFromS3(s3Key);
  const ext         = mimeType.split('/')[1]?.replace('x-m4a', 'm4a') ?? 'webm';

  // Resolve language
  const language = await resolveLanguage(languageHint, audioBuffer, mimeType);
  const isIndian  = INDIAN_LANGS.has(language);

  logger.info({ language, isIndian }, 'Language resolved');

  let result = null;

  // For Indian languages, prefer Sarvam AI (better quality, cheaper than GPT-4)
  if (isIndian && env.SARVAM_API_KEY) {
    try {
      result = await runSarvamAI(audioBuffer, mimeType, language);
      if (result) logger.info({ language }, 'Sarvam AI transcription succeeded');
    } catch (err) {
      logger.warn({ err: err.message }, 'Sarvam AI failed — falling back to Whisper');
    }
  }

  // Tier 0: Whisper local
  if (!result) {
    try {
      result = await runWhisperLocal(audioBuffer, ext);
      if (result) logger.info('Whisper local transcription succeeded');
    } catch {}
  }

  // Tier 1: Whisper API
  if (!result) {
    try {
      result = await runWhisperAPI(audioBuffer, mimeType);
      if (result) logger.info('Whisper API transcription succeeded');
    } catch (err) {
      logger.warn({ err: err.message }, 'Whisper API failed');
    }
  }

  // Fallback
  if (!result) {
    result = {
      source:     'fallback',
      transcript: '[Transcription failed — please type manually]',
      language,
      segments:   [],
      confidence: 0,
      requiresManualEntry: true,
    };
  }

  // Post-process: diarization + patient cue extraction
  const diarization  = parseSpeakerTurns(result.transcript);
  const patientCues  = extractPatientCues(diarization.patientLines);

  const output = {
    ...result,
    languageCode:     language,
    speakerSections:  diarization.turns,
    doctorLines:      diarization.doctorLines,
    patientLines:     diarization.patientLines,
    speakerRatio:     diarization.speakerRatio,
    clinicalCues:     patientCues,
    wordCount:        result.transcript.split(/\s+/).filter(Boolean).length,
  };

  await saveResult({
    jobId:         `transcription:${prescriptionId}`,
    resultType:    'transcript',
    prescriptionId,
    output,
    confidence:    result.confidence,
    modelName:     result.source,
    latencyMs:     result.latencyMs ?? null,
    attemptNumber: job.attemptsMade + 1,
  });

  await updatePrescriptionStatus(prescriptionId,
    result.requiresManualEntry ? 'failed' : 'complete');

  await notifyJobComplete(patientId, {
    type:    'ai_complete',
    title:   'Conversation transcribed',
    body:    result.requiresManualEntry
      ? 'Audio could not be transcribed. Please add notes manually.'
      : `${output.wordCount} words transcribed in ${output.languageCode}.`,
    payload: { prescriptionId, wordCount: output.wordCount, language },
  });

  return { prescriptionId, language, source: result.source, wordCount: output.wordCount };
}

transcriptionQueue.process('transcription', 1, withRetry(processTranscriptionJob));
attachFallbackHandler(transcriptionQueue, 'transcript');
logger.info('Transcription worker ready');
