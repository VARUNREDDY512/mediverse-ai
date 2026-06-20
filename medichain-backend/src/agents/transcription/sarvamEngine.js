/**
 * Sarvam AI transcription engine — Tier 2 for Indian languages.
 *
 * Sarvam AI is purpose-built for Indian languages by an Indian AI startup.
 * Significantly better than Whisper for Tamil, Telugu, Kannada, Malayalam,
 * Marathi, Gujarati, Bengali, Punjabi, Odia, Urdu.
 *
 * API: https://api.sarvam.ai
 * Docs: https://docs.sarvam.ai
 * Free tier: 60 minutes/month (sufficient for student project demos)
 *
 * Open model: sarvamai/sarvam-2b-v0.5 on HuggingFace
 * Paper: https://arxiv.org/abs/2407.03321
 *
 * Language codes (BCP-47):
 *   hi-IN  Bengali: bn-IN  Gujarati: gu-IN  Kannada: kn-IN
 *   ml-IN  Marathi: mr-IN  Odia: od-IN  Punjabi: pa-IN
 *   Tamil: ta-IN  Telugu: te-IN  Urdu: ur-IN  English: en-IN
 */

import FormData  from 'form-data';
import { logger } from '../../utils/logger.js';
import { env }    from '../../config/env.js';

// Maps ISO 639-1 → Sarvam BCP-47 language codes
const LANG_MAP = {
  hi: 'hi-IN', bn: 'bn-IN', gu: 'gu-IN', kn: 'kn-IN',
  ml: 'ml-IN', mr: 'mr-IN', or: 'od-IN', pa: 'pa-IN',
  ta: 'ta-IN', te: 'te-IN', ur: 'ur-IN', en: 'en-IN',
};

/**
 * Run Sarvam AI speech-to-text.
 *
 * @param {Buffer} audioBuffer
 * @param {string} mimeType
 * @param {string} [languageHint]  - ISO 639-1 code (hi, ta, te, etc.)
 * @returns {Object|null}
 */
export async function runSarvamAI(audioBuffer, mimeType, languageHint) {
  if (!env.SARVAM_API_KEY) {
    logger.debug('SARVAM_API_KEY not set — skipping Sarvam AI tier');
    return null;
  }

  const langCode = LANG_MAP[languageHint] ?? 'unknown';
  const ext      = mimeType.split('/')[1]?.replace('x-m4a', 'm4a') ?? 'webm';

  const form = new FormData();
  form.append('file', audioBuffer, {
    filename:    `audio.${ext}`,
    contentType: mimeType,
  });
  form.append('model',           'saarika:v1');   // saarika:v2 for medical domain (beta)
  form.append('language_code',   langCode);
  form.append('with_timestamps', 'false');
  form.append('debug_mode',      'false');

  const start = Date.now();
  try {
    const resp = await fetch('https://api.sarvam.ai/speech-to-text', {
      method:  'POST',
      headers: {
        'api-subscription-key': env.SARVAM_API_KEY,
        ...form.getHeaders(),
      },
      body:   form,
      signal: AbortSignal.timeout(30_000),
    });

    if (!resp.ok) {
      const body = await resp.text();
      logger.warn({ status: resp.status, body }, 'Sarvam AI error');
      return null;
    }

    const data = await resp.json();

    if (!data.transcript) return null;

    return {
      source:     'sarvam-ai',
      transcript: data.transcript,
      language:   languageHint ?? 'hi',
      languageCode: langCode,
      segments:   [],
      confidence: 0.93,
      latencyMs:  Date.now() - start,
    };
  } catch (err) {
    logger.warn({ err: err.message }, 'Sarvam AI failed');
    return null;
  }
}

/**
 * Language detection via Sarvam AI (when languageHint is unknown).
 */
export async function detectLanguageSarvam(audioBuffer, mimeType) {
  if (!env.SARVAM_API_KEY) return null;

  const ext  = mimeType.split('/')[1] ?? 'webm';
  const form = new FormData();
  form.append('file', audioBuffer, { filename: `detect.${ext}`, contentType: mimeType });
  form.append('model', 'saarika:v1');
  form.append('language_code', 'unknown'); // Sarvam auto-detects when unknown

  try {
    const resp = await fetch('https://api.sarvam.ai/speech-to-text', {
      method: 'POST',
      headers: { 'api-subscription-key': env.SARVAM_API_KEY, ...form.getHeaders() },
      body: form,
      signal: AbortSignal.timeout(15_000),
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    return data.language_code?.split('-')[0] ?? null;
  } catch {
    return null;
  }
}
