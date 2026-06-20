// src/tests/unit/auth.service.test.js
import { describe, it, expect, jest, beforeAll, afterAll } from '@jest/globals';

// ── Mock dependencies before importing service ───────────────
jest.mock('../../db/pool.js', () => ({
  query:       jest.fn(),
  transaction: jest.fn((fn) => fn({ query: jest.fn() })),
}));
jest.mock('../../db/redis.js', () => ({
  redisCache: { set: jest.fn(), get: jest.fn(), del: jest.fn() },
}));
jest.mock('../../utils/crypto.js', () => ({
  encryptPII:    jest.fn((v) => `enc:${v}`),
  decryptPII:    jest.fn((v) => v?.replace('enc:', '') ?? null),
  hashForLookup: jest.fn((v) => `hash:${v}`),
}));

import { query, transaction } from '../../db/pool.js';
import { redisCache }         from '../../db/redis.js';
import * as authService       from '../../domains/auth/auth.service.js';
import { ApiError }           from '../../utils/apiResponse.js';

describe('authService.login', () => {
  it('throws 401 when user not found', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(authService.login({ email: 'nobody@x.com', password: 'pass' }))
      .rejects.toMatchObject({ statusCode: 401 });
  });

  it('throws 403 when account is inactive', async () => {
    query.mockResolvedValueOnce({
      rows: [{ id: 'u1', role: 'patient', password_hash: 'h', is_active: false, email_verified: true }],
    });
    await expect(authService.login({ email: 'a@b.com', password: 'pass' }))
      .rejects.toMatchObject({ statusCode: 403 });
  });
});

describe('authService.logout', () => {
  it('adds jti to Redis revocation set', async () => {
    query.mockResolvedValueOnce({ rows: [] }); // revoke refresh tokens
    await authService.logout('user-id', 'jti-abc');
    expect(redisCache.set).toHaveBeenCalledWith('jti:jti-abc', '1', 'EX', expect.any(Number));
  });
});

describe('authService.changePassword', () => {
  it('throws 401 when current password is wrong', async () => {
    query.mockResolvedValueOnce({
      rows: [{ password_hash: '$2b$12$invalid-hash' }],
    });
    await expect(
      authService.changePassword('uid', { currentPassword: 'wrong', newPassword: 'NewPass1!' })
    ).rejects.toMatchObject({ statusCode: 401 });
  });
});
