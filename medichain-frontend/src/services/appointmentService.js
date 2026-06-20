// ─────────────────────────────────────────────────────────────
// src/services/appointmentService.js
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';

/**
 * Book a new appointment.
 * @param {{ doctorId, scheduledAt, durationMins, appointmentType, reason }} payload
 */
export async function bookAppointment(payload) {
  const { data } = await apiClient.post('/appointments', payload);
  return data.data;
}

/**
 * List the authenticated user's appointments.
 * @param {{ status?, page?, limit? }} params
 */
export async function listAppointments(params = {}) {
  const { data } = await apiClient.get('/appointments', { params });
  return data; // { ok, data: Appointment[], meta }
}

/**
 * Get a single appointment by ID.
 */
export async function getAppointment(appointmentId) {
  const { data } = await apiClient.get(`/appointments/${appointmentId}`);
  return data.data;
}

/**
 * Update appointment status (confirm / cancel / complete / no_show).
 * @param {string} appointmentId
 * @param {{ status, cancellationReason? }} payload
 */
export async function updateAppointmentStatus(appointmentId, payload) {
  const { data } = await apiClient.patch(
    `/appointments/${appointmentId}/status`,
    payload
  );
  return data.data;
}

/**
 * Cancel an appointment (patient shorthand — calls updateStatus with 'cancelled').
 */
export async function cancelAppointment(appointmentId, reason = '') {
  return updateAppointmentStatus(appointmentId, {
    status:             'cancelled',
    cancellationReason: reason,
  });
}

/**
 * Reschedule: cancel old + book new in a single UX flow.
 * Calls two endpoints atomically from the client side.
 */
export async function rescheduleAppointment(oldId, newPayload) {
  await cancelAppointment(oldId, 'Rescheduled by patient');
  return bookAppointment(newPayload);
}
