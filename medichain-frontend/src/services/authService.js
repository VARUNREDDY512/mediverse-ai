// ─────────────────────────────────────────────────────────────
// src/services/authService.js
// All authentication API calls + token helpers
// ─────────────────────────────────────────────────────────────

import apiClient from './apiClient.js';
import storage   from '../utils/storage.js';
import { STORAGE_KEYS } from '../utils/constants.js';

/**
 * Register a new user.
 * @param {{ fullName, email, password, role, phone }} payload
 */
export async function register(payload) {
  const { data } = await apiClient.post('/auth/register', payload);
  return data.data;   // { id, role, email }
}

/**
 * Log in and store the access token.
 * The refresh token is set as an httpOnly cookie by the server.
 * @param {{ email, password }} credentials
 * @returns {{ accessToken, user }}
 */
export async function login({ email, password }) {
  const { data } = await apiClient.post('/auth/login', { email, password });
  const { accessToken, user } = data.data;

  // Persist access token in localStorage
  storage.set(STORAGE_KEYS.ACCESS_TOKEN, accessToken);

  return { accessToken, user };
}

/**
 * Fetch the full authenticated user profile.
 */
export async function getMe() {
  const { data } = await apiClient.get('/auth/me');
  return data.data;
}

/**
 * Persist basic profile fields for the authenticated user.
 * @param {{ fullName?: string, phone?: string|null }} payload
 */
export async function updateMe(payload) {
  const { data } = await apiClient.patch('/auth/me', payload);
  return data.data;
}

/**
 * Log out: revoke server session, clear local storage.
 */
export async function logout() {
  try {
    await apiClient.post('/auth/logout');
  } catch {
    // Best-effort — clear local state regardless
  } finally {
    storage.remove(STORAGE_KEYS.ACCESS_TOKEN);
  }
}

/**
 * Change the user's password.
 * @param {{ currentPassword, newPassword }} payload
 */
export async function changePassword(payload) {
  const { data } = await apiClient.patch('/auth/password', payload);
  return data.data;
}

/**
 * Manually trigger a token refresh.
 * Useful on app startup to hydrate a fresh access token from the cookie.
 */
export async function refreshToken() {
  const { data } = await apiClient.post('/auth/refresh', {});
  const { accessToken } = data.data;
  storage.set(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
  return accessToken;
}

/**
 * Read the stored access token (no network call).
 */
export function getStoredToken() {
  return storage.get(STORAGE_KEYS.ACCESS_TOKEN);
}

/**
 * Check whether a token string is expired by inspecting its JWT payload.
 * Does NOT validate the signature — that's the server's job.
 */
export function isTokenExpired(token) {
  if (!token) return true;
  try {
    const payload = JSON.parse(atob(token.split('.')[1]));
    // exp is in seconds; add a 30-second buffer
    return Date.now() / 1000 > payload.exp - 30;
  } catch {
    return true;
  }
}
