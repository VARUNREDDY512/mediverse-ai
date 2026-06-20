import { query }  from '../../db/pool.js';
import { logger } from '../../utils/logger.js';

// ── Fan-out write — called internally, never throws ───────────────────────────
export async function notifyUser(userId, { type, title, body, payload }) {
  try {
    await query(
      `INSERT INTO notifications (user_id, type, title, body, payload)
       VALUES ($1,$2::notif_type,$3,$4,$5)`,
      [userId, type, title, body, payload ? JSON.stringify(payload) : null],
      { write: true }
    );
  } catch (err) {
    logger.error({ userId, type, err }, 'Notification write failed — non-fatal');
  }
}

// ── List with cursor pagination ───────────────────────────────────────────────
export async function listNotifications(userId, { cursor, limit = 20 }) {
  const cap = Math.min(Number(limit) || 20, 50);

  const { rows } = await query(
    `SELECT id, type, title, body, payload, is_read, created_at
     FROM   notifications
     WHERE  user_id = $1
       AND  ($2::timestamptz IS NULL OR created_at < $2)
     ORDER  BY created_at DESC
     LIMIT  $3`,
    [userId, cursor ?? null, cap + 1]
  );

  const hasMore    = rows.length > cap;
  const items      = hasMore ? rows.slice(0, cap) : rows;
  const nextCursor = hasMore ? items[items.length - 1].created_at : null;
  const unread     = await getUnreadCount(userId);

  return { items, nextCursor, hasMore, unreadCount: unread };
}

export async function markRead(userId, notificationId) {
  const { rowCount } = await query(
    `UPDATE notifications
     SET    is_read = TRUE, read_at = NOW()
     WHERE  id = $1 AND user_id = $2`,
    [notificationId, userId],
    { write: true }
  );
  if (!rowCount) throw new Error('Notification not found');
}

export async function markAllRead(userId) {
  await query(
    `UPDATE notifications
     SET    is_read = TRUE, read_at = NOW()
     WHERE  user_id = $1 AND is_read = FALSE`,
    [userId],
    { write: true }
  );
}

async function getUnreadCount(userId) {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS count
     FROM   notifications
     WHERE  user_id = $1 AND is_read = FALSE`,
    [userId]
  );
  return rows[0].count;
}
