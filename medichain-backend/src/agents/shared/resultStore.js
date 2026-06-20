/**
 * Centralised result persistence for all AI agents.
 *
 * Every agent calls saveResult() — handles upsert, status update,
 * notification dispatch, and usage tracking in one place.
 */

import { query }   from '../../db/pool.js';
import { logger }  from '../../utils/logger.js';

/**
 * Persist an AI result to the database.
 *
 * @param {Object} opts
 * @param {string}  opts.jobId           - Unique Bull job ID (for idempotency)
 * @param {string}  opts.resultType      - 'ocr' | 'summary' | 'transcript'
 * @param {string}  [opts.prescriptionId]
 * @param {string}  [opts.recordId]
 * @param {Object}  opts.output          - Structured result object
 * @param {number}  opts.confidence      - 0.0–1.0
 * @param {string}  opts.modelName       - e.g. 'gemini-flash', 'claude-sonnet'
 * @param {number}  [opts.promptTokens]
 * @param {number}  [opts.completionTokens]
 * @param {number}  [opts.latencyMs]
 * @param {number}  opts.attemptNumber
 */
export async function saveResult({
  jobId,
  resultType,
  prescriptionId = null,
  recordId       = null,
  output,
  confidence,
  modelName,
  promptTokens     = null,
  completionTokens = null,
  latencyMs        = null,
  attemptNumber    = 1,
}) {
  await query(
    `INSERT INTO ai_results
       (prescription_id, record_id, result_type, output, confidence_score,
        model_name, model_version, prompt_tokens, completion_tokens,
        latency_ms, job_id, attempt_number)
     VALUES ($1,$2,$3,$4,$5,$6,'1.0',$7,$8,$9,$10,$11)
     ON CONFLICT (job_id) DO UPDATE SET
       output           = EXCLUDED.output,
       confidence_score = EXCLUDED.confidence_score,
       model_name       = EXCLUDED.model_name,
       attempt_number   = EXCLUDED.attempt_number`,
    [
      prescriptionId, recordId, resultType,
      JSON.stringify(output), confidence, modelName,
      promptTokens, completionTokens, latencyMs,
      jobId, attemptNumber,
    ],
    { write: true }
  );
}

/**
 * Update prescription scan_status.
 */
export async function updatePrescriptionStatus(prescriptionId, status) {
  await query(
    `UPDATE prescriptions
     SET    scan_status = $1::scan_status, scan_completed_at = NOW()
     WHERE  id = $2`,
    [status, prescriptionId],
    { write: true }
  );
}

/**
 * Notify patient that an AI job completed.
 */
export async function notifyJobComplete(patientId, { type, title, body, payload }) {
  try {
    const { notifyUser } = await import('../../domains/notifications/notifications.service.js');
    await notifyUser(patientId, { type, title, body, payload });
  } catch (err) {
    logger.warn({ err, patientId }, 'Job completion notification failed — non-fatal');
  }
}

/**
 * Track AI usage cost per patient (for budget monitoring).
 */
export async function trackUsage(patientId, { agentType, modelName, tokens, cost }) {
  try {
    await query(
      `INSERT INTO ai_usage_log (patient_id, agent_type, model_name, tokens, cost_usd, logged_at)
       VALUES ($1,$2,$3,$4,$5,NOW())
       ON CONFLICT DO NOTHING`,
      [patientId, agentType, modelName, tokens ?? 0, cost ?? 0],
      { write: true }
    );
  } catch {
    // Table may not exist in all environments — non-fatal
  }
}
