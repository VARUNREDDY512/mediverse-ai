import { Router }       from 'express';
import * as ctrl        from './admin.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize }    from '../../middleware/authorize.js';
import { auditLog, validateBody }     from '../../middleware/index.js';
import { createAdminSchema } from './admin.validation.js';

const router = Router();

// All admin routes require authentication + admin role
router.use(authenticate);
router.use(authorize('admin'));

router.get  ('/stats',                                      ctrl.getStats);
router.get  ('/users',                                      ctrl.listUsers);
router.post ('/users/admin',
  validateBody(createAdminSchema),
  auditLog('admin_action', 'user'),
  ctrl.createAdmin
);
router.patch('/users/:userId/status',
  auditLog('admin_action', 'user'),
  ctrl.setUserStatus
);
router.post ('/doctors/:doctorId/verify',
  auditLog('admin_action', 'doctor_profile'),
  ctrl.verifyDoctor
);
router.get  ('/audit-log',                                  ctrl.getAuditLog);

export default router;
