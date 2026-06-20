import { createHash }       from 'crypto';
import { query, transaction } from '../../db/pool.js';
import { ApiError }           from '../../utils/apiResponse.js';
import { logger }             from '../../utils/logger.js';

// ── Get record header ─────────────────────────────────────────────────────────
export async function getRecord(patientId) {
  const { rows } = await query(
    `SELECT mr.id, mr.patient_id, mr.blood_type, mr.allergies,
            mr.chronic_conditions, mr.version_count, mr.created_at
     FROM   medical_records mr
     WHERE  mr.patient_id = $1`,
    [patientId]
  );
  if (!rows.length) throw new ApiError(404, 'Medical record not found');
  return rows[0];
}

// ── Update static record metadata (patient only) ──────────────────────────────
export async function updateRecord(patientId, { bloodType, allergies, chronicConditions }) {
  const { rows } = await query(
    `UPDATE medical_records
     SET    blood_type         = COALESCE($1, blood_type),
            allergies          = COALESCE($2, allergies),
            chronic_conditions = COALESCE($3, chronic_conditions)
     WHERE  patient_id = $4
     RETURNING id, blood_type, allergies, chronic_conditions`,
    [bloodType ?? null, allergies ?? null, chronicConditions ?? null, patientId],
    { write: true }
  );
  if (!rows.length) throw new ApiError(404, 'Medical record not found');
  return rows[0];
}

// ── Cursor-based version list ─────────────────────────────────────────────────
export async function listVersions(patientId, { cursor, limit = 20 }) {
  const cap = Math.min(Number(limit) || 20, 50);

  const { rows } = await query(
    `SELECT rv.id,
            rv.version_number,
            rv.doctor_id,
            rv.visit_type,
            rv.chief_complaint,
            rv.is_draft,
            rv.data,
            rv.data_hash,
            rv.created_at,
            u.full_name AS doctor_encrypted_name
     FROM   record_versions rv
     JOIN   medical_records mr ON mr.id = rv.record_id
     JOIN   users           u  ON u.id  = rv.doctor_id
     WHERE  mr.patient_id    = $1
       AND  rv.is_draft       = FALSE
       AND  ($2::int IS NULL OR rv.version_number < $2)
     ORDER  BY rv.version_number DESC
     LIMIT  $3`,
    [patientId, cursor ? parseInt(cursor) : null, cap + 1]
  );

  const hasMore    = rows.length > cap;
  const items      = hasMore ? rows.slice(0, cap) : rows;
  const nextCursor = hasMore ? items[items.length - 1].version_number : null;

  return { items, nextCursor, hasMore };
}

// ── Single version by ID ──────────────────────────────────────────────────────
export async function getVersion(patientId, versionId) {
  const { rows } = await query(
    `SELECT rv.id,
            rv.version_number,
            rv.doctor_id,
            rv.visit_type,
            rv.chief_complaint,
            rv.data,
            rv.data_hash,
            rv.created_at,
            u.full_name AS doctor_encrypted_name
     FROM   record_versions rv
     JOIN   medical_records mr ON mr.id = rv.record_id
     JOIN   users           u  ON u.id  = rv.doctor_id
     WHERE  mr.patient_id = $1
       AND  rv.id         = $2
       AND  rv.is_draft   = FALSE`,
    [patientId, versionId]
  );
  if (!rows.length) throw new ApiError(404, 'Version not found');

  const version = rows[0];

  // Integrity verification — compare stored hash to recomputed hash
  if (version.data_hash) {
    const computed = createHash('sha256')
      .update(JSON.stringify(version.data))
      .digest('hex');
    if (computed !== version.data_hash) {
      logger.error({ versionId, patientId }, 'Record integrity check FAILED');
      throw new ApiError(500, 'Record integrity check failed — data may be corrupted');
    }
  }

  return version;
}

/**
 * After a successful prescription OCR, append a non-draft record_version so the
 * Medical Records timeline reflects extracted medications. Idempotent: skips if
 * prescriptions.version_id is already set (retries / duplicate jobs).
 *
 * Uses patientId as record_versions.doctor_id (FK to users) because only doctors
 * may POST /versions over HTTP; this path runs server-side for self-uploads.
 */
export async function mergeOcrPrescriptionIntoRecord(patientId, prescriptionId, ocrResult) {
  const meds = ocrResult?.medications ?? [];
  if (!meds.length || ocrResult.requiresManualReview) return null;

  try {
    return await transaction(async (client) => {
      const { rows: pRows } = await client.query(
        `SELECT p.version_id, p.record_id
         FROM   prescriptions p
         JOIN   medical_records mr ON mr.id = p.record_id
         WHERE  p.id = $1 AND mr.patient_id = $2`,
        [prescriptionId, patientId]
      );
      if (!pRows.length || pRows[0].version_id) return null;

      const recordId = pRows[0].record_id;

      const { rows: vRows } = await client.query(
        `SELECT COALESCE(MAX(version_number), 0)::int AS v
         FROM   record_versions
         WHERE  record_id = $1 AND is_draft = FALSE`,
        [recordId]
      );
      const expectedVersion = vRows[0].v;

      const data = {
        diagnosis:
          'Medications extracted from a patient-uploaded prescription (AI). Please verify with a clinician before clinical use.',
        symptoms: [],
        medications: meds.map((m) => {
          const noteParts = [m.instructions, m.quantity != null ? `Qty: ${m.quantity}` : null, m.brandName ? `Brand: ${m.brandName}` : null].filter(Boolean);
          const row = {
            name:      String(m.name ?? 'Unknown').slice(0, 200),
            dosage:    String(m.dosage ?? '').slice(0, 100),
            frequency: String(m.frequency ?? 'OD').slice(0, 100),
          };
          if (m.duration) row.duration = String(m.duration).slice(0, 100);
          const notes = noteParts.join(' · ');
          if (notes) row.notes = notes.slice(0, 500);
          return row;
        }),
        notes: `Prescription scan ${prescriptionId} · model ${ocrResult.source ?? 'ocr'} · confidence ${Number(ocrResult.confidence ?? 0).toFixed(2)}`,
      };

      const dataHash = createHash('sha256')
        .update(JSON.stringify(data))
        .digest('hex');

      const { rows: newRows } = await client.query(
        `SELECT * FROM create_record_version($1::uuid,$2::uuid,$3::int,$4::jsonb,$5,$6,$7::boolean)`,
        [
          recordId,
          patientId,
          expectedVersion,
          data,
          'follow_up',
          'Prescription upload (AI)',
          false,
        ]
      );
      const newVersion = newRows[0];

      await client.query(
        `UPDATE record_versions SET data_hash = $1 WHERE id = $2`,
        [dataHash, newVersion.id]
      );

      await client.query(
        `UPDATE prescriptions SET version_id = $1 WHERE id = $2`,
        [newVersion.id, prescriptionId]
      );

      logger.info(
        { prescriptionId, versionId: newVersion.id, versionNumber: newVersion.version_number },
        'Prescription OCR merged into medical record timeline'
      );

      return newVersion;
    }, patientId);
  } catch (err) {
    if (err.message?.includes('VERSION_CONFLICT')) {
      logger.warn({ err: err.message, prescriptionId }, 'Timeline merge skipped — version conflict');
      return null;
    }
    throw err;
  }
}

// ── Create new version (optimistic lock via stored function) ──────────────────
export async function createVersion(patientId, doctorId, body) {
  const { expectedVersion, data, visitType, chiefComplaint, isDraft } = body;

  // Resolve record ID
  const { rows: recRows } = await query(
    'SELECT id FROM medical_records WHERE patient_id = $1',
    [patientId]
  );
  if (!recRows.length) throw new ApiError(404, 'Medical record not found');
  const recordId = recRows[0].id;

  // Compute integrity hash before writing
  const dataHash = createHash('sha256')
    .update(JSON.stringify(data))
    .digest('hex');

  let newVersion;
  try {
    const { rows } = await query(
      `SELECT * FROM create_record_version($1, $2, $3, $4, $5, $6, $7)`,
      [recordId, doctorId, expectedVersion, data, visitType, chiefComplaint ?? null, isDraft],
      { write: true, userId: doctorId }
    );
    newVersion = rows[0];
  } catch (err) {
    if (err.message?.includes('VERSION_CONFLICT')) {
      throw new ApiError(409, 'Version conflict — please refresh and retry');
    }
    throw err;
  }

  // Persist data hash
  await query(
    'UPDATE record_versions SET data_hash = $1 WHERE id = $2',
    [dataHash, newVersion.id],
    { write: true }
  );

  return { ...newVersion, dataHash };
}

// ── Get latest AI summary ─────────────────────────────────────────────────────
export async function getSummary(patientId) {
  const { rows } = await query(
    `SELECT ar.id,
            ar.output,
            ar.confidence_score,
            ar.model_name,
            ar.model_version,
            ar.created_at
     FROM   ai_results ar
     JOIN   medical_records mr ON mr.id = ar.record_id
     WHERE  mr.patient_id  = $1
       AND  ar.result_type = 'summary'
     ORDER  BY ar.created_at DESC
     LIMIT  1`,
    [patientId]
  );
  if (!rows.length) throw new ApiError(404, 'No AI summary available yet');
  return rows[0];
}
