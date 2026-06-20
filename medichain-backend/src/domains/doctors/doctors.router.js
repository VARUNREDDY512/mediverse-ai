import { Router }       from 'express';
import * as ctrl        from './doctors.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { authorize }    from '../../middleware/authorize.js';
import { validateBody } from '../../middleware/index.js';
import { ratingSchema, profileUpdateSchema } from './doctors.validation.js';

const router = Router();
router.use(authenticate);

// Search / list all verified doctors
router.get('/',                                ctrl.search);

// Get single doctor profile
router.get('/:id',                             ctrl.getOne);

// Get availability for a date (?date=YYYY-MM-DD)
router.get('/:id/availability',                ctrl.getAvailability);

// Get public ratings for a doctor
router.get('/:id/ratings',                     ctrl.getRatings);

// Patient submits a rating after a completed appointment
router.post('/:id/ratings',
  authorize('patient'),
  validateBody(ratingSchema),
  ctrl.submitRating
);

// Doctor updates their own profile
router.patch('/me/profile',
  authorize('doctor'),
  validateBody(profileUpdateSchema),
  ctrl.updateProfile
);

export default router;
