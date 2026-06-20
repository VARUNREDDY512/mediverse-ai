import Redis  from 'ioredis';
import { env }    from '../config/env.js';
import { logger } from '../utils/logger.js';

/**
 * Cache instance — LRU eviction, grant lookups + jti revocation.
 */
export const redisCache = new Redis(env.REDIS_CACHE_URL, {
  maxRetriesPerRequest: 3,
  enableReadyCheck:     true,
  lazyConnect:          false,
  retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
});

/**
 * Queue instance — noeviction policy, Bull job queues.
 * maxRetriesPerRequest must be null for Bull blocking commands.
 */
export const redisQueue = new Redis(env.REDIS_QUEUE_URL, {
  maxRetriesPerRequest: null,
  enableReadyCheck:     false,
  lazyConnect:          false,
  retryStrategy: (times) => (times > 5 ? null : Math.min(times * 200, 2000)),
});

redisCache.on('error', (err) => logger.error({ err }, 'Redis cache error'));
redisQueue.on('error', (err) => logger.error({ err }, 'Redis queue error'));

redisCache.on('connect', () => logger.info('Redis cache connected'));
redisQueue.on('connect', () => logger.info('Redis queue connected'));
