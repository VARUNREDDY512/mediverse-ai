import { ApiError } from '../utils/apiResponse.js';

/**
 * RBAC factory middleware.
 * Usage: authorize('doctor', 'admin')
 */
export function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user) return next(new ApiError(401, 'Not authenticated'));
    if (!roles.includes(req.user.role)) {
      return next(new ApiError(403, `Access restricted to: ${roles.join(', ')}`));
    }
    next();
  };
}
