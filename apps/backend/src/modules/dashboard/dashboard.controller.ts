import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { AppError } from '../../lib/errors';
import { getDashboard } from './dashboard.service';

export const dashboardRouter = Router();

const querySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    consultantId: z.string().uuid().optional(),
    asOf: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict();

dashboardRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const parsed = querySchema.safeParse(req.query);
    if (!parsed.success) {
      throw new AppError(
        'Invalid query. Required: from, to as YYYY-MM-DD (optional consultantId, asOf).',
        400
      );
    }
    const dashboard = await getDashboard(req.user, parsed.data);
    res.json(dashboard);
  })
);
