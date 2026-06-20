import jwt           from 'jsonwebtoken';
import { redisCache } from '../db/redis.js';
import { env }        from '../config/env.js';
import { ApiError }   from '../utils/apiResponse.js';

export async function authenticate(req, _res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      throw new ApiError(401, 'Missing or malformed Authorization header');
    }

    const token = header.slice(7);
    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET);
    } catch (jwtErr) {
      throw new ApiError(401, jwtErr.name === 'TokenExpiredError'
        ? 'Access token expired'
        : 'Invalid access token');
    }

    // jti revocation check — O(1) Redis lookup
    if (payload.jti) {
      const revoked = await redisCache.get(`jti:${payload.jti}`);
      if (revoked) throw new ApiError(401, 'Token has been revoked');
    }

    req.user = {
      id:   payload.sub,
      role: payload.role,
      jti:  payload.jti,
    };
    next();
  } catch (err) {
    next(err);
  }
}
