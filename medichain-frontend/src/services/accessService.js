// ─────────────────────────────────────────────────────────────
// src/services/accessService.js
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';

/**
 * Doctor requests access to a patient's records.
 * @param {{ patientId, reason, requestedDuration? }} payload
 */
export async function requestAccess(payload) {
  const { data } = await apiClient.post('/access/request', payload);
  return data.data;
}

/**
 * List all grants visible to the current user.
 * (Patients see grants on their records; doctors see their own grants.)
 */
export async function listMyGrants() {
  const { data } = await apiClient.get('/access/my-grants');
  return data.data ?? [];
}

/**
 * List pending access requests awaiting the patient's approval.
 */
export async function listPendingRequests() {
  const { data } = await apiClient.get('/access/pending');
  return data.data ?? [];
}

/**
 * Patient approves a grant.
 * @param {string} grantId
 * @param {{ expiresAt? }} options   Optional expiry override
 */
export async function approveAccess(grantId, options = {}) {
  const { data } = await apiClient.patch(`/access/${grantId}/approve`, options);
  return data.data;
}

/**
 * Patient revokes an approved grant.
 */
export async function revokeAccess(grantId) {
  const { data } = await apiClient.patch(`/access/${grantId}/revoke`);
  return data.data;
}

/**
 * Convenience: load pending + all grants in a single call.
 * Deduplicates by grant ID.
 */
export async function loadAllGrants() {
  const [pending, mine] = await Promise.all([
    listPendingRequests(),
    listMyGrants(),
  ]);

  const map = new Map();
  [...pending, ...mine].forEach((g) => map.set(g.id, g));

  return [...map.values()].sort(
    (a, b) => new Date(b.created_at) - new Date(a.created_at)
  );
}
