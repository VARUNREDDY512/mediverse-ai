/**
 * Centralised fallback and DLQ handler for all AI agents.
 *
 * Attached to every Bull queue's 'failed' event.
 * On job exhaustion:
 *   1. Updates DB status to 'failed'
 *   2. Stores a minimal fallback result so the UI doesn't spin forever
 *   3. Notifies patient with a helpful message
 *   4. Logs for alerting (PagerDuty / Slack webhook in prod)
 */

import { query }   from '../../db/pool.js';
import { logger }  from '../../utils/logger.js';
import { env }     from '../../config/env.js';

const FALLBACK_OUTPUTS = {
  ocr: {
    medications: [],
    rawText:     '[OCR failed — please re-upload a clearer photo of your prescription]',
    confidence:  0,
    requiresManualReview: true,
  },
  handwriting: {
    rawTranscript:   '[Handwriting could not be read — doctor please type notes manually]',
    structuredNotes: {},
    confidence:      0,
    requiresManualEntry: true,
  },
  transcript: {
    fullTranscript: '[Audio transcription failed — please type the conversation manually]',
    confidence:     0,
    requiresManualEntry: true,
  },
  summary: {
    summary:            '[Summary generation failed — please request a new summary]',
    keyDiagnoses:       [],
    currentMedications: [],
    flags:              [],
    confidence:         0,
  },
};

/**
 * Handle a permanently failed job (all retries exhausted).
 *
 * @param {Bull.Job} job
 * @param {Error}    err
 * @param {string}   agentType - 'ocr' | 'handwriting' | 'transcript' | 'summary'
 */
export async function handleJobFailure(job, err, agentType) {
  const { prescriptionId, recordId, patientId } = job.data;

  logger.error(
    { agentType, jobId: job.id, prescriptionId, recordId, err: err.message, attempts: job.attemptsMade },
    `${agentType} job exhausted all retries`
  );

  // 1. Update prescription scan status
  if (prescriptionId) {
    await query(
      `UPDATE prescriptions SET scan_status = 'failed' WHERE id = $1`,
      [prescriptionId],
      { write: true }
    ).catch((e) => logger.warn({ e }, 'Failed to update prescription status'));
  }

  // 2. Store fallback result (so UI knows it failed, not still processing)
  const fallback     = FALLBACK_OUTPUTS[agentType] ?? FALLBACK_OUTPUTS.ocr;
  const resultType   = agentType === 'handwriting' ? 'transcript' : agentType;
  const jobId        = `${agentType}:${prescriptionId ?? recordId}:failed`;

  await query(
    `INSERT INTO ai_results
       (prescription_id, record_id, result_type, output, confidence_score,
        model_name, model_version, job_id, attempt_number, error_message)
     VALUES ($1,$2,$3,$4,0,'fallback','1.0',$5,$6,$7)
     ON CONFLICT (job_id) DO NOTHING`,
    [
      prescriptionId ?? null,
      recordId       ?? null,
      resultType,
      JSON.stringify(fallback),
      jobId,
      job.attemptsMade,
      err.message,
    ],
    { write: true }
  ).catch(() => {});

  // 3. Notify patient
  if (patientId) {
    try {
      const { notifyUser } = await import('../../domains/notifications/notifications.service.js');
      const messages = {
        ocr:          { title: 'Prescription scan failed',       body: 'Please re-upload a clearer photo.' },
        handwriting:  { title: 'Handwriting could not be read',  body: 'Please type the notes manually.' },
        transcript:   { title: 'Transcription failed',           body: 'Please enter the conversation manually.' },
        summary:      { title: 'Summary generation failed',      body: 'Please try regenerating your summary.' },
      };
      const msg = messages[agentType] ?? { title: 'AI processing failed', body: 'Please try again later.' };
      await notifyUser(patientId, {
        type:    'system',
        title:   msg.title,
        body:    msg.body,
        payload: { agentType, jobId: job.id, prescriptionId, recordId },
      });
    } catch {}
  }

  // 4. Send alert webhook (production)
  await sendAlert(agentType, job, err);
}

async function sendAlert(agentType, job, err) {
  const webhookUrl = env.ALERT_WEBHOOK_URL;
  if (!webhookUrl || env.NODE_ENV !== 'production') return;

  try {
    await fetch(webhookUrl, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      body:    JSON.stringify({
        text:   `*MediChain AI Alert*: ${agentType} job ${job.id} exhausted retries`,
        details: {
          agent:    agentType,
          jobId:    job.id,
          attempts: job.attemptsMade,
          error:    err.message,
          data:     { prescriptionId: job.data.prescriptionId, recordId: job.data.recordId },
        },
      }),
    });
  } catch {}
}

/**
 * Register fallback handler on a Bull queue.
 * Call once per queue after creation.
 */
export function attachFallbackHandler(queue, agentType) {
  queue.on('failed', (job, err) => {
    if (job.attemptsMade >= (job.opts.attempts ?? 3)) {
      handleJobFailure(job, err, agentType).catch((e) =>
        logger.error({ e }, `Fallback handler itself failed for ${agentType}`)
      );
    }
  });
}
