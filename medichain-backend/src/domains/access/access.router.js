import { Router }       from 'express';
import * as ctrl        from './access.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize }    from '../../middleware/authorize.js';
import { auditLog, validateBody } from '../../middleware/index.js';
import { requestSchema, approveSchema } from './access.validation.js';

const router = Router();
router.use(authenticate);

// Doctor requests access to patient record
router.post(
  '/request',
  authorize('doctor'),
  validateBody(requestSchema),
  auditLog('access_request', 'access_grant'),
  ctrl.requestAccess
);

// View grants for the current user (role-aware)
router.get('/my-grants', ctrl.myGrants);

// Patient views pending incoming requests
router.get('/pending', authorize('patient'), ctrl.pendingRequests);

// Patient approves a grant
router.patch(
  '/:grantId/approve',
  authorize('patient'),
  validateBody(approveSchema),
  auditLog('access_approve', 'access_grant'),
  ctrl.approveAccess
);

// Patient revokes a grant
router.patch(
  '/:grantId/revoke',
  authorize('patient'),
  auditLog('access_revoke', 'access_grant'),
  ctrl.revokeAccess
);

export default router;
