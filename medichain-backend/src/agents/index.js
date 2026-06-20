/**
 * MediChain AI Worker Process — clean entry point.
 * Run separately: npm run workers
 */
import 'dotenv/config';
import { logger }     from '../utils/logger.js';
import { redisQueue } from '../db/redis.js';

logger.info('MediChain AI worker process starting...');

import './ocr/ocrWorker.js';
import './handwriting/handwritingWorker.js';
import './transcription/transcriptionWorker.js';
import './summary/summaryWorker.js';

logger.info('All AI workers registered — listening for jobs');

async function shutdown(signal) {
  logger.info({ signal }, 'Shutdown received — draining queues...');
  try {
    const { ocrQueue, summaryQueue } = await import('./shared/agentQueue.js');
    const { handwritingQueue }       = await import('./handwriting/handwritingWorker.js');
    const { transcriptionQueue }     = await import('./transcription/transcriptionWorker.js');
    await Promise.allSettled([ocrQueue.close(), handwritingQueue.close(), transcriptionQueue.close(), summaryQueue.close(), redisQueue.quit()]);
    logger.info('All queues closed — exiting');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Shutdown error');
    process.exit(1);
  }
  setTimeout(() => process.exit(1), 15_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('unhandledRejection', (r) => logger.error({ r }, 'Unhandled rejection'));
process.on('uncaughtException',  (e) => { logger.error({ e }, 'Uncaught exception'); process.exit(1); });
