// ─────────────────────────────────────────────────────────────
// src/services/doctorService.js
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';

/**
 * List verified doctors with optional filters.
 * @param {{ name?, specialization?, page?, limit? }} params
 */
export async function listDoctors(params = {}) {
  const { data } = await apiClient.get('/doctors', { params });
  return data; // { ok, data: Doctor[], meta: { page, limit, total } }
}

/**
 * Get a single doctor's public profile.
 */
export async function getDoctorById(doctorId) {
  const { data } = await apiClient.get(`/doctors/${doctorId}`);
  return data.data;
}

/**
 * Get available appointment slots for a doctor on a given date.
 * @param {string} doctorId
 * @param {string} date   YYYY-MM-DD
 */
export async function getDoctorAvailability(doctorId, date) {
  const { data } = await apiClient.get(`/doctors/${doctorId}/availability`, {
    params: { date },
  });
  return data.data; // { slots: [{ time, available }] }
}

/**
 * Get paginated ratings for a doctor.
 */
export async function getDoctorRatings(doctorId, page = 1) {
  const { data } = await apiClient.get(`/doctors/${doctorId}/ratings`, {
    params: { page },
  });
  return data;
}

/**
 * Submit a rating for a doctor (patient only, after completed appointment).
 * @param {string} doctorId
 * @param {{ appointmentId, rating, review? }} payload
 */
export async function submitRating(doctorId, payload) {
  const { data } = await apiClient.post(`/doctors/${doctorId}/ratings`, payload);
  return data.data;
}

/**
 * Update the authenticated doctor's own profile.
 * @param {{ bio?, specialization?, consultationFee?, availableFrom?, availableTo?, availableDays? }} payload
 */
export async function updateMyProfile(payload) {
  const { data } = await apiClient.patch('/doctors/me/profile', payload);
  return data.data;
}
