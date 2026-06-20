// src/tests/integration/versions.test.js
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { createApp }  from '../../app.js';
import {
  createTestUser,
  createTestGrant,
  createTestVersion,
  cleanTestData,
} from '../fixtures/db.js';
import { makePatientToken, makeDoctorToken } from '../helpers/tokenFactory.js';

const app = createApp();

let patient, doctor;
let patientToken, doctorToken;
let v1Id, v2Id;

beforeAll(async () => {
  patient      = await createTestUser({ role: 'patient' });
  doctor       = await createTestUser({ role: 'doctor'  });
  patientToken = makePatientToken(patient.id).token;
  doctorToken  = makeDoctorToken(doctor.id).token;
  await createTestGrant({ doctorId: doctor.id, patientId: patient.id, status: 'approved' });

  // Seed two committed versions
  const v1 = await createTestVersion({ patientId: patient.id, doctorId: doctor.id, versionNumber: 1 });
  v1Id = v1.id;
});

afterAll(async () => {
  await cleanTestData([patient?.id, doctor?.id]);
});

describe('Treatment versioning', () => {
  it('201 — doctor creates version 2', async () => {
    const res = await request(app)
      .post(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        expectedVersion: 1,
        visitType:       'follow_up',
        chiefComplaint:  'Blood pressure check',
        isDraft:         false,
        data: {
          diagnosis:   'Hypertension — controlled',
          symptoms:    ['mild headache'],
          medications: [
            { name: 'Amlodipine', dosage: '10mg', frequency: 'OD' },
            { name: 'Aspirin',    dosage: '75mg', frequency: 'OD' },
          ],
          vitals: { bloodPressure: '130/85', heartRate: 74, weight: 71 },
          notes:  'Patient responding well. Increased Amlodipine dose.',
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.data.version_number).toBe(2);
    v2Id = res.body.data.id;
  });

  it('201 — doctor creates draft version 3', async () => {
    const res = await request(app)
      .post(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        expectedVersion: 2,
        visitType:       'follow_up',
        isDraft:         true,
        data: {
          diagnosis:   'Hypertension — well controlled',
          symptoms:    [],
          medications: [{ name: 'Amlodipine', dosage: '10mg', frequency: 'OD' }],
          notes:       'Draft — pending review.',
        },
      });
    expect(res.status).toBe(201);
  });

  it('200 — GET /api/versions/:patientId/timeline returns full timeline', async () => {
    const res = await request(app)
      .get(`/api/versions/${patient.id}/timeline`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.totalVersions).toBeGreaterThanOrEqual(2);
    expect(Array.isArray(res.body.data.entries)).toBe(true);
    expect(res.body.data.entries[0].versionNumber).toBe(1); // ascending
    expect(res.body.data.medicationHistory).toBeDefined();
    expect(res.body.data.keyEvents).toBeDefined();
  });

  it('200 — timeline entries all have changeSummary', async () => {
    const res = await request(app)
      .get(`/api/versions/${patient.id}/timeline`)
      .set('Authorization', `Bearer ${patientToken}`);
    res.body.data.entries.forEach((e) => {
      expect(typeof e.changeSummary).toBe('string');
    });
  });

  it('200 — GET /api/versions/:patientId/diff returns structured diff', async () => {
    const res = await request(app)
      .get(`/api/versions/${patient.id}/diff?from=${v1Id}&to=${v2Id}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.diff).toBeDefined();
    expect(res.body.data.diff.hasChanges).toBe(true);
    expect(Array.isArray(res.body.data.diff.changes)).toBe(true);
    expect(res.body.data.from.versionNumber).toBe(1);
    expect(res.body.data.to.versionNumber).toBe(2);
  });

  it('400 — diff endpoint requires both from and to params', async () => {
    const res = await request(app)
      .get(`/api/versions/${patient.id}/diff?from=${v1Id}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(400);
  });

  it('409 — stale expectedVersion returns conflict', async () => {
    const res = await request(app)
      .post(`/api/records/${patient.id}/versions`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        expectedVersion: 0, // stale
        visitType:       'follow_up',
        data: { diagnosis: 'Stale attempt', symptoms: [], medications: [] },
      });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/conflict/i);
    expect(res.body.details?.currentVersion).toBeDefined();
  });

  it('200 — GET /api/versions/:patientId/integrity passes for clean data', async () => {
    const res = await request(app)
      .get(`/api/versions/${patient.id}/integrity`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.clean).toBe(true);
    expect(res.body.data.failed).toBe(0);
  });

  it('200 — GET /api/versions/drafts/me returns doctor drafts', async () => {
    const res = await request(app)
      .get('/api/versions/drafts/me')
      .set('Authorization', `Bearer ${doctorToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(1);
  });

  it('403 — patient cannot access drafts endpoint', async () => {
    const res = await request(app)
      .get('/api/versions/drafts/me')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(403);
  });
});
