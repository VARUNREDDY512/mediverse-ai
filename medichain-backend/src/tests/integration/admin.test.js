// src/tests/integration/admin.test.js
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { createApp }  from '../../app.js';
import { createTestUser, cleanTestData } from '../fixtures/db.js';
import { makeAdminToken, makePatientToken } from '../helpers/tokenFactory.js';

const app = createApp();

let adminUser, patientUser;
let adminToken, patientToken;

beforeAll(async () => {
  adminUser    = await createTestUser({ role: 'admin' });
  patientUser  = await createTestUser({ role: 'patient' });
  adminToken   = makeAdminToken(adminUser.id).token;
  patientToken = makePatientToken(patientUser.id).token;
});

afterAll(async () => {
  await cleanTestData([adminUser?.id, patientUser?.id]);
});

describe('Admin routes', () => {
  it('200 — admin gets platform stats', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('active_patients');
    expect(res.body.data).toHaveProperty('active_doctors');
    expect(res.body.data).toHaveProperty('total_records');
  });

  it('200 — admin lists all users', async () => {
    const res = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('200 — admin filters users by role', async () => {
    const res = await request(app)
      .get('/api/admin/users?role=patient')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    res.body.data.forEach((u) => expect(u.role).toBe('patient'));
  });

  it('200 — admin gets audit log', async () => {
    const res = await request(app)
      .get('/api/admin/audit-log')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('200 — admin deactivates a user', async () => {
    const res = await request(app)
      .patch(`/api/admin/users/${patientUser.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(200);
    expect(res.body.data.is_active).toBe(false);
  });

  it('200 — admin reactivates the user', async () => {
    const res = await request(app)
      .patch(`/api/admin/users/${patientUser.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: true });
    expect(res.status).toBe(200);
    expect(res.body.data.is_active).toBe(true);
  });

  it('400 — admin cannot deactivate their own account', async () => {
    const res = await request(app)
      .patch(`/api/admin/users/${adminUser.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(res.status).toBe(400);
  });

  it('403 — patient cannot access admin routes', async () => {
    const res = await request(app)
      .get('/api/admin/stats')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(403);
  });
});
