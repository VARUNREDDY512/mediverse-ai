// src/tests/unit/appointments.service.test.js
import { describe, it, expect, jest, beforeEach } from '@jest/globals';

jest.mock('../../db/pool.js', () => ({
  query:       jest.fn(),
  transaction: jest.fn((fn) => fn({ query: jest.fn().mockResolvedValue({ rows: [{ id: 'a1', status: 'pending', patient_id: 'p1', doctor_id: 'd1', scheduled_at: new Date() }] }) })),
}));
jest.mock('../notifications/notifications.service.js', () => ({ notifyUser: jest.fn() }));

import { query }               from '../../db/pool.js';
import * as appointmentsService from '../../domains/appointments/appointments.service.js';

const BASE_APPT = {
  id:         'a1',
  patient_id: 'p1',
  doctor_id:  'd1',
  scheduled_at: new Date(),
  status:     'pending',
};

describe('appointmentsService.updateStatus — state machine', () => {
  beforeEach(() => jest.clearAllMocks());

  const cases = [
    // [role,      currentStatus, targetStatus,  shouldPass]
    ['doctor',  'pending',   'confirmed',  true],
    ['doctor',  'pending',   'cancelled',  true],
    ['doctor',  'confirmed', 'completed',  true],
    ['doctor',  'confirmed', 'no_show',    true],
    ['patient', 'pending',   'cancelled',  true],
    ['patient', 'confirmed', 'cancelled',  true],
    ['patient', 'pending',   'confirmed',  false], // patient can't confirm
    ['doctor',  'completed', 'confirmed',  false], // can't go backwards
    ['doctor',  'pending',   'no_show',    false], // must confirm first
  ];

  cases.forEach(([role, from, to, pass]) => {
    it(`${role} transitions ${from} → ${to} should ${pass ? 'PASS' : 'FAIL'}`, async () => {
      const appt   = { ...BASE_APPT, status: from };
      const userId = role === 'doctor' ? 'd1' : 'p1';

      query
        .mockResolvedValueOnce({ rows: [appt] })                   // getAppointment
        .mockResolvedValueOnce({ rows: [{ ...appt, status: to }] }); // update

      const call = () => appointmentsService.updateStatus(userId, role, 'a1', { status: to });

      if (pass) {
        await expect(call()).resolves.toBeDefined();
      } else {
        await expect(call()).rejects.toMatchObject({ statusCode: 400 });
      }
    });
  });

  it('throws 403 when patient tries to update another patient appointment', async () => {
    query.mockResolvedValueOnce({ rows: [{ ...BASE_APPT, patient_id: 'other-patient' }] });
    await expect(
      appointmentsService.updateStatus('p1', 'patient', 'a1', { status: 'cancelled' })
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it('throws 404 when appointment does not exist', async () => {
    query.mockResolvedValueOnce({ rows: [] });
    await expect(
      appointmentsService.updateStatus('p1', 'patient', 'bad-id', { status: 'cancelled' })
    ).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('appointmentsService.bookAppointment', () => {
  it('throws 400 when doctor is not verified', async () => {
    query.mockResolvedValueOnce({ rows: [] }); // no verified doctor profile
    await expect(
      appointmentsService.bookAppointment('p1', {
        doctorId:        'd1',
        scheduledAt:     new Date(Date.now() + 86400000).toISOString(),
        durationMins:    30,
        appointmentType: 'in_person',
        reason:          'Routine checkup',
      })
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('throws 409 on scheduling conflict', async () => {
    query
      .mockResolvedValueOnce({ rows: [{ user_id: 'd1' }] })     // verified doctor
      .mockResolvedValueOnce({ rows: [{ id: 'existing-appt' }] }); // clash
    await expect(
      appointmentsService.bookAppointment('p1', {
        doctorId:        'd1',
        scheduledAt:     new Date(Date.now() + 86400000).toISOString(),
        durationMins:    30,
        appointmentType: 'in_person',
        reason:          'Routine checkup',
      })
    ).rejects.toMatchObject({ statusCode: 409 });
  });
});
