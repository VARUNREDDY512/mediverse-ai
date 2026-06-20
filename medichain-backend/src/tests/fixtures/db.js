// ─────────────────────────────────────────────────────────────
// src/tests/fixtures/db.js
// Test DB helpers — create/clean isolated test data
// ─────────────────────────────────────────────────────────────
import { v4 as uuid }    from 'uuid';
import bcrypt            from 'bcrypt';
import { query, primary } from '../../db/pool.js';

const TEST_PASSWORD_HASH = bcrypt.hashSync('Test1234!@', 4); // fast rounds for tests

// ── User factory ──────────────────────────────────────────────
export async function createTestUser({ role = 'patient', id, email } = {}) {
  const uid        = id    ?? uuid();
  const emailHash  = `hash-${uid}`;
  const emailEnc   = email ?? `test-${uid}@example.com`;

  const { rows } = await query(
    `INSERT INTO users
       (id, role, email, email_hash, full_name, password_hash, is_active, email_verified)
     VALUES ($1,$2,$3,$4,$5,$6,TRUE,TRUE)
     RETURNING id, role`,
    [uid, role, emailEnc, emailHash, `encrypted-name-${uid}`, TEST_PASSWORD_HASH],
    { write: true }
  );

  if (role === 'patient') {
    await query('INSERT INTO patient_profiles (user_id) VALUES ($1)', [uid], { write: true });
    await query('INSERT INTO medical_records (patient_id) VALUES ($1)',  [uid], { write: true });
  }

  if (role === 'doctor') {
    await query(
      `INSERT INTO doctor_profiles
         (user_id, specialization, license_number, license_verified)
       VALUES ($1,'General Practice',$2,TRUE)`,
      [uid, `LIC-${uid.slice(0, 8)}`],
      { write: true }
    );
  }

  return rows[0];
}

// ── Grant factory ─────────────────────────────────────────────
export async function createTestGrant({ doctorId, patientId, status = 'approved', expiresAt } = {}) {
  const { rows: recRows } = await query(
    'SELECT id FROM medical_records WHERE patient_id = $1', [patientId]
  );
  const recordId = recRows[0].id;

  const { rows } = await query(
    `INSERT INTO access_grants
       (doctor_id, record_id, requested_by, status, responded_at, expires_at)
     VALUES ($1,$2,$3,$4,NOW(),$5)
     RETURNING id, status`,
    [doctorId, recordId, doctorId, status, expiresAt ?? null],
    { write: true }
  );
  return rows[0];
}

// ── Version factory ───────────────────────────────────────────
export async function createTestVersion({ patientId, doctorId, versionNumber = 1 } = {}) {
  const { rows: recRows } = await query(
    'SELECT id FROM medical_records WHERE patient_id = $1', [patientId]
  );
  const recordId = recRows[0].id;

  const data = {
    diagnosis:   'Test diagnosis',
    symptoms:    ['cough', 'fever'],
    medications: [{ name: 'Paracetamol', dosage: '500mg', frequency: 'TDS' }],
    notes:       'Test notes',
  };

  const { rows } = await query(
    `INSERT INTO record_versions
       (record_id, version_number, doctor_id, data, visit_type, is_draft)
     VALUES ($1,$2,$3,$4,'follow_up',FALSE)
     RETURNING id, version_number`,
    [recordId, versionNumber, doctorId, JSON.stringify(data)],
    { write: true }
  );
  return { ...rows[0], recordId, data };
}

// ── Appointment factory ───────────────────────────────────────
export async function createTestAppointment({ patientId, doctorId, status = 'confirmed' } = {}) {
  const scheduledAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // tomorrow
  const { rows } = await query(
    `INSERT INTO appointments
       (patient_id, doctor_id, scheduled_at, duration_mins, status, reason)
     VALUES ($1,$2,$3,30,$4,'Test appointment')
     RETURNING id, status`,
    [patientId, doctorId, scheduledAt, status],
    { write: true }
  );
  return rows[0];
}

// ── Cleanup — wipe test data in FK-safe order ─────────────────
export async function cleanTestData(userIds = []) {
  if (!userIds.length) return;
  const client = await primary.connect();
  try {
    await client.query('BEGIN');
    await client.query(`DELETE FROM ai_results      WHERE record_id IN (SELECT id FROM medical_records WHERE patient_id = ANY($1))`, [userIds]);
    await client.query(`DELETE FROM prescriptions   WHERE record_id IN (SELECT id FROM medical_records WHERE patient_id = ANY($1))`, [userIds]);
    await client.query(`DELETE FROM record_versions WHERE record_id IN (SELECT id FROM medical_records WHERE patient_id = ANY($1))`, [userIds]);
    await client.query(`DELETE FROM access_grants   WHERE doctor_id = ANY($1) OR record_id IN (SELECT id FROM medical_records WHERE patient_id = ANY($1))`, [userIds, userIds]);
    await client.query(`DELETE FROM appointments    WHERE patient_id = ANY($1) OR doctor_id = ANY($1)`, [userIds, userIds]);
    await client.query(`DELETE FROM notifications   WHERE user_id = ANY($1)`, [userIds]);
    await client.query(`DELETE FROM medical_records WHERE patient_id = ANY($1)`, [userIds]);
    await client.query(`DELETE FROM patient_profiles WHERE user_id  = ANY($1)`, [userIds]);
    await client.query(`DELETE FROM doctor_profiles  WHERE user_id  = ANY($1)`, [userIds]);
    await client.query(`DELETE FROM refresh_tokens   WHERE user_id  = ANY($1)`, [userIds]);
    await client.query(`DELETE FROM users            WHERE id = ANY($1)`, [userIds]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}
