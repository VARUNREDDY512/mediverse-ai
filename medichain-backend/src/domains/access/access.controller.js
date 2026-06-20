// ═══════════════════════════════════════════════════════════════
// access.controller.js
// ═══════════════════════════════════════════════════════════════
import * as accessService from './access.service.js';
import { success }        from '../../utils/apiResponse.js';

export async function requestAccess(req, res, next) {
  try {
    const grant = await accessService.requestAccess(req.user.id, req.body);
    success(res, grant, 201);
  } catch (err) { next(err); }
}

export async function approveAccess(req, res, next) {
  try {
    const grant = await accessService.approveAccess(
      req.user.id,
      req.params.grantId,
      req.body?.expiresAt
    );
    success(res, grant);
  } catch (err) { next(err); }
}

export async function revokeAccess(req, res, next) {
  try {
    const grant = await accessService.revokeAccess(req.user.id, req.params.grantId);
    success(res, grant);
  } catch (err) { next(err); }
}

export async function myGrants(req, res, next) {
  try {
    const grants = await accessService.myGrants(req.user.id, req.user.role);
    success(res, grants);
  } catch (err) { next(err); }
}

export async function pendingRequests(req, res, next) {
  try {
    const requests = await accessService.pendingRequests(req.user.id);
    success(res, requests);
  } catch (err) { next(err); }
}
