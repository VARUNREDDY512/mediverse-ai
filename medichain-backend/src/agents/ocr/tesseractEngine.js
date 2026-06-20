/**
 * Tesseract.js local OCR engine — Tier 0 (completely free).
 *
 * Best for:  Clean printed prescriptions (laser-printed, typed)
 * Weak at:   Handwritten prescriptions, very small text, poor lighting
 *
 * Languages bundled: English + Hindi (eng+hin)
 * Other Indian language packs available: tam, tel, kan, mal, ben, guj
 *
 * Install: npm install tesseract.js  (no native deps needed)
 */

import { createWorker } from 'tesseract.js';
import { logger }       from '../../utils/logger.js';

let _worker = null;

async function getWorker() {
  if (_worker) return _worker;
  _worker = await createWorker(['eng', 'hin'], 1, {
    logger: () => {}, // suppress verbose logs
    errorHandler: (err) => logger.warn({ err }, 'Tesseract internal error'),
  });
  logger.info('Tesseract worker initialised (eng+hin)');
  return _worker;
}

/**
 * Run Tesseract OCR on an image buffer.
 *
 * @param {Buffer} imageBuffer
 * @param {string} mimeType
 * @returns {Object|null} { rawText, confidence, wordCount } or null if quality too low
 */
export async function runTesseract(imageBuffer, mimeType) {
  if (!imageBuffer || imageBuffer.length === 0) return null;

  // Tesseract handles PNG, JPEG, WEBP natively — PDF requires conversion
  if (mimeType === 'application/pdf') {
    logger.debug('Skipping Tesseract for PDF — requires pre-conversion');
    return null;
  }

  const start = Date.now();
  let worker;
  try {
    worker = await getWorker();
    const { data } = await worker.recognize(imageBuffer);

    const rawText  = data.text?.trim() ?? '';
    const confidence = (data.confidence ?? 0) / 100; // Tesseract returns 0–100

    logger.debug({
      confidence,
      chars:     rawText.length,
      latencyMs: Date.now() - start,
    }, 'Tesseract OCR complete');

    if (rawText.length < 20) return null; // too little text extracted

    return {
      rawText,
      confidence,
      wordCount: rawText.split(/\s+/).filter(Boolean).length,
      words:     data.words?.map((w) => ({ text: w.text, confidence: w.confidence / 100 })) ?? [],
      latencyMs: Date.now() - start,
      engine:    'tesseract',
    };
  } catch (err) {
    logger.warn({ err: err.message }, 'Tesseract OCR failed');
    return null;
  }
}

/**
 * Terminate the Tesseract worker gracefully.
 * Call on process shutdown.
 */
export async function terminateTesseract() {
  if (_worker) {
    await _worker.terminate();
    _worker = null;
  }
}
