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

// ── Agents (same directory level — use ./ not ../../) ─────────
// Dynamic import used so the worker process can be optional
let transcriptionQueue;
try {
  const mod = await import('./transcription/transcriptionAgent.js');
  transcriptionQueue = mod.transcriptionQueue;
} catch (err) {
  logger.warn('Transcription agent not available — skipping');
}

let summaryQueue;
try {
  const mod = await import('./summary/summaryAgent.js');
  summaryQueue = mod.summaryQueue;
} catch (err) {
  logger.warn('Summary agent not available — skipping');
}

const router = express.Router();
router.use(authenticate);

// ── POST /api/ai/transcription/upload-url ─────────────────────
// Returns a presigned S3 PUT URL for audio upload
router.post('/transcription/upload-url', authorize('patient'), async (req, res, next) => {
  try {
    const { mimeType = 'audio/webm', fileSizeBytes } = req.body;

    if (!fileSizeBytes || fileSizeBytes > 50 * 1024 * 1024) {
      throw new ApiError(400, 'fileSizeBytes required and must be ≤ 50 MB');
    }

    const transcriptionId = uuid();
    const s3Key           = `transcriptions/${req.user.id}/${transcriptionId}`;

    const uploadUrl = await issuePresignedPutUrl(s3Key, mimeType, 3600);

    // Register in DB
    await query(
      `INSERT INTO prescriptions
         (id, medical_record_id, file_name, s3_key, mime_type, scan_status, created_by)
       SELECT $1, mr.id, $2, $3, $4, 'pending'::scan_status, $5
       FROM   medical_records mr
       WHERE  mr.patient_id = $5`,
      [transcriptionId, `audio-${transcriptionId}`, s3Key, mimeType, req.user.id],
      { write: true }
    );

    return success(res, { transcriptionId, uploadUrl });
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

    await transcriptionQueue.add(
      { prescriptionId: id, patientId: req.user.id, language: language ?? 'auto' },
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
      `SELECT ar.result, ar.confidence, ar.model_used, ar.created_at, p.scan_status
       FROM   ai_results ar
       JOIN   prescriptions p ON p.id = ar.prescription_id
       WHERE  ar.prescription_id = $1
         AND  p.scan_status      = 'complete'::scan_status`,
      [id]
    );

    if (!rows.length) {
      throw new ApiError(404, 'Result not ready or not found');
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
      `SELECT result, created_at, model_used
       FROM   ai_results
       WHERE  job_type    = 'summary'
         AND  patient_id  = $1
       ORDER  BY created_at DESC
       LIMIT  1`,
      [patientId]
    );

    if (!rows.length) {
      throw new ApiError(404, 'No summary found — may still be processing');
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

    await summaryQueue.add(
      { patientId },
      { jobId: `summary-${patientId}-${Date.now()}`, attempts: 3 }
    );

    return success(res, { queued: true });
  } catch (err) {
    next(err);
  }
});

export default router;