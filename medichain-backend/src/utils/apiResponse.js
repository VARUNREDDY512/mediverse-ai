// ── Structured error class ────────────────────────────────────────────────────
export class ApiError extends Error {
  constructor(statusCode, message, details = null) {
    super(message);
    this.name       = 'ApiError';
    this.statusCode = statusCode;
    this.details    = details;
  }
}

// ── Response helpers ──────────────────────────────────────────────────────────
export const success = (res, data, statusCode = 200, meta = {}) =>
  res.status(statusCode).json({
    ok:   true,
    data,
    ...(Object.keys(meta).length && { meta }),
  });

export const paginated = (res, items, nextCursor, hasMore, extra = {}) =>
  res.status(200).json({
    ok:   true,
    data: items,
    meta: { nextCursor, hasMore, ...extra },
  });
