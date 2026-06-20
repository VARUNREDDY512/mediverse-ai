// src/tests/unit/crypto.test.js
import { describe, it, expect } from '@jest/globals';

// Set the required env var before importing the module
process.env.PG_ENCRYPT_KEY = 'test-encrypt-key-exactly-32-chars!!';
process.env.JWT_SECRET      = 'test-jwt-secret-exactly-32-chars!!';

import { encryptPII, decryptPII, hashForLookup } from '../../utils/crypto.js';

describe('PII encryption', () => {
  it('encrypts to a non-plaintext string', () => {
    const enc = encryptPII('test@example.com');
    expect(enc).not.toContain('test@example.com');
    expect(enc.split(':')).toHaveLength(3); // iv:tag:ciphertext
  });

  it('decrypts back to the original value', () => {
    const original = 'Dr. Rajesh Kumar';
    const enc      = encryptPII(original);
    expect(decryptPII(enc)).toBe(original);
  });

  it('handles null gracefully', () => {
    expect(encryptPII(null)).toBeNull();
    expect(decryptPII(null)).toBeNull();
  });

  it('produces different ciphertexts for the same input (random IV)', () => {
    const a = encryptPII('same-value');
    const b = encryptPII('same-value');
    expect(a).not.toBe(b); // different IVs
    expect(decryptPII(a)).toBe('same-value');
    expect(decryptPII(b)).toBe('same-value');
  });

  it('returns null for tampered ciphertext', () => {
    const enc     = encryptPII('secret');
    const tampered = enc.slice(0, -5) + 'XXXXX';
    expect(decryptPII(tampered)).toBeNull();
  });
});

describe('hashForLookup', () => {
  it('produces consistent output for the same input', () => {
    expect(hashForLookup('a@b.com')).toBe(hashForLookup('a@b.com'));
  });

  it('produces different output for different inputs', () => {
    expect(hashForLookup('a@b.com')).not.toBe(hashForLookup('x@y.com'));
  });

  it('is case-normalised (lowercased before hashing)', () => {
    expect(hashForLookup('A@B.COM')).toBe(hashForLookup('a@b.com'));
  });
});
