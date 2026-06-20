import { Router }       from 'express';
import * as ctrl        from './appointments.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize }    from '../../middleware/authorize.js';
import { validateBody } from '../../middleware/index.js';
import { bookSchema, statusSchema } from './appointments.validation.js';

const router = Router();
router.use(authenticate);

router.post  ('/',          authorize('patient'), validateBody(bookSchema),    ctrl.book);
router.get   ('/',                                                              ctrl.list);
router.get   ('/:id',                                                          ctrl.getOne);
router.patch ('/:id/status',                      validateBody(statusSchema),  ctrl.updateStatus);
router.delete('/:id',       authorize('patient'),                              ctrl.cancel);

export default router;
