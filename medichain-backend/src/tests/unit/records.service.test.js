// src/tests/unit/records.service.test.js
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

jest.mock('../../db/pool.js', () => ({ query: jest.fn(), transaction: jest.fn() }));
jest.mock('../../agents/shared/agentQueue.js', () => ({
  agentQueue: { addSummaryJob: jest.fn().mockResolvedValue('job-1') },
}));

import { query }           from '../../db/pool.js';
import * as recordsService from '../../domains/records/records.service.js';

describe('recordsService.listVersions', () => {
  beforeEach(() => jest.clearAllMocks());

  it('applies cursor-based pagination correctly', async () => {
    query.mockResolvedValueOnce({
      rows: Array.from({ length: 21 }, (_, i) => ({
        id: `v${i}`, version_number: 20 - i, is_draft: false,
        created_at: new Date().toISOString(),
      })),
    });
    const result = await recordsService.listVersions('patient-1', { cursor: null, limit: 20 });
    expect(result.items).toHaveLength(20);
    expect(result.hasMore).toBe(true);
    expect(result.nextCursor).toBeDefined();
  });

  it('returns hasMore: false when fewer items than limit', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: 'v1', version_number: 1 }] });
    const result = await recordsService.listVersions('patient-1', { cursor: null, limit: 20 });
    expect(result.hasMore).toBe(false);
    expect(result.nextCursor).toBeNull();
  });
});

describe('recordsService.createVersion', () => {
  it('throws 409 on VERSION_CONFLICT from stored function', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 'rec-1' }] })         // medical_records lookup
      .mockRejectedValueOnce(new Error('VERSION_CONFLICT: expected 0, found 1')); // PG function

    await expect(
      recordsService.createVersion('patient-1', 'doctor-1', {
        expectedVersion: 0,
        data: { diagnosis: 'Test', symptoms: [], medications: [] },
        visitType: 'follow_up',
        isDraft: false,
      })
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('throws 404 when patient has no medical record', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      recordsService.createVersion('bad-patient', 'doctor-1', {
        expectedVersion: 0,
        data: { diagnosis: 'X', symptoms: [], medications: [] },
        visitType: 'initial',
        isDraft: false,
      })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('recordsService.getVersion', () => {
  it('throws 500 when data_hash does not match', async () => {
    query.mockResolvedValueOnce({
      rows: [{
        id: 'v1',
        version_number: 1,
        data: { diagnosis: 'Flu' },
        data_hash: 'tampered-hash-that-will-not-match',
        created_at: new Date().toISOString(),
      }],
    });
    await expect(recordsService.getVersion('patient-1', 'v1'))
      .rejects.toMatchObject({ statusCode: 500 });
  });
});
