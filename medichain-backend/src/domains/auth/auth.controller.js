// ═══════════════════════════════════════════════════════════════
// auth.controller.js
// ═══════════════════════════════════════════════════════════════
import * as authService from './auth.service.js';
import { success, ApiError } from '../../utils/apiResponse.js';

export async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    success(res, result, 201);
  } catch (err) { next(err); }
}

export async function login(req, res, next) {
  try {
    const { accessToken, refreshToken, user } =
      await authService.login(req.body, req.ip, req.headers['user-agent']);

    // Refresh token in httpOnly cookie
    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge:   7 * 86400 * 1000,
    });

    success(res, { accessToken, user });
  } catch (err) { next(err); }
}

export async function refresh(req, res, next) {
  try {
    const token = req.cookies?.refreshToken ?? req.body?.refreshToken;
    if (!token) throw new ApiError(401, 'No refresh token provided');

    const { accessToken, refreshToken } = await authService.rotateRefreshToken(token);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true,
      secure:   process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge:   7 * 86400 * 1000,
    });

    success(res, { accessToken });
  } catch (err) { next(err); }
}

export async function logout(req, res, next) {
  try {
    await authService.logout(req.user.id, req.user.jti);
    res.clearCookie('refreshToken');
    success(res, { message: 'Logged out successfully' });
  } catch (err) { next(err); }
}

export async function me(req, res, next) {
  try {
    const user = await authService.getProfile(req.user.id);
    success(res, user);
  } catch (err) { next(err); }
}

export async function updateMe(req, res, next) {
  try {
    const user = await authService.updateProfile(req.user.id, req.body);
    success(res, user);
  } catch (err) { next(err); }
}

export async function changePassword(req, res, next) {
  try {
    await authService.changePassword(req.user.id, req.body);
    success(res, { message: 'Password updated successfully' });
  } catch (err) { next(err); }
}
