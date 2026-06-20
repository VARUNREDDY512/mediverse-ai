// ═══════════════════════════════════════════════════════════════
// versions.controller.js
// ═══════════════════════════════════════════════════════════════
import * as versionsService from './versions.service.js';
import { success, paginated } from '../../utils/apiResponse.js';
import { parsePagination }    from '../../utils/pagination.js';
import { ApiError }           from '../../utils/apiResponse.js';

export async function createVersion(req, res, next) {
  try {
    const version = await versionsService.createVersion(
      req.params.patientId,
      req.user.id,
      req.body
    );
    success(res, version, 201);
  } catch (err) { next(err); }
}

export async function promoteDraft(req, res, next) {
  try {
    const result = await versionsService.promoteDraft(
      req.params.patientId,
      req.user.id,
      req.params.versionId
    );
    success(res, result);
  } catch (err) { next(err); }
}

export async function getVersionDiff(req, res, next) {
  try {
    const { from, to } = req.query;
    if (!from || !to) throw new ApiError(400, 'Query params ?from=<versionId>&to=<versionId> required');
    const diff = await versionsService.getVersionDiff(req.params.patientId, from, to);
    success(res, diff);
  } catch (err) { next(err); }
}

export async function getTimeline(req, res, next) {
  try {
    const includeData = req.query.includeData === 'true';
    const timeline    = await versionsService.getTimeline(
      req.params.patientId, { includeData }
    );
    success(res, timeline);
  } catch (err) { next(err); }
}

export async function branchFromVersion(req, res, next) {
  try {
    const version = await versionsService.branchFromVersion(
      req.params.patientId,
      req.user.id,
      req.params.versionId,
      req.body
    );
    success(res, version, 201);
  } catch (err) { next(err); }
}

export async function listDrafts(req, res, next) {
  try {
    const drafts = await versionsService.listDrafts(req.user.id);
    success(res, drafts);
  } catch (err) { next(err); }
}

export async function verifyIntegrity(req, res, next) {
  try {
    const result = await versionsService.verifyIntegrity(req.params.patientId);
    success(res, result);
  } catch (err) { next(err); }
}
