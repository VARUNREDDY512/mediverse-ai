// ─────────────────────────────────────────────────────────────
// src/utils/errorHandler.js
// Converts axios errors into consistent { message, code, details }
// ─────────────────────────────────────────────────────────────

import toast from 'react-hot-toast';
import { ERROR_CODES } from './constants.js';

/**
 * Parse any thrown error into a normalised object.
 * Safe to call on network errors, axios errors, and plain Errors.
 */
export function parseError(err) {
  // Axios response error
  if (err?.response) {
    const { status, data } = err.response;
    return {
      code:    status,
      message: data?.error ?? data?.message ?? httpMessage(status),
      details: data?.details ?? null,
      raw:     err,
    };
  }

  // Axios request error (no response — network down, timeout)
  if (err?.request) {
    return {
      code:    0,
      message: 'Network error — please check your connection',
      details: null,
      raw:     err,
    };
  }

  // Generic JS error
  return {
    code:    -1,
    message: err?.message ?? 'An unexpected error occurred',
    details: null,
    raw:     err,
  };
}

/**
 * Show a toast for an API error.
 * Skips 401 (handled by interceptor) and 404 (handled locally).
 */
export function toastError(err, fallback = 'Something went wrong') {
  const { code, message } = parseError(err);

  // These are handled elsewhere — don't double-toast
  if (code === ERROR_CODES.UNAUTHORIZED) return;

  toast.error(message ?? fallback, { duration: 4000 });
}

/**
 * For form-level errors: extract field-level details from Zod/Express validator.
 * Returns { field: 'error message' } map or null.
 */
export function extractFieldErrors(err) {
  const { details } = parseError(err);
  if (!details || typeof details !== 'object') return null;
  const out = {};
  Object.entries(details).forEach(([k, v]) => {
    out[k] = Array.isArray(v) ? v[0] : String(v);
  });
  return Object.keys(out).length ? out : null;
}

function httpMessage(status) {
  const messages = {
    400: 'Invalid request data',
    401: 'Your session has expired — please sign in again',
    403: 'You do not have permission for this action',
    404: 'Resource not found',
    409: 'Conflict — resource already exists or version mismatch',
    422: 'Validation failed — check your input',
    429: 'Too many requests — please wait a moment',
    500: 'Server error — please try again later',
    503: 'Service temporarily unavailable',
  };
  return messages[status] ?? `Request failed (${status})`;
}
