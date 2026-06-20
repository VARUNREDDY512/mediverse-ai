import express        from 'express';
import helmet         from 'helmet';
import cors           from 'cors';
import cookieParser   from 'cookie-parser';
import { rateLimit }  from 'express-rate-limit';
import { env }        from './config/env.js';
import { requestLogger, errorHandler } from './middleware/index.js';

// Domain routers
import authRouter          from './domains/auth/auth.router.js';
import recordsRouter       from './domains/records/records.router.js';
import accessRouter        from './domains/access/access.router.js';
import appointmentsRouter  from './domains/appointments/appointments.router.js';
import prescriptionsRouter from './domains/prescriptions/prescriptions.router.js';
import notificationsRouter from './domains/notifications/notifications.router.js';
import doctorsRouter       from './domains/doctors/doctors.router.js';
import adminRouter         from './domains/admin/admin.router.js';
import versionsRouter      from './domains/versions/versions.router.js';
import aiRouter           from './agents/aiRoutes.js';

export function createApp() {
  const app = express();

  // ── Trust proxy (for correct IP behind ALB/Nginx) ─────────────────────────
  app.set('trust proxy', 1);

  // ── Security headers ──────────────────────────────────────────────────────
  app.use(helmet({
    contentSecurityPolicy: false, // configured at CDN level
  }));

  // ── CORS ──────────────────────────────────────────────────────────────────
  app.use(cors({
    origin:      env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()),
    credentials: true,
    methods:     ['GET','POST','PATCH','PUT','DELETE','OPTIONS'],
    allowedHeaders: ['Content-Type','Authorization','X-Request-ID'],
  }));

  // ── Body & cookie parsing ─────────────────────────────────────────────────
  app.use(express.json({ limit: '512kb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  // ── Request logging (sanitises presigned URLs) ────────────────────────────
  app.use(requestLogger);

  // ── Global rate limit ─────────────────────────────────────────────────────
  app.use('/api/', rateLimit({
    windowMs:        60 * 1000,
    max:             300,
    standardHeaders: true,
    legacyHeaders:   false,
    message:         { ok: false, error: 'Rate limit exceeded' },
  }));

  // ── Health check (no auth — used by ALB) ─────────────────────────────────
  app.get('/health', (_req, res) => res.json({
    status:  'ok',
    service: 'medichain-api',
    ts:      Date.now(),
  }));

  // ── API routes ────────────────────────────────────────────────────────────
  app.use('/api/auth',          authRouter);
  app.use('/api/records',       recordsRouter);
  app.use('/api/access',        accessRouter);
  app.use('/api/appointments',  appointmentsRouter);
  app.use('/api/prescriptions', prescriptionsRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/doctors',       doctorsRouter);
  app.use('/api/admin',         adminRouter);
  app.use('/api/versions',      versionsRouter);
  app.use('/api/ai',            aiRouter);

  // ── 404 fallthrough ───────────────────────────────────────────────────────
  app.use((_req, res) => res.status(404).json({ ok: false, error: 'Route not found' }));

  // ── Global error handler (must be last) ──────────────────────────────────
  app.use(errorHandler);

  return app;
}
