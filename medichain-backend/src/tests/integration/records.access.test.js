// src/tests/integration/records.access.test.js
/**
 * Integration tests for the core access control flow:
 *   Doctor requests access → Patient approves → Doctor reads record → Patient revokes
 */
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request   from 'supertest';
import { createApp }       from '../../app.js';
import { createTestUser, createTestGrant, cleanTestData } from '../fixtures/db.js';
import { makeDoctorToken, makePatientToken } from '../helpers/tokenFactory.js';

const app = createApp();

let patient, doctor;
let patientToken, doctorToken;
let grantId;
let versionId;

beforeAll(async () => {
  patient = await createTestUser({ role: 'patient' });
  doctor  = await createTestUser({ role: 'doctor' });
  patientToken = makePatientToken(patient.id).token;
  doctorToken  = makeDoctorToken(doctor.id).token;
});

afterAll(async () => {
  await cleanTestData([patient?.id, doctor?.id]);
});

// ── Access flow ───────────────────────────────────────────────
describe('Access control full lifecycle', () => {
  it('403 — doctor cannot read record before requesting access', async () => {
    const res = await request(app)
      .get(`/api/records/${patient.id}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(403);
  });

  it('201 — doctor requests access successfully', async () => {
    const res = await request(app)
      .post('/api/access/request')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ patientId: patient.id, reason: 'Referred for cardiology consultation' });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    grantId = res.body.data.id;
  });

  it('409 — duplicate access request is rejected', async () => {
    const res = await request(app)
      .post('/api/access/request')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ patientId: patient.id, reason: 'Same request again' });
    expect(res.status).toBe(409);
  });

  it('403 — doctor still cannot read record while grant is pending', async () => {
    const res = await request(app)
      .get(`/api/records/${patient.id}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(403);
  });

  it('200 — patient sees pending request in /api/access/pending', async () => {
    const res = await request(app)
      .get('/api/access/pending')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.some((g) => g.id === grantId)).toBe(true);
  });

  it('200 — patient approves the grant', async () => {
    const res = await request(app)
      .patch(`/api/access/${grantId}/approve`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({});
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('approved');
  });

  it('200 — doctor can now read the record', async () => {
    const res = await request(app)
      .get(`/api/records/${patient.id}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.patient_id).toBe(patient.id);
  });

  it('201 — doctor creates a new treatment version', async () => {
    const res = await request(app)
      .post(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        expectedVersion: 0,
        visitType:       'initial',
        chiefComplaint:  'Chest pain',
        isDraft:         false,
        data: {
          diagnosis:   'Hypertension Stage 1',
          symptoms:    ['chest pain', 'dizziness'],
          medications: [{ name: 'Amlodipine', dosage: '5mg', frequency: 'OD' }],
          notes:       'Patient advised lifestyle modification.',
          vitals:      { bloodPressure: '140/90', heartRate: 78 },
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.data.version_number).toBe(1);
    versionId = res.body.data.id;
  });

  it('409 — version conflict when expectedVersion is stale', async () => {
    const res = await request(app)
      .post(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        expectedVersion: 0, // stale — should be 1 now
        visitType:       'follow_up',
        data: { diagnosis: 'Follow up', symptoms: [], medications: [] },
      });
    expect(res.status).toBe(409);
  });

  it('200 — doctor fetches paginated version list', async () => {
    const res = await request(app)
      .get(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('200 — patient revokes the grant', async () => {
    const res = await request(app)
      .patch(`/api/access/${grantId}/revoke`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.status ?? 'revoked').toBe('revoked');
  });

  it('403 — doctor can no longer read record after revocation', async () => {
    // Small wait to ensure Redis cache invalidation propagates
    await new Promise((r) => setTimeout(r, 50));
    const res = await request(app)
      .get(`/api/records/${patient.id}`)
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(403);
  });
});

// ── Patient accessing own record ──────────────────────────────
describe('Patient self-access', () => {
  it('200 — patient always accesses own record', async () => {
    const res = await request(app)
      .get(`/api/records/${patient.id}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
  });

  it('403 — patient cannot access another patient record', async () => {
    const other = await createTestUser({ role: 'patient' });
    const res   = await request(app)
      .get(`/api/records/${other.id}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(403);
    await cleanTestData([other.id]);
  });

  it('403 — patient cannot create a version (doctor-only)', async () => {
    const res = await request(app)
      .post(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        expectedVersion: 1,
        visitType: 'follow_up',
        data: { diagnosis: 'Self-diagnose', symptoms: [], medications: [] },
      });
    expect(res.status).toBe(403);
  });
});
