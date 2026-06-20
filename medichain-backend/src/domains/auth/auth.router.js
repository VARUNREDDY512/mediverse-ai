import { Router }       from 'express';
import * as ctrl        from './auth.controller.js';
import { authenticate } from '../../middleware/authenticate.js';
import { validateBody } from '../../middleware/index.js';
import { rateLimit }    from 'express-rate-limit';
import {
  registerSchema,
  loginSchema,
  passwordSchema,
  profileUpdateSchema,
} from './auth.validation.js';

// Strict rate limit for auth endpoints
const authLimiter = rateLimit({
  windowMs: 60 * 1000,     // 1 minute
  max:      10,
  message:  { ok: false, error: 'Too many attempts, please try again later' },
  standardHeaders: true,
  legacyHeaders:   false,
});

const router = Router();

router.post('/register', authLimiter, validateBody(registerSchema), ctrl.register);
router.post('/login',    authLimiter, validateBody(loginSchema),    ctrl.login);
router.post('/refresh',  authLimiter,                               ctrl.refresh);
router.post('/logout',   authenticate,                              ctrl.logout);
router.get ('/me',       authenticate,                              ctrl.me);
router.patch('/me',      authenticate, validateBody(profileUpdateSchema), ctrl.updateMe);
router.patch('/password',authenticate, validateBody(passwordSchema),ctrl.changePassword);

export default router;
