// ─────────────────────────────────────────────────────────────
// src/services/api.js
// Legacy API wrapper — now delegates to apiClient so ALL calls
// share the same JWT refresh interceptor chain.
// Pages that import from here continue to work unchanged.
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';

// Re-export the shared client so pages can use `api` directly
export const api = apiClient;

// ── Auth ──────────────────────────────────────────────────────
export const authApi = {
  register:       (d)        => apiClient.post('/auth/register', d),
  login:          (d)        => apiClient.post('/auth/login', d),
  logout:         ()         => apiClient.post('/auth/logout'),
  me:             ()         => apiClient.get('/auth/me'),
  updateMe:       (d)        => apiClient.patch('/auth/me', d),
  changePassword: (d)        => apiClient.patch('/auth/password', d),
  refresh:        ()         => apiClient.post('/auth/refresh'),
};

// ── Doctors ───────────────────────────────────────────────────
export const doctorsApi = {
  list:           (p)        => apiClient.get('/doctors', { params: p }),
  getOne:         (id)       => apiClient.get(`/doctors/${id}`),
  availability:   (id, date) => apiClient.get(`/doctors/${id}/availability`, { params: { date } }),
  getRatings:     (id)       => apiClient.get(`/doctors/${id}/ratings`),
  submitRating:   (id, d)    => apiClient.post(`/doctors/${id}/ratings`, d),
  updateProfile:  (d)        => apiClient.patch('/doctors/me/profile', d),
};

// ── Appointments ──────────────────────────────────────────────
export const appointmentsApi = {
  list:           (p)        => apiClient.get('/appointments', { params: p }),
  book:           (d)        => apiClient.post('/appointments', d),
  getOne:         (id)       => apiClient.get(`/appointments/${id}`),
  updateStatus:   (id, d)    => apiClient.patch(`/appointments/${id}/status`, d),
  cancel:         (id)       => apiClient.delete(`/appointments/${id}`),
};

// ── Records ───────────────────────────────────────────────────
export const recordsApi = {
  get:            (pid)      => apiClient.get(`/records/${pid}`),
  listVersions:   (pid, p)   => apiClient.get(`/records/${pid}/versions`, { params: p }),
  getSummary:     (pid)      => apiClient.get(`/records/${pid}/summary`),
};

// ── Versions / Timeline ───────────────────────────────────────
export const versionsApi = {
  timeline:       (pid)      => apiClient.get(`/versions/${pid}/timeline`),
  diff:           (pid, f, t)=> apiClient.get(`/versions/${pid}/diff`, { params: { from: f, to: t } }),
  integrity:      (pid)      => apiClient.get(`/versions/${pid}/integrity`),
  drafts:         ()         => apiClient.get('/versions/drafts/me'),
};

// ── Access grants ─────────────────────────────────────────────
export const accessApi = {
  request:        (d)        => apiClient.post('/access/request', d),
  myGrants:       ()         => apiClient.get('/access/my-grants'),
  pending:        ()         => apiClient.get('/access/pending'),
  approve:        (id)       => apiClient.patch(`/access/${id}/approve`, {}),
  revoke:         (id)       => apiClient.patch(`/access/${id}/revoke`),
};

// ── Prescriptions ─────────────────────────────────────────────
export const prescriptionsApi = {
  getUploadUrl:   (d)        => apiClient.post('/prescriptions/upload-url', d),
  confirm:        (id)       => apiClient.post(`/prescriptions/${id}/confirm`),
  get:            (pid, id)  => apiClient.get(`/prescriptions/patient/${pid}/${id}`),
};

// ── AI ────────────────────────────────────────────────────────
export const aiApi = {
  getSummary:             (pid)         => apiClient.get(`/ai/summary/${pid}`),
  regenerateSummary:      (pid)         => apiClient.post(`/ai/summary/${pid}/regenerate`),
  transcriptionUploadUrl: (d)           => apiClient.post('/ai/transcription/upload-url', d),
  startTranscription:     (id, d = {})  => apiClient.post(`/ai/transcription/${id}/transcribe`, d),
  transcribeResult:       (id)          => apiClient.get(`/ai/transcription/${id}/result`),
};

// ── Notifications ─────────────────────────────────────────────
export const notificationsApi = {
  list:           (p)        => apiClient.get('/notifications', { params: p }),
  markRead:       (id)       => apiClient.patch(`/notifications/${id}/read`),
  markAllRead:    ()         => apiClient.patch('/notifications/read-all'),
};

// ── Admin ─────────────────────────────────────────────────────
export const adminApi = {
  stats:          ()         => apiClient.get('/admin/stats'),
  listUsers:      (p)        => apiClient.get('/admin/users', { params: p }),
  createAdmin:    (d)        => apiClient.post('/admin/users/admin', d),
  setUserStatus:  (id, d)    => apiClient.patch(`/admin/users/${id}/status`, d),
  verifyDoctor:   (id)       => apiClient.post(`/admin/doctors/${id}/verify`),
  auditLog:       (p)        => apiClient.get('/admin/audit-log', { params: p }),
};

// ── S3 direct upload ──────────────────────────────────────────
export async function uploadToS3(url, file, onProgress) {
  const { default: axios } = await import('axios');
  return axios.put(url, file, {
    headers: { 'Content-Type': file.type },
    onUploadProgress: (e) => {
      if (e.total) onProgress?.(Math.round((e.loaded / e.total) * 100));
    },
  });
}
