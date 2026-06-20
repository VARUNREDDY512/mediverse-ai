// ─────────────────────────────────────────────────────────────
// src/hooks/useNotifications.js
// Global notification polling. Used in AppLayout so the badge
// stays live without re-fetching on every route change.
// ─────────────────────────────────────────────────────────────

import { useState, useCallback } from 'react';
import { getUnreadCount, listNotifications, markAsRead, markAllAsRead }
  from '../services/notificationService.js';
import { usePolling } from './usePolling.js';
import { useAuth }    from '../context/AuthContext.jsx';
import { NOTIF_POLL_MS } from '../utils/constants.js';

export function useNotifications() {
  const { isAuthenticated }      = useAuth();
  const [unread,    setUnread]   = useState(0);
  const [notifs,    setNotifs]   = useState([]);
  const [loading,   setLoading]  = useState(false);
  const [hasMore,   setHasMore]  = useState(false);
  const [nextCursor, setNextCursor] = useState(null);

  // ── Fetch unread count (cheap poll) ──────────────────────────
  const pollUnread = useCallback(async () => {
    if (!isAuthenticated) return;
    const count = await getUnreadCount();
    setUnread(count);
  }, [isAuthenticated]);

  usePolling(pollUnread, NOTIF_POLL_MS, isAuthenticated, true);

  // ── Load full notification list ───────────────────────────────
  const load = useCallback(async (cursor = null) => {
    setLoading(true);
    try {
      const res = await listNotifications({ limit: 20, ...(cursor ? { cursor } : {}) });
      const items = res.data ?? [];
      setNotifs((prev) => cursor ? [...prev, ...items] : items);
      setHasMore(res.meta?.hasMore ?? false);
      setNextCursor(res.meta?.nextCursor ?? null);
      setUnread(res.meta?.unreadCount ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMore = useCallback(() => {
    if (hasMore && nextCursor) load(nextCursor);
  }, [hasMore, nextCursor, load]);

  // ── Mark a single notification read ──────────────────────────
  const markRead = useCallback(async (id) => {
    await markAsRead(id);
    setNotifs((prev) => prev.map((n) => n.id === id ? { ...n, is_read: true } : n));
    setUnread((u) => Math.max(0, u - 1));
  }, []);

  // ── Mark all read ─────────────────────────────────────────────
  const markAll = useCallback(async () => {
    await markAllAsRead();
    setNotifs((prev) => prev.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
  }, []);

  return {
    unread, notifs, loading, hasMore,
    load, loadMore, markRead, markAll,
  };
}
