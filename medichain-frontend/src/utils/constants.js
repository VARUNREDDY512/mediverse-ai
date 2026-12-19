// ─────────────────────────────────────────────────────────────
// src/utils/constants.js
// All app-wide constants. Never scatter magic strings in pages.
// ─────────────────────────────────────────────────────────────

// ── Storage keys ──────────────────────────────────────────────
export const STORAGE_KEYS = {
  ACCESS_TOKEN:  import.meta.env.VITE_ACCESS_TOKEN_KEY  ?? 'mc_access_token',
  REFRESH_TOKEN: import.meta.env.VITE_REFRESH_TOKEN_KEY ?? 'mc_refresh_token',
  THEME:         'mc_theme',
  AUTH:          'mc-auth',
};

// ── API config ────────────────────────────────────────────────
export const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';
export const REQUEST_TIMEOUT_MS = 15_000;

// ── Polling intervals ─────────────────────────────────────────
export const NOTIF_POLL_MS = Number(import.meta.env.VITE_NOTIF_POLL_MS) || 30_000;
export const AI_POLL_MS    = Number(import.meta.env.VITE_AI_POLL_MS)    || 3_000;

// ── User roles ────────────────────────────────────────────────
export const ROLES = {
  PATIENT: 'patient',
  DOCTOR:  'doctor',
  ADMIN:   'admin',
};

// ── Appointment statuses ──────────────────────────────────────
export const APPT_STATUS = {
  PENDING:    'pending',
  CONFIRMED:  'confirmed',
  COMPLETED:  'completed',
  CANCELLED:  'cancelled',
  NO_SHOW:    'no_show',
};

// ── Grant statuses ────────────────────────────────────────────
export const GRANT_STATUS = {
  PENDING:  'pending',
  APPROVED: 'approved',
  REVOKED:  'revoked',
  EXPIRED:  'expired',
};

// ── AI scan statuses ──────────────────────────────────────────
export const SCAN_STATUS = {
  PENDING:    'pending',
  PROCESSING: 'processing',
  COMPLETE:   'complete',
  FAILED:     'failed',
};

// ── Route paths ───────────────────────────────────────────────
export const ROUTES = {
  HOME:         '/',
  LOGIN:        '/login',
  REGISTER:     '/register',
  DASHBOARD:    '/dashboard',
  ADMIN_DASHBOARD: '/admin',
  ADMIN_USERS:  '/admin/users',
  ADMIN_DOCTORS:'/admin/doctors',
  ADMIN_AUDIT:  '/admin/audit-log',
  DOCTORS:      '/doctors',
  DOCTOR_PROFILE: (id = ':id') => `/doctors/${id}`,
  PATIENT_RECORD: (patientId = ':patientId') => `/patients/${patientId}/records`,
  BOOK_APPT:    (id = ':id') => `/doctors/${id}/book`,
  APPOINTMENTS: '/appointments',
  RECORDS:      '/records',
  TIMELINE:     '/records/timeline',
  ACCESS:       '/access',
  UPLOAD:       '/prescriptions/upload',
  AI_TOOLS:     '/ai-tools',
  AI_STATUS:    (id = ':id') => `/ai/status/${id}`,
  NOTIFICATIONS:'/notifications',
  SETTINGS:     '/settings',
};

export function getDefaultRouteForRole(role) {
  if (role === ROLES.ADMIN) return ROUTES.ADMIN_DASHBOARD;
  return ROUTES.DASHBOARD;
}

// ── Error codes from backend ──────────────────────────────────
export const ERROR_CODES = {
  UNAUTHORIZED:    401,
  FORBIDDEN:       403,
  NOT_FOUND:       404,
  CONFLICT:        409,
  UNPROCESSABLE:   422,
  SERVER_ERROR:    500,
};

// ── Toast durations (ms) ──────────────────────────────────────
export const TOAST = {
  SHORT:  2500,
  NORMAL: 3500,
  LONG:   5000,
};
