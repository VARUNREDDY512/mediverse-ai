import { query }      from '../../db/pool.js';
import { decryptPII } from '../../utils/crypto.js';
import { ApiError }   from '../../utils/apiResponse.js';
import { env }        from '../../config/env.js';
import { encryptPII, hashForLookup } from '../../utils/crypto.js';
import bcrypt from 'bcrypt';

const BCRYPT_ROUNDS = 12;

// ── List all users (paginated) ────────────────────────────────────────────────
export async function listUsers({ role, isActive, page = 1, limit = 20 }) {
  const offset = (page - 1) * limit;
  // isActive must be a true boolean or null — never undefined/string — to avoid Postgres 42883
  const isActiveParam = isActive === true ? true : isActive === false ? false : null;
  const { rows } = await query(
    `SELECT u.id, u.role, u.email, u.full_name, u.is_active,
            u.email_verified, u.last_login_at, u.created_at,
            dp.specialization, dp.license_verified
     FROM   users u
     LEFT   JOIN doctor_profiles dp ON dp.user_id = u.id
     WHERE  ($1::text IS NULL OR u.role::text = $1)
       AND  ($2::boolean IS NULL OR u.is_active = $2::boolean)
     ORDER  BY u.created_at DESC
     LIMIT  $3 OFFSET $4`,
    [role ?? null, isActiveParam, limit, offset]
  );

  return rows.map((r) => ({
    ...r,
    email:    decryptPII(r.email),
    fullName: decryptPII(r.full_name),
    full_name: undefined,
  }));
}

// ── Toggle user active status ─────────────────────────────────────────────────
export async function setUserStatus(adminId, userId, isActive) {
  if (adminId === userId) throw new ApiError(400, 'Cannot modify your own account');

  const { rows } = await query(
    `UPDATE users SET is_active = $1, updated_at = NOW()
     WHERE  id = $2
     RETURNING id, is_active, role`,
    [isActive, userId],
    { write: true }
  );
  if (!rows.length) throw new ApiError(404, 'User not found');
  return rows[0];
}

// ── Verify doctor license ─────────────────────────────────────────────────────
export async function verifyDoctorLicense(doctorId) {
  const { rows } = await query(
    `UPDATE doctor_profiles
     SET    license_verified = TRUE, updated_at = NOW()
     WHERE  user_id = $1
     RETURNING user_id, specialization, license_number, license_verified`,
    [doctorId],
    { write: true }
  );
  if (!rows.length) throw new ApiError(404, 'Doctor profile not found');
  return rows[0];
}

// ── Audit log query ───────────────────────────────────────────────────────────
export async function queryAuditLog({ actorId, action, targetType, from, to, page = 1 }) {
  const offset = (page - 1) * 50;
  const { rows } = await query(
    `SELECT al.id, al.actor_id, al.action, al.target_type,
            al.target_id, al.ip_address, al.user_agent,
            al.source, al.created_at
     FROM   audit_log al
     WHERE  ($1::uuid IS NULL OR al.actor_id    = $1)
       AND  ($2::text IS NULL OR al.action::text = $2)
       AND  ($3::text IS NULL OR al.target_type = $3)
       AND  ($4::timestamptz IS NULL OR al.created_at >= $4)
       AND  ($5::timestamptz IS NULL OR al.created_at <= $5)
     ORDER  BY al.created_at DESC
     LIMIT  50 OFFSET $6`,
    [actorId ?? null, action ?? null, targetType ?? null, from ?? null, to ?? null, offset]
  );
  return rows;
}

// ── Platform statistics ───────────────────────────────────────────────────────
export async function getStats() {
  const { rows } = await query(
    `SELECT
       (SELECT COUNT(*) FROM users WHERE role = 'patient' AND is_active = TRUE)  AS active_patients,
       (SELECT COUNT(*) FROM users WHERE role = 'doctor'  AND is_active = TRUE)  AS active_doctors,
       (SELECT COUNT(*) FROM medical_records)                                     AS total_records,
       (SELECT COUNT(*) FROM record_versions WHERE is_draft = FALSE)              AS total_versions,
       (SELECT COUNT(*) FROM appointments WHERE status = 'confirmed')             AS confirmed_appts,
       (SELECT COUNT(*) FROM prescriptions WHERE scan_status = 'complete')        AS scanned_rx,
       (SELECT COUNT(*) FROM access_grants WHERE status = 'approved')             AS active_grants`
  );
  return rows[0];
}

// ── Create admin account (dev/test only) ─────────────────────────────────────
export async function createAdminUser({ email, password, fullName, phone }) {
  if (env.NODE_ENV === 'production') {
    throw new ApiError(403, 'Admin creation from UI is disabled in production');
  }

  const emailHash = hashForLookup(email);
  const { rows: existing } = await query(
    'SELECT id FROM users WHERE email_hash = $1',
    [emailHash]
  );
  if (existing.length) {
    throw new ApiError(409, 'Email already registered');
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  const { rows } = await query(
    `INSERT INTO users
      (role, email, email_hash, full_name, phone, password_hash, is_active, email_verified)
     VALUES
      ('admin', $1, $2, $3, $4, $5, TRUE, TRUE)
     RETURNING id, role, created_at`,
    [
      encryptPII(email),
      emailHash,
      encryptPII(fullName),
      phone ? encryptPII(phone) : null,
      passwordHash,
    ],
    { write: true }
  );

  return rows[0];
}
