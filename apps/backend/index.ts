import express, { type Router } from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { loadEnv, type AppEnv } from './src/config/env';
import { pool } from './src/db/pool';
import { PROTECTED_API_MOUNTS, type ProtectedApiMount } from './src/apiMounts';
import { usersRouter } from './src/modules/users/users.controller';
import { leadsRouter } from './src/modules/leads/leads.controller';
import { followUpsRouter } from './src/modules/followUps/followUps.controller';
import { consultationsRouter } from './src/modules/consultations/consultations.controller';
import { authRouter } from './src/modules/auth/auth.controller';
import { jobsRouter } from './src/modules/jobs/jobs.controller';
import { notificationsRouter } from './src/modules/notifications/notifications.controller';
import { settingsRouter } from './src/modules/settings/settings.controller';
import { notesRouter } from './src/modules/notes/notes.controller';
import { activityLogsRouter } from './src/modules/activityLogs/activityLogs.controller';
import { emailOutboxRouter } from './src/modules/emailOutbox/emailOutbox.controller';
import { importHistoryRouter } from './src/modules/importHistory/importHistory.controller';
import { servicesRouter } from './src/modules/services/services.controller';
import { targetsRouter } from './src/modules/targets/targets.controller';
import { dashboardRouter } from './src/modules/dashboard/dashboard.controller';
import { asyncHandler } from './src/middleware/asyncHandler';
import { requireAuth } from './src/middleware/requireAuth';
import { createCsrfMiddleware } from './src/middleware/csrf';
import { errorHandler } from './src/middleware/errorHandler';
import { AppError } from './src/lib/errors';
import { startReminderScheduler } from './src/jobs/scheduler';

dotenv.config();

let env: AppEnv;
try {
  env = loadEnv();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

const app = express();

app.set('trust proxy', 1);
app.use(
  helmet({
    // Browser may call the API cross-origin during local/prod debugging.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: env.CORS_ORIGIN,
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-Requested-With'],
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use(createCsrfMiddleware(env.CORS_ORIGIN));

app.get(
  '/health',
  asyncHandler(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  })
);

/** Login stays public; /me uses requireAuth on the route itself. */
app.use('/api/auth', authRouter);

const protectedRouters: Record<ProtectedApiMount, Router> = {
  '/api/users': usersRouter,
  '/api/leads/:leadId/consultations': consultationsRouter,
  '/api/leads': leadsRouter,
  '/api/follow-ups': followUpsRouter,
  '/api/jobs': jobsRouter,
  '/api/notifications': notificationsRouter,
  '/api/settings': settingsRouter,
  '/api/notes': notesRouter,
  '/api/activity-logs': activityLogsRouter,
  '/api/email-outbox': emailOutboxRouter,
  '/api/import-history': importHistoryRouter,
  '/api/services': servicesRouter,
  '/api/targets': targetsRouter,
  '/api/dashboard': dashboardRouter,
};

for (const mount of PROTECTED_API_MOUNTS) {
  app.use(mount, requireAuth, protectedRouters[mount]);
}

app.use((_req, _res, next) => {
  next(new AppError('Not found', 404));
});

app.use(errorHandler);

export default app;

if (process.env.VERCEL) {
  startReminderScheduler();
} else {
  app.listen(env.PORT, () => {
    console.log(`server is running on port ${env.PORT}`);
    startReminderScheduler();
  });
}
