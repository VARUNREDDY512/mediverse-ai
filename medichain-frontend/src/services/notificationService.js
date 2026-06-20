// ─────────────────────────────────────────────────────────────
// src/services/notificationService.js
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';

/**
 * List notifications for the current user.
 * @param {{ cursor?, limit?, unreadOnly? }} params
 */
export async function listNotifications(params = {}) {
  const { data } = await apiClient.get('/notifications', { params });
  return data; // { ok, data: Notification[], meta: { unreadCount, hasMore, nextCursor } }
}

/**
 * Mark a single notification as read.
 */
export async function markAsRead(notificationId) {
  const { data } = await apiClient.patch(`/notifications/${notificationId}/read`);
  return data.data;
}

/**
 * Mark ALL notifications for the user as read.
 */
export async function markAllAsRead() {
  const { data } = await apiClient.patch('/notifications/read-all');
  return data.data;
}

/**
 * Get just the unread count (lightweight poll).
 * Uses limit:1 to avoid fetching full list.
 */
export async function getUnreadCount() {
  const { data } = await apiClient.get('/notifications', { params: { limit: 1 } });
  return data?.meta?.unreadCount ?? 0;
}
