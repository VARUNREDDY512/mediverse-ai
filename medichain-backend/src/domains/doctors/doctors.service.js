import { query, transaction } from '../../db/pool.js';
import { decryptPII }         from '../../utils/crypto.js';
import { ApiError }           from '../../utils/apiResponse.js';

// ── Search / list doctors ─────────────────────────────────────────────────────
export async function searchDoctors({ specialization, name, minRating, page, limit }) {
  const offset = (page - 1) * limit;

  const { rows } = await query(
    `SELECT dp.user_id    AS id,
            u.full_name   AS encrypted_name,
            dp.specialization,
            dp.license_verified,
            dp.avg_rating,
            dp.total_ratings,
            dp.consultation_fee,
            dp.years_experience,
            dp.hospital_affiliation,
            dp.available_from,
            dp.available_to,
            dp.available_days
     FROM   doctor_profiles dp
     JOIN   users u ON u.id = dp.user_id
     WHERE  u.is_active          = TRUE
       AND  ($1::text IS NULL OR dp.specialization ILIKE '%' || $1 || '%')
       AND  ($2::numeric IS NULL OR dp.avg_rating >= $2)
     ORDER  BY dp.avg_rating DESC, dp.total_ratings DESC
     LIMIT  $3 OFFSET $4`,
    [specialization ?? null, minRating ?? null, limit, offset]
  );

  return rows.map((r) => ({
    ...r,
    fullName: decryptPII(r.encrypted_name),
    encrypted_name: undefined,
  }));
}

// ── Get single doctor profile ─────────────────────────────────────────────────
export async function getDoctorProfile(doctorId) {
  const { rows } = await query(
    `SELECT dp.user_id    AS id,
            u.full_name   AS encrypted_name,
            dp.specialization,
            dp.license_number,
            dp.license_verified,
            dp.avg_rating,
            dp.total_ratings,
            dp.consultation_fee,
            dp.years_experience,
            dp.hospital_affiliation,
            dp.bio,
            dp.available_from,
            dp.available_to,
            dp.available_days,
            u.created_at
     FROM   doctor_profiles dp
     JOIN   users u ON u.id = dp.user_id
     WHERE  dp.user_id = $1 AND u.is_active = TRUE`,
    [doctorId]
  );
  if (!rows.length) throw new ApiError(404, 'Doctor not found');
  const r = rows[0];
  return {
    ...r,
    fullName:       decryptPII(r.encrypted_name),
    encrypted_name: undefined,
    licenseNumber:  undefined, // never expose to non-admin
  };
}

// ── Get availability slots ────────────────────────────────────────────────────
export async function getAvailability(doctorId, dateStr) {
  const { rows: dpRows } = await query(
    `SELECT available_from, available_to, available_days
     FROM   doctor_profiles WHERE user_id = $1`,
    [doctorId]
  );
  if (!dpRows.length) throw new ApiError(404, 'Doctor not found');
  const dp = dpRows[0];

  if (!dp.available_from || !dp.available_to) {
    return { slots: [], message: 'Doctor has not set availability' };
  }

  // Get booked slots for the requested date
  const { rows: booked } = await query(
    `SELECT scheduled_at, duration_mins
     FROM   appointments
     WHERE  doctor_id  = $1
       AND  status     IN ('pending','confirmed')
       AND  DATE(scheduled_at AT TIME ZONE 'UTC') = $2::date`,
    [doctorId, dateStr]
  );

  // Build 30-minute slots between available_from and available_to
  const slots   = [];
  const [fh, fm] = dp.available_from.split(':').map(Number);
  const [th, tm] = dp.available_to.split(':').map(Number);
  const startMin = fh * 60 + fm;
  const endMin   = th * 60 + tm;

  for (let m = startMin; m + 30 <= endMin; m += 30) {
    const h   = Math.floor(m / 60).toString().padStart(2, '0');
    const min = (m % 60).toString().padStart(2, '0');
    const slotTime = `${dateStr}T${h}:${min}:00.000Z`;

    const isBooked = booked.some((b) => {
      const bStart = new Date(b.scheduled_at).getTime();
      const bEnd   = bStart + b.duration_mins * 60_000;
      const sStart = new Date(slotTime).getTime();
      return sStart >= bStart - 30 * 60_000 && sStart < bEnd;
    });

    slots.push({ time: slotTime, available: !isBooked });
  }

  return { slots, availableFrom: dp.available_from, availableTo: dp.available_to };
}

// ── Update doctor profile ─────────────────────────────────────────────────────
export async function updateProfile(doctorId, updates) {
  const {
    bio, consultationFee, yearsExperience,
    hospitalAffiliation, availableFrom, availableTo, availableDays,
  } = updates;

  const { rows } = await query(
    `UPDATE doctor_profiles
     SET    bio                  = COALESCE($1,  bio),
            consultation_fee     = COALESCE($2,  consultation_fee),
            years_experience     = COALESCE($3,  years_experience),
            hospital_affiliation = COALESCE($4,  hospital_affiliation),
            available_from       = COALESCE($5,  available_from),
            available_to         = COALESCE($6,  available_to),
            available_days       = COALESCE($7,  available_days),
            updated_at           = NOW()
     WHERE  user_id = $8
     RETURNING user_id, specialization, avg_rating, consultation_fee`,
    [
      bio ?? null, consultationFee ?? null, yearsExperience ?? null,
      hospitalAffiliation ?? null, availableFrom ?? null,
      availableTo ?? null, availableDays ?? null,
      doctorId,
    ],
    { write: true }
  );
  if (!rows.length) throw new ApiError(404, 'Doctor profile not found');
  return rows[0];
}

// ── Submit rating ─────────────────────────────────────────────────────────────
export async function submitRating(patientId, doctorId, { appointmentId, rating, review, isAnonymous }) {
  // Verify appointment belongs to this patient-doctor pair and is completed
  const { rows: apptRows } = await query(
    `SELECT id FROM appointments
     WHERE  id         = $1
       AND  patient_id = $2
       AND  doctor_id  = $3
       AND  status     = 'completed'`,
    [appointmentId, patientId, doctorId]
  );
  if (!apptRows.length) {
    throw new ApiError(400, 'Can only rate after a completed appointment');
  }

  return transaction(async (client) => {
    const { rows } = await client.query(
      `INSERT INTO doctor_ratings
         (doctor_id, patient_id, appointment_id, rating, review, is_anonymous)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (appointment_id) DO UPDATE
         SET rating = EXCLUDED.rating, review = EXCLUDED.review
       RETURNING id, rating, created_at`,
      [doctorId, patientId, appointmentId, rating, review ?? null, isAnonymous]
    );
    return rows[0];
  });
}

// ── Get doctor ratings (paginated) ───────────────────────────────────────────
export async function getDoctorRatings(doctorId, page = 1) {
  const { rows } = await query(
    `SELECT dr.id, dr.rating, dr.review, dr.is_anonymous, dr.created_at
     FROM   doctor_ratings dr
     WHERE  dr.doctor_id  = $1
       AND  dr.is_anonymous = FALSE
     ORDER  BY dr.created_at DESC
     LIMIT  20 OFFSET (($2 - 1) * 20)`,
    [doctorId, page]
  );
  return rows;
}
