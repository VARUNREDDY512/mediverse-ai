// src/tests/unit/access.service.test.js
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

jest.mock('../../db/pool.js',  () => ({ query: jest.fn(), transaction: jest.fn() }));
jest.mock('../../db/redis.js', () => ({
  redisCache: { set: jest.fn(), get: jest.fn(), del: jest.fn() },
}));
jest.mock('../notifications/notifications.service.js', () => ({ notifyUser: jest.fn() }));

import { query }         from '../../db/pool.js';
import { redisCache }    from '../../db/redis.js';
import * as accessService from '../../domains/access/access.service.js';
import { ApiError }       from '../../utils/apiResponse.js';

describe('accessService.requestAccess', () => {
  beforeEach(() => jest.clearAllMocks());

  it('throws 404 when patient record does not exist', async () => {
    query.mockResolvedValueOnce({ rows: [] }); // no medical_records row
    await expect(
      accessService.requestAccess('doctor-id', { patientId: 'bad-id', reason: 'Need to review records' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });

  it('throws 409 when a pending grant already exists', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 'rec-1' }] })        // medical_records
      .mockResolvedValueOnce({ rows: [{ id: 'g1', status: 'pending' }] }); // existing grant
    await expect(
      accessService.requestAccess('doctor-id', { patientId: 'patient-id', reason: 'Review' })
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe('accessService.revokeAccess', () => {
  it('invalidates Redis cache on revoke', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 'g1', status: 'approved', doctor_id: 'doc-1' }] }) // ownership check
      .mockResolvedValueOnce({ rows: [{ id: 'g1', doctor_id: 'doc-1' }] }); // update

    await accessService.revokeAccess('patient-1', 'g1');
    expect(redisCache.del).toHaveBeenCalledWith('grant:doc-1:patient-1');
  });

  it('throws 400 when grant is already revoked', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: 'g1', status: 'revoked', doctor_id: 'doc-1' }] });
    await expect(accessService.revokeAccess('patient-1', 'g1'))
      .rejects.toMatchObject({ statusCode: 400 });
  });
});

describe('accessService.approveAccess', () => {
  it('caches grant approval in Redis', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ id: 'g1', status: 'pending', doctor_id: 'doc-1' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'g1', doctor_id: 'doc-1', expires_at: null }] });

    await accessService.approveAccess('patient-1', 'g1');
    expect(redisCache.set).toHaveBeenCalledWith(
      'grant:doc-1:patient-1', 'ok', 'EX', expect.any(Number)
    );
  });

  it('throws 400 when grant is not pending', async () => {
    query.mockResolvedValueOnce({ rows: [{ id: 'g1', status: 'approved', doctor_id: 'doc-1' }] });
    await expect(accessService.approveAccess('patient-1', 'g1'))
      .rejects.toMatchObject({ statusCode: 400 });
  });
});
