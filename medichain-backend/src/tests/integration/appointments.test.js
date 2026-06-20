// src/tests/integration/appointments.test.js
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import request from 'supertest';
import { createApp }  from '../../app.js';
import { createTestUser, createTestAppointment, cleanTestData } from '../fixtures/db.js';
import { makePatientToken, makeDoctorToken } from '../helpers/tokenFactory.js';

const app = createApp();

let patient, doctor;
let patientToken, doctorToken;
let appointmentId;

beforeAll(async () => {
  patient      = await createTestUser({ role: 'patient' });
  doctor       = await createTestUser({ role: 'doctor' });
  patientToken = makePatientToken(patient.id).token;
  doctorToken  = makeDoctorToken(doctor.id).token;
});

afterAll(async () => {
  await cleanTestData([patient?.id, doctor?.id]);
});

describe('Appointment booking', () => {
  it('201 — patient books an appointment', async () => {
    const scheduledAt = new Date(Date.now() + 48 * 3600 * 1000).toISOString();
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${patientToken}`)
      .send({
        doctorId:        doctor.id,
        scheduledAt,
        durationMins:    30,
        appointmentType: 'in_person',
        reason:          'Annual checkup',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('pending');
    appointmentId = res.body.data.id;
  });

  it('403 — doctor cannot book an appointment as patient', async () => {
    const res = await request(app)
      .post('/api/appointments')
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({
        doctorId:     doctor.id,
        scheduledAt:  new Date(Date.now() + 72 * 3600 * 1000).toISOString(),
        durationMins: 30,
        reason:       'Should fail',
      });
    expect(res.status).toBe(403);
  });

  it('200 — doctor confirms the appointment', async () => {
    const res = await request(app)
      .patch(`/api/appointments/${appointmentId}/status`)
      .set('Authorization', `Bearer ${doctorToken}`)
      .send({ status: 'confirmed' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('confirmed');
  });

  it('200 — patient can view their appointment', async () => {
    const res = await request(app)
      .get(`/api/appointments/${appointmentId}`)
      .set('Authorization', `Bearer ${patientToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe(appointmentId);
  });

  it('400 — patient cannot confirm an appointment (wrong role transition)', async () => {
    const res = await request(app)
      .patch(`/api/appointments/${appointmentId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'confirmed' });

    expect(res.status).toBe(400);
  });

  it('200 — patient cancels the appointment', async () => {
    const res = await request(app)
      .patch(`/api/appointments/${appointmentId}/status`)
      .set('Authorization', `Bearer ${patientToken}`)
      .send({ status: 'cancelled', cancellationReason: 'Cannot make it' });

    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('cancelled');
  });

  it('200 — patient lists their appointments', async () => {
    const res = await request(app)
      .get('/api/appointments')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
  });
});

describe('Notifications', () => {
  it('200 — patient gets notification list', async () => {
    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.meta).toHaveProperty('unreadCount');
  });

  it('200 — patient marks all notifications read', async () => {
    const res = await request(app)
      .patch('/api/notifications/read-all')
      .set('Authorization', `Bearer ${patientToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data.marked).toBe(true);
  });
});
