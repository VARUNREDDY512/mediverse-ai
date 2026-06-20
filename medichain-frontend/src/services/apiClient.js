// ─────────────────────────────────────────────────────────────
// src/services/apiClient.js
//
// Central Axios instance for every API call in MediChain.
//
// Features:
//   • baseURL from .env (falls back to /api for Vite proxy)
//   • 15-second request timeout
//   • JWT Bearer token injected on every request
//   • Automatic silent token refresh on 401
//   • Queues concurrent requests while refresh is in flight
//   • Global error parsing + toast on 5xx / network errors
//   • Request ID header for tracing
// ─────────────────────────────────────────────────────────────

import axios from 'axios';
import toast  from 'react-hot-toast';
import { API_BASE_URL, REQUEST_TIMEOUT_MS, STORAGE_KEYS } from '../utils/constants.js';
import { parseError } from '../utils/errorHandler.js';
import storage        from '../utils/storage.js';

// ── Create the Axios instance ────────────────────────────────
const apiClient = axios.create({
  baseURL:         API_BASE_URL,
  timeout:         REQUEST_TIMEOUT_MS,
  withCredentials: true,                       // send httpOnly cookie for refresh token
  headers: {
    'Content-Type': 'application/json',
    'Accept':       'application/json',
    'X-App-Name':   'MediChain-Web',
  },
});

// ── Request interceptor ───────────────────────────────────────
// Attaches Bearer token + unique X-Request-ID to every request
apiClient.interceptors.request.use(
  (config) => {
    // Read the current access token from localStorage each time
    const token = storage.get(STORAGE_KEYS.ACCESS_TOKEN);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }

    // Unique request ID for backend tracing
    config.headers['X-Request-ID'] =
      `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

    return config;
  },
  (err) => Promise.reject(err)
);

// ── Token refresh state ───────────────────────────────────────
let isRefreshing  = false;
let pendingQueue  = [];   // { resolve, reject }[]

function drainQueue(token, error) {
  pendingQueue.forEach(({ resolve, reject }) =>
    error ? reject(error) : resolve(token)
  );
  pendingQueue = [];
}

// ── Response interceptor ──────────────────────────────────────
apiClient.interceptors.response.use(
  // ── Happy path ─────────────────────────────────────────────
  (response) => response,

  // ── Error path ─────────────────────────────────────────────
  async (error) => {
    const original = error.config;

    // ── 401 Unauthorized: try to refresh the access token ────
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;

      if (isRefreshing) {
        // Another refresh is already in flight — queue this request
        return new Promise((resolve, reject) => {
          pendingQueue.push({ resolve, reject });
        }).then((newToken) => {
          original.headers.Authorization = `Bearer ${newToken}`;
          return apiClient(original);
        });
      }

      isRefreshing = true;

      try {
        // The refresh token lives in an httpOnly cookie — just POST
        const { data } = await axios.post(
          `${API_BASE_URL}/auth/refresh`,
          {},
          { withCredentials: true }
        );
        const newToken = data.data.accessToken;

        // Persist the new token
        storage.set(STORAGE_KEYS.ACCESS_TOKEN, newToken);

        // Dynamically update the Zustand store without a circular import
        // (the store will read from localStorage on next render anyway)
        window.dispatchEvent(
          new CustomEvent('mc:token-refreshed', { detail: { token: newToken } })
        );

        drainQueue(newToken, null);

        original.headers.Authorization = `Bearer ${newToken}`;
        return apiClient(original);
      } catch (refreshError) {
        drainQueue(null, refreshError);

        // Refresh itself failed — user must log in again
        storage.remove(STORAGE_KEYS.ACCESS_TOKEN);
        window.dispatchEvent(new CustomEvent('mc:session-expired'));

        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    // ── 403 Forbidden ────────────────────────────────────────
    if (error.response?.status === 403) {
      toast.error('You do not have permission to perform this action.');
    }

    // ── 5xx Server errors ─────────────────────────────────────
    if (error.response?.status >= 500) {
      const { message } = parseError(error);
      toast.error(message, { id: 'server-error', duration: 5000 });
    }

    // ── Network error (no response at all) ────────────────────
    if (!error.response) {
      toast.error('Network error — please check your connection.', {
        id:       'network-error',
        duration: 5000,
      });
    }

    return Promise.reject(error);
  }
);

export default apiClient;
