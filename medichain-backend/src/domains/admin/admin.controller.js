// ═══════════════════════════════════════════════════════════════
// admin.controller.js
// ═══════════════════════════════════════════════════════════════
import * as adminService from './admin.service.js';
import { success }       from '../../utils/apiResponse.js';

export async function listUsers(req, res, next) {
  try {
    const { role, isActive, page, limit } = req.query;
    const users = await adminService.listUsers({
      role,
      isActive: isActive !== undefined ? isActive === 'true' : undefined,
      page:     parseInt(page)  || 1,
      limit:    parseInt(limit) || 20,
    });
    success(res, users);
  } catch (err) { next(err); }
}

export async function setUserStatus(req, res, next) {
  try {
    const result = await adminService.setUserStatus(
      req.user.id,
      req.params.userId,
      req.body.isActive
    );
    success(res, result);
  } catch (err) { next(err); }
}

export async function verifyDoctor(req, res, next) {
  try {
    const result = await adminService.verifyDoctorLicense(req.params.doctorId);
    success(res, result);
  } catch (err) { next(err); }
}

export async function getAuditLog(req, res, next) {
  try {
    const rows = await adminService.queryAuditLog(req.query);
    success(res, rows);
  } catch (err) { next(err); }
}

export async function getStats(req, res, next) {
  try {
    const stats = await adminService.getStats();
    success(res, stats);
  } catch (err) { next(err); }
}

export async function createAdmin(req, res, next) {
  try {
    const user = await adminService.createAdminUser(req.body);
    success(res, user, 201);
  } catch (err) { next(err); }
}
