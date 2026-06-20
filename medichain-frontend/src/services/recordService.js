// ─────────────────────────────────────────────────────────────
// src/services/recordService.js
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';

/**
 * Get the medical record metadata for a patient.
 */
export async function getMedicalRecord(patientId) {
  const { data } = await apiClient.get(`/records/${patientId}`);
  return data.data;
}

/**
 * List record versions with cursor-based pagination.
 * @param {string} patientId
 * @param {{ cursor?, limit? }} params
 */
export async function listRecordVersions(patientId, params = {}) {
  const { data } = await apiClient.get(`/records/${patientId}/versions`, { params });
  return data; // { ok, data: Version[], meta: { hasMore, nextCursor } }
}

/**
 * Get a specific record version.
 */
export async function getRecordVersion(patientId, versionId) {
  const { data } = await apiClient.get(
    `/records/${patientId}/versions/${versionId}`
  );
  return data.data;
}

/**
 * Create a new treatment version (doctor only).
 * @param {string} patientId
 * @param {{ expectedVersion, data, visitType, chiefComplaint?, isDraft? }} payload
 */
export async function createRecordVersion(patientId, payload) {
  const { data } = await apiClient.post(
    `/records/${patientId}/versions`,
    payload
  );
  return data.data;
}

/**
 * Get the AI-generated summary for a patient's records.
 */
export async function getRecordSummary(patientId) {
  const { data } = await apiClient.get(`/records/${patientId}/summary`);
  return data.data;
}

// ── Versioning module ─────────────────────────────────────────

/**
 * Full annotated timeline with diffs.
 */
export async function getTimeline(patientId, includeData = false) {
  const { data } = await apiClient.get(`/versions/${patientId}/timeline`, {
    params: { includeData },
  });
  return data.data;
}

/**
 * Structured diff between two specific versions.
 */
export async function getVersionDiff(patientId, fromVersionId, toVersionId) {
  const { data } = await apiClient.get(`/versions/${patientId}/diff`, {
    params: { from: fromVersionId, to: toVersionId },
  });
  return data.data;
}

/**
 * Integrity check — verifies SHA-256 hashes on all versions.
 */
export async function verifyIntegrity(patientId) {
  const { data } = await apiClient.get(`/versions/${patientId}/integrity`);
  return data.data;
}

/**
 * List the authenticated doctor's own drafts.
 */
export async function listMyDrafts() {
  const { data } = await apiClient.get('/versions/drafts/me');
  return data.data;
}
