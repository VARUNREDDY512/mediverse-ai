// src/tests/integration/auth.routes.test.js
/**
 * Integration tests for /api/auth routes.
 * Requires a running PostgreSQL + Redis instance.
 * Set TEST_DATABASE_URL and TEST_REDIS_URL in environment, or use docker-compose.
 *
 * Run: jest --testPathPattern=integration --runInBand
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { createApp } from '../../app.js';
import { cleanTestData } from '../fixtures/db.js';

const app      = createApp();
const ENDPOINT = '/api/auth';

const VALID_USER = {
  email:    'inttest-auth@medichain.dev',
  password: 'SecurePass1!',
  fullName: 'Integration Tester',
  role:     'patient',
};

let createdUserId;
let accessToken;

describe('POST /api/auth/register', () => {
  it('201 — registers a new patient', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/register`)
      .send(VALID_USER);

    expect(res.status).toBe(201);
    expect(res.body.ok).toBe(true);
    expect(res.body.data.role).toBe('patient');
    createdUserId = res.body.data.id;
  });

  it('409 — rejects duplicate email', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/register`)
      .send(VALID_USER);
    expect(res.status).toBe(409);
    expect(res.body.ok).toBe(false);
  });

  it('422 — rejects weak password', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/register`)
      .send({ ...VALID_USER, email: 'other@test.com', password: 'weak' });
    expect(res.status).toBe(422);
  });

  it('422 — rejects invalid email', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/register`)
      .send({ ...VALID_USER, email: 'not-an-email' });
    expect(res.status).toBe(422);
  });
});

describe('POST /api/auth/login', () => {
  it('200 — returns access token for valid credentials', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/login`)
      .send({ email: VALID_USER.email, password: VALID_USER.password });

    expect(res.status).toBe(200);
    expect(res.body.data.accessToken).toBeDefined();
    expect(res.body.data.user.role).toBe('patient');
    expect(res.headers['set-cookie']).toBeDefined(); // refresh token cookie
    accessToken = res.body.data.accessToken;
  });

  it('401 — rejects wrong password', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/login`)
      .send({ email: VALID_USER.email, password: 'WrongPass1!' });
    expect(res.status).toBe(401);
  });

  it('401 — rejects unknown email', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/login`)
      .send({ email: 'nobody@nowhere.com', password: 'Test1234!@' });
    expect(res.status).toBe(401);
  });
});

describe('GET /api/auth/me', () => {
  it('200 — returns profile for authenticated user', async () => {
    const res = await request(app)
      .get(`${ENDPOINT}/me`)
      .set('Authorization', `Bearer ${accessToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(VALID_USER.email);
    expect(res.body.data.role).toBe('patient');
  });

  it('401 — rejects missing token', async () => {
    const res = await request(app).get(`${ENDPOINT}/me`);
    expect(res.status).toBe(401);
  });

  it('401 — rejects malformed token', async () => {
    const res = await request(app)
      .get(`${ENDPOINT}/me`)
      .set('Authorization', 'Bearer not.a.real.token');
    expect(res.status).toBe(401);
  });
});

describe('POST /api/auth/logout', () => {
  it('200 — logs out and revokes token', async () => {
    const res = await request(app)
      .post(`${ENDPOINT}/logout`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(200);
  });

  it('401 — revoked token is rejected on subsequent requests', async () => {
    const res = await request(app)
      .get(`${ENDPOINT}/me`)
      .set('Authorization', `Bearer ${accessToken}`);
    expect(res.status).toBe(401);
  });
});

describe('GET /health', () => {
  it('200 — health check always passes', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});

afterAll(async () => {
  if (createdUserId) await cleanTestData([createdUserId]);
});
