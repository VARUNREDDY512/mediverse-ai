// ─────────────────────────────────────────────────────────────
// src/services/prescriptionService.js
// ─────────────────────────────────────────────────────────────

import axios      from 'axios';
import apiClient  from './apiClient.js';
import { AI_POLL_MS, SCAN_STATUS } from '../utils/constants.js';

/**
 * Get a presigned S3 PUT URL for direct browser → S3 upload.
 * @param {{ patientId, mimeType, fileSizeBytes, fileName }} payload
 * @returns {{ prescriptionId, uploadUrl, expiresIn }}
 */
export async function getUploadUrl(payload) {
  const { data } = await apiClient.post('/prescriptions/upload-url', payload);
  return data.data;
}

/**
 * Upload file directly to S3 using the presigned URL.
 * Progress: 0–100 via onProgress callback.
 */
export async function uploadToS3(presignedUrl, file, onProgress) {
  await axios.put(presignedUrl, file, {
    headers: { 'Content-Type': file.type },
    onUploadProgress: (event) => {
      if (event.total) {
        onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    },
  });
}

/**
 * Confirm the upload is complete and trigger AI processing.
 */
export async function confirmUpload(prescriptionId) {
  const { data } = await apiClient.post(`/prescriptions/${prescriptionId}/confirm`);
  return data.data;
}

/**
 * Get a prescription record (includes scan_status and AI result link).
 */
export async function getPrescription(patientId, prescriptionId) {
  const { data } = await apiClient.get(
    `/prescriptions/patient/${patientId}/${prescriptionId}`
  );
  return data.data;
}

/**
 * Get AI result for a prescription (OCR / handwriting / transcript).
 */
export async function getAiResult(prescriptionId) {
  const { data } = await apiClient.get(
    `/ai/transcription/${prescriptionId}/result`
  );
  return data.data;
}

/**
 * Get AI treatment summary for a patient.
 */
export async function getAiSummary(patientId) {
  const { data } = await apiClient.get(`/ai/summary/${patientId}`);
  return data.data;
}

/**
 * Trigger regeneration of AI summary (patient / admin only).
 */
export async function regenerateAiSummary(patientId) {
  const { data } = await apiClient.post(`/ai/summary/${patientId}/regenerate`);
  return data.data;
}

// ─────────────────────────────────────────────────────────────
// Full upload + confirm pipeline (used by PrescriptionUploadPage)
// ─────────────────────────────────────────────────────────────

/**
 * High-level: request URL → upload → confirm → return prescriptionId.
 *
 * @param {string}   patientId
 * @param {File}     file
 * @param {Function} onStage     Called with 'requesting'|'uploading'|'confirming'
 * @param {Function} onProgress  Upload byte progress 0–100
 * @returns {string} prescriptionId
 */
export async function uploadPrescription(patientId, file, onStage, onProgress) {
  // 1. Request presigned URL
  onStage?.('requesting');
  const { prescriptionId, uploadUrl } = await getUploadUrl({
    patientId,
    mimeType:      file.type,
    fileSizeBytes: file.size,
    fileName:      file.name,
  });

  // 2. Upload directly to S3
  onStage?.('uploading');
  await uploadToS3(uploadUrl, file, onProgress);

  // 3. Confirm and start AI processing
  onStage?.('confirming');
  await confirmUpload(prescriptionId);

  return prescriptionId;
}

// ─────────────────────────────────────────────────────────────
// Polling helper for AI processing status
// ─────────────────────────────────────────────────────────────

/**
 * Poll a prescription until scan_status is 'complete' or 'failed'.
 *
 * @param {string}   patientId
 * @param {string}   prescriptionId
 * @param {Function} onUpdate   Called with the latest prescription object
 * @param {number}   intervalMs Poll interval (default: AI_POLL_MS from env)
 * @returns {Function} stop     Call to cancel polling
 */
export function pollAiStatus(patientId, prescriptionId, onUpdate, intervalMs = AI_POLL_MS) {
  let stopped = false;
  let timer;

  async function tick() {
    if (stopped) return;
    try {
      const presc = await getPrescription(patientId, prescriptionId);
      onUpdate(presc);

      if (
        presc.scan_status === SCAN_STATUS.COMPLETE ||
        presc.scan_status === SCAN_STATUS.FAILED
      ) {
        stopped = true;
        return;
      }
    } catch {
      // Non-fatal — keep polling
    }

    if (!stopped) {
      timer = setTimeout(tick, intervalMs);
    }
  }

  // Start after a short delay to let the server begin processing
  timer = setTimeout(tick, 800);

  return function stop() {
    stopped = true;
    clearTimeout(timer);
  };
}
