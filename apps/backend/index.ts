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
import { asyncHandler } from './src/middleware/asyncHandler';
import { requireAuth } from './src/middleware/requireAuth';
import { createCsrfMiddleware } from './src/middleware/csrf';
import { errorHandler } from './src/middleware/errorHandler';
import { AppError } from './src/lib/errors';

dotenv.config();

let env: AppEnv;
try {
  env = loadEnv();
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

const app = express();

app.use(helmet());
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
};

for (const mount of PROTECTED_API_MOUNTS) {
  app.use(mount, requireAuth, protectedRouters[mount]);
}

app.use((_req, _res, next) => {
  next(new AppError('Not found', 404));
});

app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`server is running on port ${env.PORT}`);
});
