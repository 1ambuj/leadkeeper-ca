import express from 'express';
import dotenv from 'dotenv';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { pool } from './src/db/pool';
import { usersRouter } from './src/modules/users/users.controller';
import { leadsRouter } from './src/modules/leads/leads.controller';
import { followUpsRouter } from './src/modules/followUps/followUps.controller';
import { consultationsRouter } from './src/modules/consultations/consultations.controller';
import { authRouter } from './src/modules/auth/auth.controller';
import { asyncHandler } from './src/middleware/asyncHandler';
import { errorHandler } from './src/middleware/errorHandler';
import { AppError } from './src/lib/errors';

dotenv.config();

const app = express();
const port = Number(process.env.PORT) || 4000;
const corsOrigin = process.env.CORS_ORIGIN || 'http://localhost:3000';

app.use(helmet());
app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());

app.get(
  '/health',
  asyncHandler(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  })
);

app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/leads/:leadId/consultations', consultationsRouter);
app.use('/api/leads', leadsRouter);
app.use('/api/follow-ups', followUpsRouter);

app.use((_req, _res, next) => {
  next(new AppError('Not found', 404));
});

app.use(errorHandler);

app.listen(port, () => {
  console.log(`server is running on port ${port}`);
});
