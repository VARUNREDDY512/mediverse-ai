import { ApiError }   from '../utils/apiResponse.js';
import { query }      from '../db/pool.js';
import { logger }     from '../utils/logger.js';

// ── Zod body validator factory ────────────────────────────────────────────────
export function validateBody(schema) {
  return (req, _res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(new ApiError(422, 'Validation failed', result.error.flatten().fieldErrors));
    }
    req.body = result.data; // replace with coerced/defaulted values
    next();
  };
}

// ── Async audit log writer ────────────────────────────────────────────────────
export function auditLog(action, targetType) {
  return (req, res, next) => {
    const originalJson = res.json.bind(res);

    res.json = function (body) {
      // Fire-and-forget — never delays the response
      _writeAudit({
        actorId:   req.user?.id   ?? null,
        action,
        targetType,
        targetId:  body?.data?.id ?? req.params?.id ?? null,
        ip:        req.ip,
        userAgent: req.headers['user-agent'],
        requestId: req.headers['x-request-id'],
      }).catch((err) => logger.error({ err }, 'Audit write failed'));

      return originalJson(body);
    };
    next();
  };
}

async function _writeAudit({ actorId, action, targetType, targetId, ip, userAgent, requestId }) {
  await query(
    `INSERT INTO audit_log
       (actor_id, action, target_type, target_id, ip_address, user_agent, request_id, source)
     VALUES ($1,$2,$3,$4,$5,$6,$7,'app')`,
    [actorId, action, targetType, targetId, ip, userAgent, requestId],
    { write: true }
  );
}

// ── Global error handler ──────────────────────────────────────────────────────
export function errorHandler(err, _req, res, _next) {
  const status  = err.statusCode ?? 500;
  const message = status < 500 ? err.message : 'Internal server error';

  if (status >= 500) {
    logger.error({ err, stack: err.stack }, 'Unhandled server error');
  }

  res.status(status).json({
    ok:      false,
    error:   message,
    ...(err.details  && { details: err.details }),
    ...(err.code     && { code:    err.code    }),
  });
}

// ── Request logger middleware (Pino HTTP) ─────────────────────────────────────
const PRESIGNED_URL_PATTERN = /X-Amz-Signature=[^&\s"']*/gi;

export function requestLogger(req, res, next) {
  const start = Date.now();
  res.on('finish', () => {
    const ms = Date.now() - start;
    // Sanitise presigned URL params before logging
    const safeUrl = req.url.replace(PRESIGNED_URL_PATTERN, 'X-Amz-Signature=[REDACTED]');
    logger.info({
      method:     req.method,
      url:        safeUrl,
      status:     res.statusCode,
      ms,
      ip:         req.ip,
      requestId:  req.headers['x-request-id'],
    }, `${req.method} ${safeUrl} ${res.statusCode} ${ms}ms`);
  });
  next();
}
