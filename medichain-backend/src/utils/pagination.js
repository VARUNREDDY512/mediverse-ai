/**
 * Parse cursor-based pagination params from request query.
 */
export function parsePagination(query, defaults = {}) {
  return {
    limit:  Math.min(Math.max(parseInt(query.limit) || defaults.limit || 20, 1), 50),
    cursor: query.cursor ?? null,
  };
}

/**
 * Build a paginated response envelope.
 */
export function buildPage(rows, limit) {
  const hasMore    = rows.length > limit;
  const items      = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? items[items.length - 1] : null;
  return { items, hasMore, nextCursor };
}
