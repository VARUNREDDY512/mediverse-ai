import * as recordsService from './records.service.js';
import { success, paginated } from '../../utils/apiResponse.js';
import { parsePagination }    from '../../utils/pagination.js';

export async function getRecord(req, res, next) {
  try {
    const record = await recordsService.getRecord(req.params.patientId);
    success(res, record);
  } catch (err) { next(err); }
}

export async function updateRecord(req, res, next) {
  try {
    const updated = await recordsService.updateRecord(req.params.patientId, req.body);
    success(res, updated);
  } catch (err) { next(err); }
}

export async function listVersions(req, res, next) {
  try {
    const { cursor, limit } = parsePagination(req.query);
    const result = await recordsService.listVersions(req.params.patientId, { cursor, limit });
    paginated(res, result.items, result.nextCursor, result.hasMore);
  } catch (err) { next(err); }
}

export async function getVersion(req, res, next) {
  try {
    const version = await recordsService.getVersion(
      req.params.patientId,
      req.params.versionId
    );
    success(res, version);
  } catch (err) { next(err); }
}

export async function createVersion(req, res, next) {
  try {
    const version = await recordsService.createVersion(
      req.params.patientId,
      req.user.id,
      req.body
    );
    success(res, version, 201);
  } catch (err) { next(err); }
}

export async function getSummary(req, res, next) {
  try {
    const summary = await recordsService.getSummary(req.params.patientId);
    success(res, summary);
  } catch (err) { next(err); }
}
