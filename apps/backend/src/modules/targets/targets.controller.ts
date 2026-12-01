import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { AppError } from '../../lib/errors';
import { requireAdmin } from '../../middleware/requireAuth';
import { parseStrictBody } from '../../lib/requestSchemas';
import { listTargets, upsertTarget } from './targets.service';

export const targetsRouter = Router();

const upsertSchema = z
  .object({
    scope: z.enum(['firm', 'consultant']),
    userId: z.string().uuid().nullable().optional(),
    month: z.string().min(7),
    targetNewLeads: z.number().int().nonnegative(),
    targetWonCount: z.number().int().nonnegative(),
    targetWonValuePaise: z.number().int().nonnegative(),
  })
  .strict();

targetsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const month = typeof req.query.month === 'string' ? req.query.month : '';
    if (!month) throw new AppError('Query month=YYYY-MM is required.', 400);
    res.json({ targets: await listTargets(req.user, month) });
  })
);

targetsRouter.put(
  '/',
  requireAdmin,
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const body = parseStrictBody(upsertSchema, req.body, 'Invalid target payload.');
    const target = await upsertTarget(req.user, body);
    res.json({ target });
  })
);
