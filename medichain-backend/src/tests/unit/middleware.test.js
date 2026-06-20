// src/tests/unit/middleware.test.js
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

jest.mock('../../db/redis.js', () => ({
  redisCache: { get: jest.fn(), set: jest.fn() },
}));
jest.mock('../../db/pool.js', () => ({ query: jest.fn() }));
jest.mock('../../config/env.js', () => ({
  env: {
    JWT_SECRET:        'test-secret-key-at-least-32-chars!!',
    JWT_ACCESS_EXPIRY: '15m',
  },
}));

import jwt            from 'jsonwebtoken';
import { redisCache } from '../../db/redis.js';
import { query }      from '../../db/pool.js';
import { authenticate }      from '../../middleware/authenticate.js';
import { authorize }         from '../../middleware/authorize.js';
import { checkRecordAccess } from '../../middleware/checkRecordAccess.js';

const SECRET = 'test-secret-key-at-least-32-chars!!';

function mockRes() {
  return { status: jest.fn().mockReturnThis(), json: jest.fn() };
}

// ── authenticate ──────────────────────────────────────────────
describe('authenticate middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  it('calls next() with req.user set for valid token', async () => {
    const token   = jwt.sign({ sub: 'u1', role: 'patient', jti: 'j1' }, SECRET, { expiresIn: '5m' });
    const req     = { headers: { authorization: `Bearer ${token}` } };
    const next    = jest.fn();
    redisCache.get.mockResolvedValue(null); // not revoked

    await authenticate(req, mockRes(), next);
    expect(next).toHaveBeenCalledWith(); // no error arg
    expect(req.user).toMatchObject({ id: 'u1', role: 'patient', jti: 'j1' });
  });

  it('calls next(ApiError 401) when no Authorization header', async () => {
    const next = jest.fn();
    await authenticate({ headers: {} }, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });

  it('calls next(ApiError 401) when token is expired', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'patient', jti: 'j1' }, SECRET, { expiresIn: '-1s' });
    const next  = jest.fn();
    await authenticate({ headers: { authorization: `Bearer ${token}` } }, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });

  it('calls next(ApiError 401) when jti is revoked in Redis', async () => {
    const token = jwt.sign({ sub: 'u1', role: 'patient', jti: 'j1' }, SECRET, { expiresIn: '5m' });
    redisCache.get.mockResolvedValue('1'); // jti is revoked
    const next = jest.fn();
    await authenticate({ headers: { authorization: `Bearer ${token}` } }, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });
});

// ── authorize ─────────────────────────────────────────────────
describe('authorize middleware', () => {
  it('calls next() when role is allowed', () => {
    const next = jest.fn();
    const req  = { user: { role: 'doctor' } };
    authorize('doctor', 'admin')(req, mockRes(), next);
    expect(next).toHaveBeenCalledWith();
  });

  it('calls next(ApiError 403) when role is not in allowed list', () => {
    const next = jest.fn();
    const req  = { user: { role: 'patient' } };
    authorize('doctor', 'admin')(req, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it('calls next(ApiError 401) when req.user is absent', () => {
    const next = jest.fn();
    authorize('doctor')({ }, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));
  });
});

// ── checkRecordAccess ─────────────────────────────────────────
describe('checkRecordAccess middleware', () => {
  beforeEach(() => jest.clearAllMocks());

  it('passes immediately for patient accessing own record', async () => {
    const next = jest.fn();
    const req  = { params: { patientId: 'p1' }, user: { id: 'p1', role: 'patient' } };
    await checkRecordAccess(req, mockRes(), next);
    expect(next).toHaveBeenCalledWith();
    expect(redisCache.get).not.toHaveBeenCalled();
  });

  it('returns 403 when patient tries to access another patient record', async () => {
    const next = jest.fn();
    const req  = { params: { patientId: 'p2' }, user: { id: 'p1', role: 'patient' } };
    await checkRecordAccess(req, mockRes(), next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });

  it('passes from Redis cache when grant is cached ok', async () => {
    redisCache.get.mockResolvedValue('ok');
    const next = jest.fn();
    const req  = { params: { patientId: 'p1' }, user: { id: 'doc1', role: 'doctor' } };
    await checkRecordAccess(req, mockRes(), next);
    expect(next).toHaveBeenCalledWith();
    expect(query).not.toHaveBeenCalled(); // DB never queried
  });

  it('hits DB when Redis misses and grant exists', async () => {
    redisCache.get.mockResolvedValue(null); // cache miss
    query.mockResolvedValue({ rows: [{ id: 'grant-1', expires_at: null }] });
    const next = jest.fn();
    const req  = { params: { patientId: 'p1' }, user: { id: 'doc1', role: 'doctor' } };
    await checkRecordAccess(req, mockRes(), next);
    expect(query).toHaveBeenCalled();
    expect(redisCache.set).toHaveBeenCalledWith('grant:doc1:p1', 'ok', 'EX', expect.any(Number));
    expect(next).toHaveBeenCalledWith();
  });

  it('returns 403 and caches denied when no DB grant found', async () => {
    redisCache.get.mockResolvedValue(null);
    query.mockResolvedValue({ rows: [] });
    const next = jest.fn();
    const req  = { params: { patientId: 'p1' }, user: { id: 'doc1', role: 'doctor' } };
    await checkRecordAccess(req, mockRes(), next);
    expect(redisCache.set).toHaveBeenCalledWith('grant:doc1:p1', 'denied', 'EX', 60);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 403 }));
  });
});
