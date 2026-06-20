import cron   from 'node-cron';
import { query }   from '../db/pool.js';
import { logger }  from '../utils/logger.js';

/**
 * Grant expiry sweep — runs every 5 minutes.
 * Flips approved grants whose expires_at has passed to 'expired'.
 */
export function startGrantExpiryJob() {
  cron.schedule('*/5 * * * *', async () => {
    try {
      const { rowCount } = await query(
        `UPDATE access_grants
         SET    status = 'expired'
         WHERE  status     = 'approved'
           AND  expires_at IS NOT NULL
           AND  expires_at <= NOW()`,
        [],
        { write: true }
      );
      if (rowCount > 0) {
        logger.info({ expired: rowCount }, 'Grant expiry sweep complete');
      }
    } catch (err) {
      logger.error({ err }, 'Grant expiry sweep failed');
    }
  });
  logger.info('Grant expiry job scheduled (*/5 * * * *)');
}

/**
 * Notification cleanup — runs daily at 3 AM.
 * Deletes read notifications older than 90 days.
 */
export function startNotifCleanupJob() {
  cron.schedule('0 3 * * *', async () => {
    try {
      const { rowCount } = await query(
        `DELETE FROM notifications
         WHERE  is_read    = TRUE
           AND  created_at < NOW() - INTERVAL '90 days'`,
        [],
        { write: true }
      );
      logger.info({ deleted: rowCount }, 'Notification cleanup complete');
    } catch (err) {
      logger.error({ err }, 'Notification cleanup failed');
    }
  });
  logger.info('Notification cleanup job scheduled (daily 03:00)');
}

/**
 * Stale processing sweep — runs every 30 minutes.
 * Resets prescriptions stuck in 'processing' for > 10 minutes back to 'pending'.
 */
export function startStaleProcessingSweep() {
  cron.schedule('*/30 * * * *', async () => {
    try {
      const { rowCount } = await query(
        `UPDATE prescriptions
         SET    scan_status = 'pending', scan_started_at = NULL, scan_job_id = NULL
         WHERE  scan_status    = 'processing'
           AND  scan_started_at < NOW() - INTERVAL '10 minutes'`,
        [],
        { write: true }
      );
      if (rowCount > 0) {
        logger.warn({ reset: rowCount }, 'Stale processing prescriptions reset to pending');
      }
    } catch (err) {
      logger.error({ err }, 'Stale processing sweep failed');
    }
  });
  logger.info('Stale processing sweep scheduled (*/30 * * * *)');
}

/**
 * Start all scheduled jobs.
 */
export function startAllJobs() {
  startGrantExpiryJob();
  startNotifCleanupJob();
  startStaleProcessingSweep();
  logger.info('All scheduled jobs started');
}
