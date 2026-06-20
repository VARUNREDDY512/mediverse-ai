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
};

/**
 * @param {Buffer} buffer - First 8+ bytes of the file
 * @returns {string|null} Detected MIME type or null if unrecognised
 */
export function detectMimeType(buffer) {
  for (const [mime, magic] of Object.entries(MAGIC_BYTES)) {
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
