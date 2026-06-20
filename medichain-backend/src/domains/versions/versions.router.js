import { Router }            from 'express';
import * as ctrl             from './versions.controller.js';
import { authenticate }      from '../../middleware/authenticate.js';
import { authorize }         from '../../middleware/authorize.js';
import { checkRecordAccess } from '../../middleware/checkRecordAccess.js';
import { auditLog, validateBody } from '../../middleware/index.js';
import { z } from 'zod';
import { validateBody as vb } from '../../middleware/index.js';

const branchSchema = z.object({
  note: z.string().max(500).optional(),
});

const router = Router();
router.use(authenticate);

// Full treatment timeline with diffs
// GET /api/versions/:patientId/timeline
router.get(
  '/:patientId/timeline',
  checkRecordAccess,
  ctrl.getTimeline
);

// Diff between two specific versions
// GET /api/versions/:patientId/diff?from=<id>&to=<id>
router.get(
  '/:patientId/diff',
  checkRecordAccess,
  ctrl.getVersionDiff
);

// Promote a draft to committed
// PATCH /api/versions/:patientId/:versionId/promote
router.patch(
  '/:patientId/:versionId/promote',
  authorize('doctor'),
  checkRecordAccess,
  auditLog('record_version_create', 'record_version'),
  ctrl.promoteDraft
);

// Branch (copy) from an older version → create new version
// POST /api/versions/:patientId/:versionId/branch
router.post(
  '/:patientId/:versionId/branch',
  authorize('doctor'),
  checkRecordAccess,
  vb(branchSchema),
  auditLog('record_version_create', 'record_version'),
  ctrl.branchFromVersion
);

// List doctor's own drafts across all patients
// GET /api/versions/drafts/me
router.get(
  '/drafts/me',
  authorize('doctor'),
  ctrl.listDrafts
);

// Integrity verification — admin or patient
// GET /api/versions/:patientId/integrity
router.get(
  '/:patientId/integrity',
  authorize('patient', 'admin'),
  checkRecordAccess,
  ctrl.verifyIntegrity
);

export default router;
