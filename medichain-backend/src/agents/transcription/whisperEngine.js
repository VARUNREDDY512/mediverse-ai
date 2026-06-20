/**
 * Whisper transcription engine — Tiers 0 and 1.
 *
 * Tier 0: Whisper.cpp via nodejs-whisper (local, FREE, runs on CPU)
 *   - Install: npm install nodejs-whisper
 *   - Model: ggml-small (462MB, good multilingual support)
 *   - Setup: npx nodejs-whisper download small
 *   - Languages: 99 languages including Hindi, Tamil, Telugu, Kannada,
 *                Malayalam, Marathi, Gujarati, Bengali, Punjabi
 *
 * Tier 1: OpenAI Whisper API (cloud, $0.006/minute)
 *   - Best quality, 25MB file limit
 *   - Verbose JSON includes timestamps per segment
 */

import fs     from 'fs';
import path   from 'path';
import os     from 'os';
import { logger } from '../../utils/logger.js';
import { env }    from '../../config/env.js';

// ── Tier 0: Whisper local (nodejs-whisper) ─────────────────
export async function runWhisperLocal(audioBuffer, extension = 'webm') {
  const tmpPath = path.join(os.tmpdir(), `mc-audio-${Date.now()}.${extension}`);
  try {
    const { nodewhisper } = await import('nodejs-whisper');
    fs.writeFileSync(tmpPath, audioBuffer);

    const start  = Date.now();
    const result = await nodewhisper(tmpPath, {
      modelName:             'small',
      autoDownloadModelName: 'small',
      removeWavFileAfterTranscription: true,
      withCuda: false,
      whisperOptions: {
        language:           'auto',
        word_timestamps:    false,
        output_in_json:     true,
        no_speech_threshold: 0.6,
      },
    });

    if (!result?.transcription?.length) return null;

    const transcript = result.transcription
      .map((s) => s.speech?.trim())
      .filter(Boolean)
      .join(' ');

    if (!transcript || transcript.length < 5) return null;

    return {
      source:      'whisper-local',
      transcript,
      language:    result.language ?? 'auto',
      segments:    result.transcription.map((s) => ({
        start: s.start_time ?? null,
        end:   s.end_time   ?? null,
        text:  s.speech,
      })),
      confidence:  0.80,
      latencyMs:   Date.now() - start,
    };
  } catch (err) {
    // nodejs-whisper not installed or model not downloaded
    logger.debug({ err: err.message }, 'Whisper local unavailable — escalating');
    return null;
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }
}

// ── Tier 1: OpenAI Whisper API ────────────────────────────
export async function runWhisperAPI(audioBuffer, mimeType) {
  if (!env.OPENAI_API_KEY) return null;

  const ext     = (mimeType.split('/')[1] ?? 'webm').replace('x-m4a', 'm4a');
  const tmpPath = path.join(os.tmpdir(), `mc-audio-${Date.now()}.${ext}`);

  try {
    const { default: OpenAI } = await import('openai');
    const openai = new OpenAI({ apiKey: env.OPENAI_API_KEY });

    fs.writeFileSync(tmpPath, audioBuffer);

    const start = Date.now();
    const transcription = await openai.audio.transcriptions.create({
      file:            fs.createReadStream(tmpPath),
      model:           'whisper-1',
      response_format: 'verbose_json',
      timestamp_granularities: ['segment'],
    });

    return {
      source:    'whisper-api',
      transcript: transcription.text,
      language:  transcription.language,
      segments:  (transcription.segments ?? []).map((s) => ({
        start: s.start,
        end:   s.end,
        text:  s.text,
      })),
      confidence: 0.90,
      latencyMs:  Date.now() - start,
    };
  } catch (err) {
    logger.warn({ err: err.message }, 'Whisper API failed');
    return null;
  } finally {
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
  }
}
