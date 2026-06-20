import { v4 as uuid }  from 'uuid';
import { query }       from '../../db/pool.js';
import { ApiError }    from '../../utils/apiResponse.js';
import { env }         from '../../config/env.js';
import { logger }      from '../../utils/logger.js';
import { PRESIGNED_URL_EXPIRY_SEC } from '../../config/constants.js';
import { issuePresignedPutUrl }     from '../../storage/presignedUrl.js';
import { agentQueue }               from '../../agents/shared/agentQueue.js';

// Thin wrapper — delegates to the shared MinIO-aware helper
async function getPresignedPutUrl(s3Key, mimeType) {
  try {
    return await issuePresignedPutUrl(s3Key, mimeType);
  } catch (err) {
    logger.warn({ err }, 'S3 presigned URL generation failed — returning placeholder in dev');
    return `https://s3-placeholder.dev/${env.S3_BUCKET_PRIMARY}/${s3Key}?dev=true`;
  }
}

// ── Step 1: Issue presigned upload URL ────────────────────────────────────────
export async function getUploadUrl(uploaderId, { patientId, fileName, mimeType, fileSizeBytes }) {
  const { rows: recRows } = await query(
    'SELECT id FROM medical_records WHERE patient_id = $1', [patientId]
  );
  if (!recRows.length) throw new ApiError(404, 'Patient record not found');
  const recordId = recRows[0].id;

  const prescriptionId = uuid();
  const safeFileName   = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const s3Key          = `prescriptions/${patientId}/${prescriptionId}/${safeFileName}`;

  // Insert placeholder row — status pending until client confirms upload
  await query(
    `INSERT INTO prescriptions
       (id, record_id, uploaded_by, s3_key, s3_bucket,
        file_name, file_size_bytes, mime_type)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [prescriptionId, recordId, uploaderId, s3Key,
     env.S3_BUCKET_PRIMARY, safeFileName, fileSizeBytes, mimeType],
    { write: true }
  );

  const uploadUrl = await getPresignedPutUrl(s3Key, mimeType);

  return {
    prescriptionId,
    uploadUrl,
    s3Key,
    expiresIn: PRESIGNED_URL_EXPIRY_SEC,
  };
}

// ── Step 2: Client signals upload complete ────────────────────────────────────
export async function confirmUpload(uploaderId, prescriptionId) {
  const { rows } = await query(
    `SELECT p.id, p.scan_status, p.s3_key, p.mime_type, mr.patient_id
     FROM   prescriptions p
     JOIN   medical_records mr ON mr.id = p.record_id
     WHERE  p.id = $1 AND p.uploaded_by = $2`,
    [prescriptionId, uploaderId]
  );
  if (!rows.length) throw new ApiError(404, 'Prescription not found');
  const presc = rows[0];

  if (presc.scan_status !== 'pending') {
    throw new ApiError(400, `Upload already ${presc.scan_status}`);
  }

  const jobId = `ocr-${prescriptionId}`;

  await query(
    `UPDATE prescriptions
     SET    scan_status = 'processing', scan_started_at = NOW(), scan_job_id = $1
     WHERE  id = $2`,
    [jobId, prescriptionId],
    { write: true }
  );

  await agentQueue.addOcrJob({
    prescriptionId,
    s3Key: presc.s3_key,
    mimeType: presc.mime_type,
    patientId: presc.patient_id,
  });
  logger.info({ prescriptionId, jobId }, 'OCR job queued');

  return { prescriptionId, status: 'processing', jobId };
}

function shapePrescriptionRow(row) {
  let scan = row.scan_output;
  if (typeof scan === 'string') {
    try {
      scan = JSON.parse(scan);
    } catch {
      scan = null;
    }
  }
  const medications = Array.isArray(scan?.medications) ? scan.medications : [];
  const ai_medication_count =
    typeof scan?.medicationCount === 'number'
      ? scan.medicationCount
      : medications.length;

  return {
    ...row,
    scan_output: scan,
    medications,
    ai_medication_count,
  };
}

// ── Get prescription + scan result ───────────────────────────────────────────
export async function getPrescription(patientId, prescriptionId) {
  const { rows } = await query(
    `SELECT p.id, p.file_name, p.mime_type, p.file_size_bytes,
            p.scan_status, p.scan_started_at, p.scan_completed_at,
            p.created_at,
            ar.output          AS scan_output,
            ar.confidence_score,
            ar.model_name
     FROM   prescriptions p
     JOIN   medical_records mr ON mr.id = p.record_id
     LEFT   JOIN LATERAL (
       SELECT ar2.output, ar2.confidence_score, ar2.model_name
       FROM   ai_results ar2
       WHERE  ar2.prescription_id = p.id
       AND    ar2.result_type = 'ocr'
       ORDER  BY ar2.created_at DESC
       LIMIT  1
     ) ar ON true
     WHERE  p.id = $1 AND mr.patient_id = $2`,
    [prescriptionId, patientId]
  );
  if (!rows.length) throw new ApiError(404, 'Prescription not found');
  return shapePrescriptionRow(rows[0]);
}

// ── List prescriptions for a patient ─────────────────────────────────────────
export async function listPrescriptions(patientId) {
  const { rows } = await query(
    `SELECT p.id, p.file_name, p.mime_type, p.scan_status, p.created_at
     FROM   prescriptions p
     JOIN   medical_records mr ON mr.id = p.record_id
     WHERE  mr.patient_id = $1
     ORDER  BY p.created_at DESC
     LIMIT  50`,
    [patientId]
  );
  return rows;
}
