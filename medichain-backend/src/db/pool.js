import pg from 'pg';
import { env }    from '../config/env.js';
import { logger } from '../utils/logger.js';

// ── Primary (writes) ──────────────────────────────────────────────────────────
const primary = new pg.Pool({
  connectionString:      env.DATABASE_URL,
  max:                   20,
  idleTimeoutMillis:     30_000,
  connectionTimeoutMillis: 5_000,
});

// ── Replica (reads) — falls back to primary if no replica URL ─────────────────
const replica = new pg.Pool({
  connectionString:      env.DATABASE_REPLICA_URL ?? env.DATABASE_URL,
  max:                   30,
  idleTimeoutMillis:     30_000,
  connectionTimeoutMillis: 5_000,
});

primary.on('error', (err) => logger.error({ err }, 'PG primary pool error'));
replica.on('error', (err) => logger.error({ err }, 'PG replica pool error'));

/**
 * Execute a single SQL query.
 * @param {string} sql
 * @param {any[]}  params
 * @param {{ write?: boolean, userId?: string }} opts
 */
export async function query(sql, params = [], { write = false, userId = null } = {}) {
  const pool   = write ? primary : replica;
  const client = await pool.connect();
  try {
    if (userId) {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [String(userId)]);
      const result = await client.query(sql, params);
      await client.query('COMMIT');
      return result;
    }
    return await client.query(sql, params);
  } catch (err) {
    if (userId) {
      await client.query('ROLLBACK').catch(() => {});
    }
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Execute multiple queries inside a single transaction.
 * Always runs on the primary pool.
 * @param {(client: pg.PoolClient) => Promise<any>} fn
 * @param {string|null} userId
 */
export async function transaction(fn, userId = null) {
  const client = await primary.connect();
  try {
    await client.query('BEGIN');
    if (userId) {
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [String(userId)]);
    }
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export { primary, replica };
