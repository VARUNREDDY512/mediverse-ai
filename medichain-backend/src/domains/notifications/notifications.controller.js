// ═══════════════════════════════════════════════════════════════
// notifications.controller.js
// ═══════════════════════════════════════════════════════════════
import * as notifsService from './notifications.service.js';
import { success }        from '../../utils/apiResponse.js';
import { ApiError }       from '../../utils/apiResponse.js';

export async function list(req, res, next) {
  try {
    const { cursor, limit } = req.query;
    const result = await notifsService.listNotifications(
      req.user.id, { cursor, limit }
    );
    success(res, result.items, 200, {
      nextCursor:  result.nextCursor,
      hasMore:     result.hasMore,
      unreadCount: result.unreadCount,
    });
  } catch (err) { next(err); }
}

export async function markRead(req, res, next) {
  try {
    await notifsService.markRead(req.user.id, req.params.id);
    success(res, { marked: true });
  } catch (err) {
    if (err.message === 'Notification not found') return next(new ApiError(404, err.message));
    next(err);
  }
}

export async function markAllRead(req, res, next) {
  try {
    await notifsService.markAllRead(req.user.id);
    success(res, { marked: true });
  } catch (err) { next(err); }
}
