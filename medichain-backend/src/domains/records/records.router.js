import { Router }            from 'express';
import * as ctrl             from './records.controller.js';
import { authenticate }      from '../../middleware/authenticate.js';
import { authorize }         from '../../middleware/authorize.js';
import { checkRecordAccess } from '../../middleware/checkRecordAccess.js';
import { auditLog, validateBody } from '../../middleware/index.js';
import { versionSchema, updateRecordSchema } from './records.validation.js';

const router = Router();

// All record routes require authentication
router.use(authenticate);

// GET  /api/records/:patientId
router.get(
  '/:patientId',
  checkRecordAccess,
  auditLog('record_read', 'medical_record'),
  ctrl.getRecord
);

// PATCH /api/records/:patientId  (patient updates static metadata)
router.patch(
  '/:patientId',
  authorize('patient'),
  checkRecordAccess,
  validateBody(updateRecordSchema),
  ctrl.updateRecord
);

// GET  /api/records/:patientId/versions
router.get(
  '/:patientId/versions',
  checkRecordAccess,
  auditLog('record_read', 'record_version'),
  ctrl.listVersions
);

// GET  /api/records/:patientId/versions/:versionId
router.get(
  '/:patientId/versions/:versionId',
  checkRecordAccess,
  auditLog('record_read', 'record_version'),
  ctrl.getVersion
);

// POST /api/records/:patientId/versions  (doctor creates new version)
router.post(
  '/:patientId/versions',
  authorize('doctor'),
  checkRecordAccess,
  validateBody(versionSchema),
  auditLog('record_version_create', 'record_version'),
  ctrl.createVersion
);

// GET  /api/records/:patientId/summary
router.get(
  '/:patientId/summary',
  checkRecordAccess,
  ctrl.getSummary
);

export default router;
