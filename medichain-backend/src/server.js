import 'dotenv/config';
import { createApp } from './app.js';
import { logger }    from './utils/logger.js';
import { env }       from './config/env.js';
import { primary, replica } from './db/pool.js';
import { redisCache, redisQueue } from './db/redis.js';
import { startAllJobs } from './jobs/scheduler.js';

const app = createApp();

startAllJobs();
const server = app.listen(env.PORT, () => {
  logger.info(`MediChain API listening on port ${env.PORT} [${env.NODE_ENV}]`);
});

// ── Graceful shutdown ─────────────────────────────────────────────────────────
async function shutdown(signal) {
  logger.info(`${signal} received — shutting down gracefully`);

  server.close(async () => {
    try {
      await Promise.all([
        primary.end(),
        replica.end(),
        redisCache.quit(),
        redisQueue.quit(),
      ]);
      logger.info('All connections closed — exiting');
      process.exit(0);
    } catch (err) {
      logger.error({ err }, 'Error during shutdown');
      process.exit(1);
    }
  });

  // Force exit after 15 s
  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 15_000);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT',  () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ reason }, 'Unhandled promise rejection');
});

process.on('uncaughtException', (err) => {
  logger.error({ err }, 'Uncaught exception — exiting');
  process.exit(1);
});

export default server;
