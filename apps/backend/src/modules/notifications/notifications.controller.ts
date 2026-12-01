import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { validate } from '../../middleware/validate';
import { AppError } from '../../lib/errors';
import {
  createNotification,
  deleteByFollowUpId,
  deleteByLeadId,
  dismissNotification,
  listNotificationsForViewer,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications.service';

const createSchema = z.object({
  userId: z.string().uuid(),
  type: z.string().min(1),
  title: z.string().min(1),
  message: z.string().min(1),
  leadId: z.string().uuid().optional(),
  followUpId: z.string().uuid().optional(),
});

export const notificationsRouter = Router();

notificationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const notifications = await listNotificationsForViewer({
      userId: req.user.id,
      role: req.user.role,
    });
    res.json({ notifications });
  })
);

notificationsRouter.post(
  '/read-all',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const result = await markAllNotificationsRead({ userId: req.user.id });
    res.json({ ok: true, ...result });
  })
);

notificationsRouter.post(
  '/:id/read',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const notification = await markNotificationRead({
      id: String(req.params.id),
      userId: req.user.id,
      role: req.user.role,
    });
    res.json({ notification });
  })
);

notificationsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    await dismissNotification({
      id: String(req.params.id),
      userId: req.user.id,
      role: req.user.role,
    });
    res.json({ ok: true });
  })
);

notificationsRouter.post(
  '/',
  validate(createSchema, 'body'),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const body = req.body as z.infer<typeof createSchema>;
    if (body.userId !== req.user.id && req.user.role !== 'admin') {
      throw new AppError('Forbidden', 403);
    }
    const notification = await createNotification({
      userId: body.userId,
      type: body.type as never,
      title: body.title,
      message: body.message,
      leadId: body.leadId,
      followUpId: body.followUpId,
    });
    res.status(201).json({ notification });
  })
);

notificationsRouter.delete(
  '/',
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);
    const followUpId =
      typeof req.query.followUpId === 'string' ? req.query.followUpId : undefined;
    const leadId =
      typeof req.query.leadId === 'string' ? req.query.leadId : undefined;

    if (followUpId) {
      const deleted = await deleteByFollowUpId(followUpId);
      res.json({ ok: true, deleted });
      return;
    }
    if (leadId) {
      const deleted = await deleteByLeadId(leadId);
      res.json({ ok: true, deleted });
      return;
    }
    throw new AppError('Provide followUpId or leadId query', 400);
  })
);
