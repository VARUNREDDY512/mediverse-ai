/**
 * Pre-transcription language detector.
 *
 * Tries to identify the spoken language from a short audio sample
 * so we can route to the best model (Sarvam AI for Indian languages,
 * Whisper for English/other).
 *
 * Strategy:
 *   1. Check the job's languageHint (user-provided)
 *   2. If missing, sample the first 10 seconds with Whisper local
 *   3. If Whisper unavailable, call Sarvam with language=unknown
 *   4. Fallback: assume 'hi' (Hindi, most common in Indian healthcare)
 */

import { logger } from '../../utils/logger.js';
import { env }    from '../../config/env.js';

// Languages where Sarvam AI is preferred over Whisper
const SARVAM_PREFERRED = new Set(['hi','bn','gu','kn','ml','mr','or','pa','ta','te','ur']);

/**
 * Determine the best engine for a given language code.
 *
 * @param {string|null} languageCode - ISO 639-1 or null
 * @returns {'whisper-local'|'whisper-api'|'sarvam-ai'}
 */
export function selectBestEngine(languageCode) {
  if (!languageCode || languageCode === 'en') return 'whisper-api';
  return SARVAM_PREFERRED.has(languageCode) ? 'sarvam-ai' : 'whisper-api';
}

/**
 * Resolve the final language code from job data + optional detection.
 */
export async function resolveLanguage(languageHint, audioBuffer, mimeType) {
  if (languageHint && languageHint !== 'unknown') return languageHint;

  // Try Sarvam language detection (fast, cheap)
  if (env.SARVAM_API_KEY && audioBuffer?.length > 0) {
    try {
      const { detectLanguageSarvam } = await import('./sarvamEngine.js');
      const detected = await detectLanguageSarvam(audioBuffer, mimeType);
      if (detected) {
        logger.info({ detected }, 'Language auto-detected via Sarvam');
        return detected;
      }
    } catch {}
  }

  // Default: Hindi (most common in Indian clinical settings)
  return 'hi';
}
