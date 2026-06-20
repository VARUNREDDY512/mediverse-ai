/**
 * Microsoft TrOCR engine via HuggingFace Inference API.
 * Tier 0 for handwriting recognition — free with HF account.
 *
 * Model: microsoft/trocr-large-handwritten
 * Free tier: ~30,000 characters/month
 * Sign up: https://huggingface.co/inference-api
 *
 * Self-hosted alternative (completely free):
 *   docker pull huggingface/text-generation-inference
 *   Uses the same model locally on GPU/CPU
 */

import { logger } from '../../utils/logger.js';
import { env }    from '../../config/env.js';

const HF_API_URL = 'https://api-inference.huggingface.co/models/microsoft/trocr-large-handwritten';

/**
 * Run TrOCR on an image buffer via HuggingFace API.
 *
 * @param {Buffer} imageBuffer
 * @param {string} mimeType
 * @returns {Object|null}
 */
export async function runTrOCR(imageBuffer, mimeType) {
  if (!env.HUGGINGFACE_API_KEY) {
    logger.debug('HUGGINGFACE_API_KEY not set — skipping TrOCR tier');
    return null;
  }

  if (!imageBuffer || imageBuffer.length === 0) return null;

  const start = Date.now();
  try {
    const resp = await fetch(HF_API_URL, {
      method:  'POST',
      headers: {
        Authorization:  `Bearer ${env.HUGGINGFACE_API_KEY}`,
        'Content-Type': mimeType,
      },
      body:   imageBuffer,
      signal: AbortSignal.timeout(15_000), // 15s timeout — HF cold starts can be slow
    });

    if (resp.status === 503) {
      // Model is loading — this is normal on first call
      logger.info('TrOCR model loading (503) — will retry or escalate');
      return null;
    }

    if (!resp.ok) {
      logger.warn({ status: resp.status }, 'TrOCR API error');
      return null;
    }

    const data = await resp.json();

    // HF returns: [{ "generated_text": "..." }] or { "generated_text": "..." }
    const rawTranscript = Array.isArray(data)
      ? (data[0]?.generated_text ?? '')
      : (data?.generated_text ?? data?.text ?? '');

    if (!rawTranscript || rawTranscript.length < 5) return null;

    logger.debug({ chars: rawTranscript.length, latencyMs: Date.now() - start }, 'TrOCR complete');

    return {
      rawTranscript,
      confidence: 0.70, // TrOCR does not return confidence — use conservative estimate
      engine:     'trocr-hf',
      latencyMs:  Date.now() - start,
    };
  } catch (err) {
    if (err.name === 'AbortError') {
      logger.warn('TrOCR request timed out');
    } else {
      logger.warn({ err: err.message }, 'TrOCR failed');
    }
    return null;
  }
}
