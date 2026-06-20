export const ROLES = {
  PATIENT: 'patient',
  DOCTOR:  'doctor',
  ADMIN:   'admin',
};

export const GRANT_STATUS = {
  PENDING:  'pending',
  APPROVED: 'approved',
  REVOKED:  'revoked',
  EXPIRED:  'expired',
};

export const SCAN_STATUS = {
  PENDING:    'pending',
  PROCESSING: 'processing',
  COMPLETE:   'complete',
  FAILED:     'failed',
};

export const APPT_STATUS = {
  PENDING:   'pending',
  CONFIRMED: 'confirmed',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW:   'no_show',
};

export const NOTIF_TYPES = {
  ACCESS_REQUEST:        'access_request',
  ACCESS_APPROVED:       'access_approved',
  ACCESS_REVOKED:        'access_revoked',
  APPOINTMENT_BOOKED:    'appointment_booked',
  APPOINTMENT_CONFIRMED: 'appointment_confirmed',
  NEW_VERSION:           'new_version',
  AI_COMPLETE:           'ai_complete',
  SYSTEM:                'system',
};

export const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
];

export const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024; // 20 MB
export const PRESIGNED_URL_EXPIRY_SEC = 90;
export const GRANT_CACHE_DEFAULT_TTL_SEC = 3600;
export const JTI_REVOKE_TTL_SEC = 900; // 15 min = access token lifetime
