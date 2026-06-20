import { query }              from '../../db/pool.js';
import { redisCache }         from '../../db/redis.js';
import { ApiError }           from '../../utils/apiResponse.js';
import { GRANT_CACHE_DEFAULT_TTL_SEC } from '../../config/constants.js';
import { decryptPII }         from '../../utils/crypto.js';

// Internal notification helper — lazy import to avoid circular deps
async function notify(userId, payload) {
  const { notifyUser } = await import('../notifications/notifications.service.js');
  return notifyUser(userId, payload);
}

// ── Doctor requests access ────────────────────────────────────────────────────
export async function requestAccess(doctorId, { patientId, reason, appointmentId, expiresAt }) {
  const { rows: recRows } = await query(
    'SELECT id FROM medical_records WHERE patient_id = $1', [patientId]
  );
  if (!recRows.length) throw new ApiError(404, 'Patient not found');
  const recordId = recRows[0].id;

  // Block duplicate pending/approved grants
  const { rows: existing } = await query(
    `SELECT id, status FROM access_grants
     WHERE  doctor_id = $1 AND record_id = $2
       AND  status IN ('pending','approved')`,
    [doctorId, recordId]
  );
  if (existing.length) {
    throw new ApiError(409, `A grant is already ${existing[0].status} for this patient`);
  }

  const { rows } = await query(
    `INSERT INTO access_grants
       (doctor_id, record_id, requested_by, reason, appointment_id, expires_at)
     VALUES ($1,$2,$3,$4,$5,$6)
     RETURNING id, status, requested_at`,
    [doctorId, recordId, doctorId, reason, appointmentId ?? null, expiresAt ?? null],
    { write: true }
  );
  const grant = rows[0];

  await notify(patientId, {
    type:    'access_request',
    title:   'New record access request',
    body:    'A doctor has requested access to your medical records.',
    payload: { grantId: grant.id, doctorId },
  });

  return grant;
}

// ── Patient approves ──────────────────────────────────────────────────────────
export async function approveAccess(patientId, grantId, expiresAt) {
  const grant = await _assertGrantOwnership(patientId, grantId);

  if (grant.status !== 'pending') {
    throw new ApiError(400, `Cannot approve a grant with status "${grant.status}"`);
  }

  const { rows } = await query(
    `UPDATE access_grants
     SET    status       = 'approved',
            responded_at = NOW(),
            expires_at   = COALESCE($1, expires_at)
     WHERE  id = $2
     RETURNING id, doctor_id, expires_at`,
    [expiresAt ?? null, grantId],
    { write: true }
  );
  const updated = rows[0];

  // Cache approval
  const ttlSec = updated.expires_at
    ? Math.max(10, Math.floor((new Date(updated.expires_at) - Date.now()) / 1000))
    : GRANT_CACHE_DEFAULT_TTL_SEC;
  await redisCache.set(`grant:${updated.doctor_id}:${patientId}`, 'ok', 'EX', ttlSec);

  await notify(updated.doctor_id, {
    type:    'access_approved',
    title:   'Record access approved',
    body:    'Your request to access patient records has been approved.',
    payload: { grantId },
  });

  return updated;
}

// ── Patient revokes ───────────────────────────────────────────────────────────
export async function revokeAccess(patientId, grantId) {
  const grant = await _assertGrantOwnership(patientId, grantId);

  if (grant.status === 'revoked') {
    throw new ApiError(400, 'Grant is already revoked');
  }

  const { rows } = await query(
    `UPDATE access_grants
     SET    status     = 'revoked',
            revoked_at = NOW(),
            revoked_by = $1
     WHERE  id = $2
     RETURNING id, doctor_id`,
    [patientId, grantId],
    { write: true }
  );
  const updated = rows[0];

  // Immediately invalidate cache
  await redisCache.del(`grant:${updated.doctor_id}:${patientId}`);

  await notify(updated.doctor_id, {
    type:    'access_revoked',
    title:   'Record access revoked',
    body:    'Your access to a patient\'s medical records has been revoked.',
    payload: { grantId },
  });

  return updated;
}

// ── List grants for current user ──────────────────────────────────────────────
export async function myGrants(userId, role) {
  if (role === 'doctor') {
    const { rows } = await query(
      `SELECT ag.id, ag.status, ag.reason, ag.requested_at,
              ag.responded_at, ag.expires_at, ag.record_id,
              mr.patient_id,
              u.full_name AS patient_encrypted_name
       FROM   access_grants ag
       JOIN   medical_records mr ON mr.id = ag.record_id
       JOIN   users u ON u.id = mr.patient_id
       WHERE  ag.doctor_id = $1
       ORDER  BY ag.requested_at DESC
       LIMIT  100`,
      [userId]
    );
    return rows.map((row) => ({
      ...row,
      patient_name: decryptPII(row.patient_encrypted_name),
    }));
  }

  // Patient: show who has access to their record
  const { rows } = await query(
    `SELECT ag.id, ag.status, ag.reason, ag.requested_at,
            ag.responded_at, ag.expires_at, ag.doctor_id,
            dp.specialization, dp.avg_rating,
            u.full_name AS doctor_encrypted_name
     FROM   access_grants ag
     JOIN   medical_records mr ON mr.id = ag.record_id
     JOIN   doctor_profiles dp ON dp.user_id = ag.doctor_id
     JOIN   users u ON u.id = ag.doctor_id
     WHERE  mr.patient_id = $1
     ORDER  BY ag.requested_at DESC
     LIMIT  100`,
    [userId]
  );
  return rows.map((row) => ({
    ...row,
    doctor_name: decryptPII(row.doctor_encrypted_name),
  }));
}

// ── Pending requests for patient ──────────────────────────────────────────────
export async function pendingRequests(patientId) {
  const { rows } = await query(
    `SELECT ag.id, ag.doctor_id, ag.reason, ag.requested_at,
            ag.appointment_id, dp.specialization,
            u.full_name AS doctor_encrypted_name
     FROM   access_grants ag
     JOIN   medical_records mr ON mr.id = ag.record_id
     JOIN   doctor_profiles dp ON dp.user_id = ag.doctor_id
     JOIN   users u ON u.id = ag.doctor_id
     WHERE  mr.patient_id = $1
       AND  ag.status     = 'pending'
     ORDER  BY ag.requested_at DESC`,
    [patientId]
  );
  return rows.map((row) => ({
    ...row,
    doctor_name: decryptPII(row.doctor_encrypted_name),
  }));
}

// ── Internal helper ───────────────────────────────────────────────────────────
async function _assertGrantOwnership(patientId, grantId) {
  const { rows } = await query(
    `SELECT ag.id, ag.status, ag.doctor_id
     FROM   access_grants ag
     JOIN   medical_records mr ON mr.id = ag.record_id
     WHERE  ag.id = $1 AND mr.patient_id = $2`,
    [grantId, patientId]
  );
  if (!rows.length) throw new ApiError(404, 'Grant not found');
  return rows[0];
}
