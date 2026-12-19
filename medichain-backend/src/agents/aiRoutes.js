// src/agents/aiRoutes.js
// AI agent HTTP endpoints — transcription upload + AI summary
// Location: /app/src/agents/aiRoutes.js
// Depth from src/: 1 level deep
// Therefore all src/ imports need: ../../<folder>/<file>
//
// PATH MAP (WORKDIR=/app, file at /app/src/agents/aiRoutes.js):
//   ../middleware/  → /app/src/middleware/   ✅
//   ../utils/       → /app/src/utils/        ✅
//   ../db/          → /app/src/db/           ✅
//   ../storage/     → /app/src/storage/      ✅
//   ../config/      → /app/src/config/       ✅
//   ./transcription/   → /app/src/agents/transcription/ ✅

import express from 'express';

// ── Middleware — 1 level up from src/agents/ to src/ ────────
import { authenticate }      from '../middleware/authenticate.js';
import { authorize }         from '../middleware/authorize.js';
import { checkRecordAccess } from '../middleware/checkRecordAccess.js';

// ── Utilities ─────────────────────────────────────────────────
import { success, ApiError } from '../utils/apiResponse.js';
import { logger }            from '../utils/logger.js';
import { env }               from '../config/env.js';

// ── Database & storage ────────────────────────────────────────
import { query }             from '../db/pool.js';
import { issuePresignedPutUrl } from '../storage/presignedUrl.js';

// ── Third-party ───────────────────────────────────────────────
import { v4 as uuid } from 'uuid';

import { summaryQueue, transcriptionQueue } from './shared/agentQueue.js';

const ALLOWED_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/mp4',
  'audio/ogg',
]);

const router = express.Router();
router.use(authenticate);

// ── POST /api/ai/transcription/upload-url ─────────────────────
// Returns a presigned S3 PUT URL for audio upload
router.post('/transcription/upload-url', authorize('patient'), async (req, res, next) => {
  try {
    const { mimeType = 'audio/webm', fileSizeBytes } = req.body;

    if (!ALLOWED_AUDIO_TYPES.has(mimeType)) {
      throw new ApiError(400, `Unsupported audio mimeType: ${mimeType}`);
    }

    if (!fileSizeBytes || Number(fileSizeBytes) <= 0 || Number(fileSizeBytes) > 50 * 1024 * 1024) {
      throw new ApiError(400, 'fileSizeBytes required and must be between 1 byte and 50 MB');
    }

    const transcriptionId = uuid();
    const s3Key           = `transcriptions/${req.user.id}/${transcriptionId}`;

    const uploadUrl = await issuePresignedPutUrl(s3Key, mimeType);

    const inserted = await query(
      `INSERT INTO prescriptions
         (id, record_id, file_name, s3_key, s3_bucket, mime_type, file_size_bytes, scan_status, uploaded_by)
       SELECT $1, mr.id, $2, $3, $4, $5, $6, 'pending'::scan_status, $7
       FROM   medical_records mr
       WHERE  mr.patient_id = $7
       LIMIT  1
       RETURNING id`,
      [transcriptionId, `audio-${transcriptionId}`, s3Key, env.S3_BUCKET_PRIMARY, mimeType, Number(fileSizeBytes), req.user.id],
      { write: true }
    );

    if (!inserted.rows.length) {
      throw new ApiError(404, 'No medical record found for patient');
    }

    return success(res, { transcriptionId, uploadUrl, s3Key });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/ai/transcription/:id/transcribe ─────────────────
router.post('/transcription/:id/transcribe', authorize('patient'), async (req, res, next) => {
  try {
    const { id }       = req.params;
    const { language } = req.body;

    if (!transcriptionQueue) {
      throw new ApiError(503, 'Transcription service not available');
    }

    const { rows } = await query(
      `SELECT p.id, p.s3_key, p.mime_type
       FROM   prescriptions p
       JOIN   medical_records mr ON mr.id = p.record_id
       WHERE  p.id = $1 AND mr.patient_id = $2
       LIMIT  1`,
      [id, req.user.id]
    );

    if (!rows.length) {
      throw new ApiError(404, 'Transcription upload not found');
    }

    await query(
      `UPDATE prescriptions SET scan_status = 'processing'::scan_status WHERE id = $1`,
      [id],
      { write: true }
    );

    await transcriptionQueue.add(
      'transcription',
      {
        prescriptionId: id,
        s3Key:          rows[0].s3_key,
        mimeType:       rows[0].mime_type,
        patientId:      req.user.id,
        languageHint:   language ?? 'auto',
      },
      { jobId: `transcription-${id}`, attempts: 3 }
    );

    return success(res, { queued: true, transcriptionId: id });
  } catch (err) {
    next(err);
  }
});

// ── GET /api/ai/transcription/:id/result ─────────────────────
router.get('/transcription/:id/result', authorize('patient'), async (req, res, next) => {
  try {
    const { id } = req.params;

    const { rows } = await query(
      `SELECT p.scan_status,
              ar.output           AS result,
              ar.confidence_score AS confidence,
              ar.model_name       AS model_used,
              ar.created_at
       FROM   prescriptions p
       JOIN   medical_records mr ON mr.id = p.record_id
       LEFT JOIN ai_results ar
              ON ar.prescription_id = p.id
             AND ar.result_type     = 'transcript'
       WHERE  p.id            = $1
         AND  mr.patient_id   = $2
       ORDER  BY ar.created_at DESC NULLS LAST
       LIMIT  1`,
      [id, req.user.id]
    );

    if (!rows.length) {
      throw new ApiError(404, 'Transcription not found');
    }

    return success(res, rows[0]);
  } catch (err) {
    next(err);
  }
});

// ── GET /api/ai/summary/:patientId ───────────────────────────
router.get('/summary/:patientId', checkRecordAccess, async (req, res, next) => {
  try {
    const { patientId } = req.params;

    const { rows } = await query(
      `SELECT ar.output           AS result,
              ar.confidence_score AS confidence,
              ar.model_name       AS model_used,
              ar.created_at
       FROM   ai_results ar
       JOIN   medical_records mr ON mr.id = ar.record_id
       WHERE  ar.result_type   = 'summary'
         AND  mr.patient_id    = $1
       ORDER  BY ar.created_at DESC
       LIMIT  1`,
      [patientId]
    );

    if (!rows.length) {
      throw new ApiError(404, 'No summary found — click Regenerate Summary to create one');
    }

    return success(res, rows[0]);
  } catch (err) {
    next(err);
  }
});

// ── POST /api/ai/summary/:patientId/regenerate ───────────────
router.post('/summary/:patientId/regenerate', authorize('patient'), async (req, res, next) => {
  try {
    const { patientId } = req.params;

    if (req.user.id !== patientId) {
      throw new ApiError(403, 'Can only regenerate your own summary');
    }

    if (!summaryQueue) {
      throw new ApiError(503, 'Summary service not available');
    }

    const { rows } = await query(
      `SELECT id, version_count FROM medical_records WHERE patient_id = $1 LIMIT 1`,
      [patientId]
    );

    if (!rows.length) {
      throw new ApiError(404, 'No medical record found for patient');
    }

    await summaryQueue.add(
      'summary',
      {
        recordId:      rows[0].id,
        patientId,
        versionNumber: rows[0].version_count ?? 1,
      },
      { jobId: `summary-${patientId}-${Date.now()}`, attempts: 3 }
    );

    return success(res, { queued: true });
  } catch (err) {
    next(err);
  }
});

export default router;