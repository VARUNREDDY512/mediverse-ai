import bcrypt           from 'bcrypt';
import jwt              from 'jsonwebtoken';
import crypto           from 'crypto';
import { v4 as uuid }   from 'uuid';
import { query, transaction } from '../../db/pool.js';
import { redisCache }         from '../../db/redis.js';
import { encryptPII, decryptPII, hashForLookup } from '../../utils/crypto.js';
import { ApiError }           from '../../utils/apiResponse.js';
import { env }                from '../../config/env.js';
import { JTI_REVOKE_TTL_SEC } from '../../config/constants.js';

const BCRYPT_ROUNDS = 12;

// ── Register ──────────────────────────────────────────────────────────────────
export async function register({ email, password, fullName, role, phone, specialization, licenseNumber }) {
  const emailHash = hashForLookup(email);

  // Duplicate email check
  const { rows: existing } = await query(
    'SELECT id FROM users WHERE email_hash = $1', [emailHash]
  );
  if (existing.length) throw new ApiError(409, 'Email already registered');

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

  return transaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO users
         (role, email, email_hash, full_name, phone, password_hash)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, role, created_at`,
      [
        role,
        encryptPII(email),
        emailHash,
        encryptPII(fullName),
        phone ? encryptPII(phone) : null,
        passwordHash,
      ]
    );
    const user = rows[0];

    if (role === 'patient') {
      await client.query('INSERT INTO patient_profiles (user_id) VALUES ($1)', [user.id]);
      await client.query('INSERT INTO medical_records (patient_id) VALUES ($1)', [user.id]);
    }

    if (role === 'doctor') {
      await client.query(
        `INSERT INTO doctor_profiles (user_id, specialization, license_number)
         VALUES ($1,$2,$3)`,
        [user.id, specialization, licenseNumber]
      );
    }

    return { id: user.id, role: user.role, createdAt: user.created_at };
  });
}

// ── Login ─────────────────────────────────────────────────────────────────────
export async function login({ email, password }, ip, userAgent) {
  const emailHash = hashForLookup(email);
  const { rows } = await query(
    `SELECT id, role, password_hash, is_active, email_verified
     FROM users WHERE email_hash = $1`, [emailHash]
  );

  if (!rows.length) throw new ApiError(401, 'Invalid email or password');
  const user = rows[0];

  if (!user.is_active) throw new ApiError(403, 'Account suspended');

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) throw new ApiError(401, 'Invalid email or password');

  await query(
    'UPDATE users SET last_login_at = NOW() WHERE id = $1',
    [user.id], { write: true }
  );

  const { accessToken, jti } = issueAccessToken(user);
  const refreshToken         = await issueRefreshToken(user.id, ip, userAgent);

  return { accessToken, refreshToken, user: { id: user.id, role: user.role } };
}

// ── Refresh token rotation ────────────────────────────────────────────────────
export async function rotateRefreshToken(rawToken) {
  const tokenHash = hashToken(rawToken);
  const { rows } = await query(
    'SELECT id, user_id, expires_at, revoked FROM refresh_tokens WHERE token_hash = $1',
    [tokenHash]
  );

  if (!rows.length)                             throw new ApiError(401, 'Invalid refresh token');
  if (rows[0].revoked)                          throw new ApiError(401, 'Refresh token revoked');
  if (new Date(rows[0].expires_at) < new Date()) throw new ApiError(401, 'Refresh token expired');

  // Single-use: revoke immediately
  await query(
    'UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW() WHERE id = $1',
    [rows[0].id], { write: true }
  );

  const { rows: userRows } = await query(
    'SELECT id, role FROM users WHERE id = $1', [rows[0].user_id]
  );

  const { accessToken } = issueAccessToken(userRows[0]);
  const refreshToken    = await issueRefreshToken(userRows[0].id);

  return { accessToken, refreshToken };
}

// ── Logout ────────────────────────────────────────────────────────────────────
export async function logout(userId, jti) {
  await query(
    `UPDATE refresh_tokens SET revoked = TRUE, revoked_at = NOW()
     WHERE user_id = $1 AND revoked = FALSE`,
    [userId], { write: true }
  );
  if (jti) {
    await redisCache.set(`jti:${jti}`, '1', 'EX', JTI_REVOKE_TTL_SEC);
  }
}

// ── Get profile ───────────────────────────────────────────────────────────────
export async function getProfile(userId) {
  const { rows } = await query(
    `SELECT u.id, u.role, u.email, u.full_name, u.phone, u.last_login_at,
            u.created_at,
            dp.specialization, dp.avg_rating, dp.license_verified,
            dp.consultation_fee, dp.years_experience
     FROM   users u
     LEFT   JOIN doctor_profiles dp ON dp.user_id = u.id
     WHERE  u.id = $1`, [userId]
  );
  if (!rows.length) throw new ApiError(404, 'User not found');
  const u = rows[0];
  return {
    id:          u.id,
    role:        u.role,
    email:       decryptPII(u.email),
    fullName:    decryptPII(u.full_name),
    phone:       decryptPII(u.phone),
    lastLoginAt: u.last_login_at,
    createdAt:   u.created_at,
    ...(u.specialization && {
      doctorProfile: {
        specialization:   u.specialization,
        avgRating:        parseFloat(u.avg_rating),
        licenseVerified:  u.license_verified,
        consultationFee:  u.consultation_fee,
        yearsExperience:  u.years_experience,
      },
    }),
  };
}

// ── Update basic profile ──────────────────────────────────────────────────────
export async function updateProfile(userId, { fullName, phone }) {
  const updates = [];
  const values  = [];

  if (fullName !== undefined) {
    values.push(encryptPII(fullName));
    updates.push(`full_name = $${values.length}`);
  }

  if (phone !== undefined) {
    values.push(phone ? encryptPII(phone) : null);
    updates.push(`phone = $${values.length}`);
  }

  if (!updates.length) {
    return getProfile(userId);
  }

  values.push(userId);

  const { rowCount } = await query(
    `UPDATE users
     SET    ${updates.join(', ')},
            updated_at = NOW()
     WHERE  id = $${values.length}`,
    values,
    { write: true }
  );

  if (!rowCount) throw new ApiError(404, 'User not found');

  return getProfile(userId);
}

// ── Change password ───────────────────────────────────────────────────────────
export async function changePassword(userId, { currentPassword, newPassword }) {
  const { rows } = await query(
    'SELECT password_hash FROM users WHERE id = $1', [userId]
  );
  if (!rows.length) throw new ApiError(404, 'User not found');
  const valid = await bcrypt.compare(currentPassword, rows[0].password_hash);
  if (!valid) throw new ApiError(401, 'Current password is incorrect');

  const newHash = await bcrypt.hash(newPassword, BCRYPT_ROUNDS);
  await query(
    'UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2',
    [newHash, userId], { write: true }
  );
}

// ── Private helpers ───────────────────────────────────────────────────────────
function issueAccessToken(user) {
  const jti = uuid();
  const accessToken = jwt.sign(
    { sub: user.id, role: user.role, jti },
    env.JWT_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRY }
  );
  return { accessToken, jti };
}

async function issueRefreshToken(userId, ip, userAgent) {
  const raw       = crypto.randomBytes(64).toString('hex');
  const tokenHash = hashToken(raw);
  const expiresAt = new Date(Date.now() + 7 * 86400 * 1000); // 7 days
  await query(
    `INSERT INTO refresh_tokens (user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES ($1,$2,$3,$4,$5)`,
    [userId, tokenHash, expiresAt, ip ?? null, userAgent ?? null],
    { write: true }
  );
  return raw;
}

function hashToken(raw) {
  return crypto.createHash('sha256').update(raw).digest('hex');
}
