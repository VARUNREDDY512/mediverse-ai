// ═══════════════════════════════════════════════════════════════
// prescriptions.controller.js
// ═══════════════════════════════════════════════════════════════
import * as rxService from './prescriptions.service.js';
import { success }    from '../../utils/apiResponse.js';

export async function getUploadUrl(req, res, next) {
  try {
    const result = await rxService.getUploadUrl(req.user.id, req.body);
    success(res, result);
  } catch (err) { next(err); }
}

export async function confirmUpload(req, res, next) {
  try {
    const result = await rxService.confirmUpload(req.user.id, req.params.id);
    success(res, result);
  } catch (err) { next(err); }
}

export async function getPrescription(req, res, next) {
  try {
    const presc = await rxService.getPrescription(
      req.params.patientId,
      req.params.id
    );
    success(res, presc);
  } catch (err) { next(err); }
}

export async function listPrescriptions(req, res, next) {
  try {
    const items = await rxService.listPrescriptions(req.params.patientId);
    success(res, items);
  } catch (err) { next(err); }
}
