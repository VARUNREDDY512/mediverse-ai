import { redisCache } from '../db/redis.js';
import { query }      from '../db/pool.js';
import { ApiError }   from '../utils/apiResponse.js';
import {
  GRANT_CACHE_DEFAULT_TTL_SEC,
  ROLES,
} from '../config/constants.js';

/**
 * Enforces doctor → patient record access grants.
 * Patients always have access to their own records.
 * Doctors must have an approved, non-expired access_grant.
 *
 * Expects req.params.patientId to be set by the router.
 */
export async function checkRecordAccess(req, _res, next) {
  try {
    const { patientId } = req.params;
    if (!patientId) return next(new ApiError(400, 'patientId param required'));

    const { id: userId, role } = req.user;

    // Patients always access their own record
    if (role === ROLES.PATIENT) {
      if (userId !== patientId) {
        throw new ApiError(403, 'Patients can only access their own records');
      }
      return next();
    }

    // Admins bypass grant check
    if (role === ROLES.ADMIN) return next();

    // Doctors — Redis-first grant check
    const cacheKey = `grant:${userId}:${patientId}`;
    const cached   = await redisCache.get(cacheKey);

    if (cached === 'ok')     return next();
    if (cached === 'denied') throw new ApiError(403, 'Record access not granted');

    // DB fallback
    const { rows } = await query(
      `SELECT ag.id, ag.expires_at
       FROM   access_grants ag
       JOIN   medical_records mr ON mr.id = ag.record_id
       WHERE  ag.doctor_id     = $1
         AND  mr.patient_id    = $2
         AND  ag.status        = 'approved'
         AND  (ag.expires_at IS NULL OR ag.expires_at > NOW())
       LIMIT  1`,
      [userId, patientId]
    );

    if (!rows.length) {
      // Cache negative result briefly to reduce DB hits
      await redisCache.set(cacheKey, 'denied', 'EX', 60);
      throw new ApiError(403, 'Record access not granted');
    }

    // Cache positive result until grant expires
    const grant  = rows[0];
    const ttlSec = grant.expires_at
      ? Math.max(1, Math.floor((new Date(grant.expires_at) - Date.now()) / 1000))
      : GRANT_CACHE_DEFAULT_TTL_SEC;

    await redisCache.set(cacheKey, 'ok', 'EX', ttlSec);
    next();
  } catch (err) {
    next(err);
  }
}
