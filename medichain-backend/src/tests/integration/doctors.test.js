// src/tests/integration/doctors.test.js
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { createApp }  from '../../app.js';
import { createTestUser, createTestAppointment, cleanTestData } from '../fixtures/db.js';
import { makePatientToken, makeDoctorToken } from '../helpers/tokenFactory.js';
import { query } from '../../db/pool.js';

const app = createApp();

let patient, doctor;
let patientToken, doctorToken;

beforeAll(async () => {
  patient      = await createTestUser({ role: 'patient' });
  doctor       = await createTestUser({ role: 'doctor' });
  patientToken = makePatientToken(patient.id).token;
  doctorToken  = makeDoctorToken(doctor.id).token;
});

afterAll(async () => {
  await cleanTestData([patient?.id, doctor?.id]);
});

describe('Doctor discovery', () => {
  it('200 — lists verified doctors', async () => {
    const res = await request(app)
      .get('/api/doctors')
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('200 — filters by specialization', async () => {
    const res = await request(app)
      .get('/api/doctors?specialization=General')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('200 — gets single doctor profile', async () => {
    const res = await request(app)
      .get(`/api/doctors/${doctor.id}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(doctor.id);
    expect(res.body.data.licenseNumber).toBeUndefined(); // never exposed
  });

  it('200 — gets doctor availability for a date', async () => {
    const date = new Date(Date.now() + 86400000).toISOString().split('T')[0];
    const res  = await request(app)
      .get(`/api/doctors/${doctor.id}/availability?date=${date}`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('slots');
  });

  it('404 — unknown doctor returns 404', async () => {
    const res = await request(app)
      .get('/api/doctors/00000000-0000-0000-0000-000000000099')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(404);
  });
});

describe('Doctor profile update', () => {
  it('200 — doctor updates their own profile', async () => {
    const res = await request(app)
      .patch('/api/doctors/me/profile')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        bio:             'Specialist in general medicine with 5 years experience.',
        consultationFee: 500,
        availableFrom:   '09:00',
        availableTo:     '17:00',
        availableDays:   [1, 2, 3, 4, 5],
      });
    expect(res.status).toBe(200);
  });

  it('403 — patient cannot update doctor profile', async () => {
    const res = await request(app)
      .patch('/api/doctors/me/profile')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ bio: 'Should fail' });
    expect(res.status).toBe(403);
  });
});

describe('Doctor ratings', () => {
  it('400 — cannot rate without a completed appointment', async () => {
    const res = await request(app)
      .post(`/api/doctors/${doctor.id}/ratings`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        appointmentId: '00000000-0000-0000-0000-000000000001',
        rating:        5,
        review:        'Excellent doctor',
      });
    expect(res.status).toBe(400);
  });

  it('200 — gets doctor ratings list (empty initially)', async () => {
    const res = await request(app)
      .get(`/api/doctors/${doctor.id}/ratings`)
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});
