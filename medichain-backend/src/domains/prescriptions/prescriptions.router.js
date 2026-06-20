import { Router }            from 'express';
import * as ctrl             from './prescriptions.controller.js';
import { authenticate }      from '../../middleware/authenticate.js';
import { checkRecordAccess } from '../../middleware/checkRecordAccess.js';
import { validateBody }      from '../../middleware/index.js';
import { uploadUrlSchema }   from './prescriptions.validation.js';

const router = Router();
router.use(authenticate);

// Issue a presigned S3 upload URL
router.post('/upload-url', validateBody(uploadUrlSchema), ctrl.getUploadUrl);

// Confirm upload complete → triggers OCR job
router.post('/:id/confirm', ctrl.confirmUpload);

// List prescriptions for a patient
router.get('/patient/:patientId',
  (req, _r, next) => { req.params.patientId = req.params.patientId; next(); },
  checkRecordAccess,
  ctrl.listPrescriptions
);

// Get single prescription + scan result
router.get('/patient/:patientId/:id',
  checkRecordAccess,
  ctrl.getPrescription
);

export default router;
