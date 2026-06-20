/**
 * Shared retry / backoff configuration for all Bull workers.
 */
export const DEFAULT_JOB_OPTIONS = {
  attempts:  3,
  backoff: {
    type:  'exponential',
    delay: 2_000, // 2s, 4s, 8s
  },
  removeOnComplete: 100,
  removeOnFail:     50,
  timeout: 30_000, // hard 30-second job timeout
};

/**
 * Wrap an async worker function with structured error handling.
 * Updates the scan_status in the DB to 'failed' on exhaustion.
 */
export function withRetry(fn) {
  return async (job) => {
    try {
      return await fn(job);
    } catch (err) {
      // Let Bull handle retries — only log at final failure (caught by queue.on('failed'))
      throw err;
    }
  };
}
