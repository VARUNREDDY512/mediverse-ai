import Bull          from 'bull';
import { redisQueue } from '../../db/redis.js';
import { logger }     from '../../utils/logger.js';

// ── Queue definitions ─────────────────────────────────────────────────────────
const defaultOpts = {
  attempts:  3,
  backoff: { type: 'exponential', delay: 2000 },
  removeOnComplete: 100,
  removeOnFail:     50,
};

/**
 * Bull uses distinct Redis connections for client/subscriber/blocking roles.
 * Reusing one connection can put it into subscriber mode and break writes.
 */
function createBullClient() {
  return redisQueue.duplicate();
}

export const ocrQueue           = new Bull('ocr',           { createClient: createBullClient });
export const summaryQueue       = new Bull('summary',       { createClient: createBullClient });
export const transcriptQueue    = new Bull('transcript',    { createClient: createBullClient });
export const transcriptionQueue = new Bull('transcription', { createClient: createBullClient });
export const handwritingQueue   = new Bull('handwriting',   { createClient: createBullClient });
export const notifQueue         = new Bull('notif',         { createClient: createBullClient });

// ── Dispatch helpers ──────────────────────────────────────────────────────────

/**
 * Enqueue an OCR job.
 * Idempotency key = s3Key hash prevents duplicate jobs on retry.
 */
export const agentQueue = {
  async addOcrJob({ prescriptionId, s3Key, mimeType, patientId }) {
    const jobId = `ocr:${prescriptionId}`;
    const job   = await ocrQueue.add(
      'ocr',
      { prescriptionId, s3Key, mimeType, patientId },
      { ...defaultOpts, jobId }
    );
    logger.info({ jobId: job.id, prescriptionId }, 'OCR job enqueued');
    return job.id;
  },

  async addSummaryJob({ recordId, patientId, triggeredBy, versionNumber }) {
    const jobId = `summary:${recordId}:v${versionNumber}`;
    const job   = await summaryQueue.add(
      'summary',
      { recordId, patientId, triggeredBy, versionNumber },
      { ...defaultOpts, jobId }
    );
    logger.info({ jobId: job.id, recordId }, 'Summary job enqueued');
    return job.id;
  },

  async addTranscriptJob({ prescriptionId, s3Key, patientId }) {
    const jobId = `transcript:${prescriptionId}`;
    const job   = await transcriptQueue.add(
      'transcript',
      { prescriptionId, s3Key, patientId },
      { ...defaultOpts, jobId }
    );
    logger.info({ jobId: job.id, prescriptionId }, 'Transcript job enqueued');
    return job.id;
  },
};

// ── DLQ handler — attaches to failed events on all queues ────────────────────
[ocrQueue, summaryQueue, transcriptQueue].forEach((q) => {
  q.on('failed', (job, err) => {
    logger.error(
      { queue: q.name, jobId: job.id, data: job.data, err },
      `Job failed after ${job.attemptsMade} attempts`
    );
    // In production: push to DLQ, alert PagerDuty, update DB status
  });
});
