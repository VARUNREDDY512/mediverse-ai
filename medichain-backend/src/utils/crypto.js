import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'crypto';
import { env } from '../config/env.js';

// Derive a 32-byte key from the config string
const KEY = createHash('sha256').update(env.PG_ENCRYPT_KEY).digest();
const ALGO = 'aes-256-gcm';

/**
 * Encrypt a plaintext string → base64 string
 * Format: iv(16):authTag(16):ciphertext — all base64, joined by ':'
 */
export function encryptPII(plaintext) {
  if (plaintext === null || plaintext === undefined) return null;
  const iv     = randomBytes(16);
  const cipher = createCipheriv(ALGO, KEY, iv);
  const enc    = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
  const tag    = cipher.getAuthTag();
  return [iv.toString('base64'), tag.toString('base64'), enc.toString('base64')].join(':');
}

/**
 * Decrypt a base64 string → plaintext
 */
export function decryptPII(ciphertext) {
  if (!ciphertext) return null;
  // Handle Buffer from pg BYTEA columns
  const str = Buffer.isBuffer(ciphertext) ? ciphertext.toString('utf8') : ciphertext;
  const [ivB64, tagB64, encB64] = str.split(':');
  if (!ivB64 || !tagB64 || !encB64) return null;
  try {
    const iv       = Buffer.from(ivB64,  'base64');
    const tag      = Buffer.from(tagB64, 'base64');
    const enc      = Buffer.from(encB64, 'base64');
    const decipher = createDecipheriv(ALGO, KEY, iv);
    decipher.setAuthTag(tag);
    return decipher.update(enc) + decipher.final('utf8');
  } catch {
    return null; // Decryption failure — return null rather than throwing
  }
}

/**
 * Deterministic hash for unique-constraint lookups (email).
 * Returns hex string — not reversible, only for equality checks.
 */
export function hashForLookup(value) {
  return createHash('sha256').update(env.PG_ENCRYPT_KEY + String(value).toLowerCase()).digest('hex');
}
