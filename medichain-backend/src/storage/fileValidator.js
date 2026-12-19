import { ALLOWED_MIME_TYPES } from '../config/constants.js';

/**
 * Magic-byte MIME type validation.
 * Checks file header bytes — not the Content-Type header or file extension.
 */
const MAGIC_BYTES = {
  'image/jpeg':     [0xFF, 0xD8, 0xFF],
  'image/png':      [0x89, 0x50, 0x4E, 0x47],
  'image/webp':     [0x52, 0x49, 0x46, 0x46], // RIFF....WEBP
  'application/pdf':[0x25, 0x50, 0x44, 0x46], // %PDF
  'audio/webm':     [0x1A, 0x45, 0xDF, 0xA3], // EBML
  'audio/ogg':      [0x4F, 0x67, 0x67, 0x53], // OggS
  'audio/wav':      [0x52, 0x49, 0x46, 0x46], // RIFF....WAVE
  'audio/mpeg':     [0x49, 0x44, 0x33],       // ID3
};

/**
 * @param {Buffer} buffer - First 8+ bytes of the file
 * @returns {string|null} Detected MIME type or null if unrecognised
 */
export function detectMimeType(buffer) {
  // Distinguish RIFF containers by bytes 8..11 (WEBP vs WAVE)
  if (buffer.length >= 12
      && buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) {
    const form = buffer.subarray(8, 12).toString('ascii');
    if (form === 'WEBP') return 'image/webp';
    if (form === 'WAVE') return 'audio/wav';
  }
  for (const [mime, magic] of Object.entries(MAGIC_BYTES)) {
    if (mime === 'image/webp' || mime === 'audio/wav') continue;
    if (magic.every((byte, i) => buffer[i] === byte)) {
      return mime;
    }
  }
  return null;
}

/**
 * Validate a declared MIME type is allowed.
 */
export function validateMimeType(declared) {
  return ALLOWED_MIME_TYPES.includes(declared);
}
