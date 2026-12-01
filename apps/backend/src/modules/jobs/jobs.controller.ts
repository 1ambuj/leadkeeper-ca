import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/asyncHandler';
import { requireAdmin } from '../../middleware/requireAuth';
import { validate } from '../../middleware/validate';
import { AppError } from '../../lib/errors';
import { executeReminderJob } from '../../jobs/reminderJob';
import { drainEmailOutbox } from '../../jobs/emailDrain';
import {
  createEmailProvider,
  getEmailProviderName,
} from '../email/emailProvider';
import { enqueueEmail } from '../email/emailOutbox.repo';
import { findUserById } from '../auth/auth.service';

/**
 * Ops endpoints for the reminder / email pipeline.
 * Mounted behind requireAuth at /api/jobs.
 */
export const jobsRouter = Router();

const testEmailSchema = z
  .object({
    to: z.string().email().optional(),
  })
  .default({});

jobsRouter.post(
  '/reminder',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const result = await executeReminderJob();
    res.json({ ok: true, result });
  })
);

jobsRouter.post(
  '/email-drain',
  requireAdmin,
  asyncHandler(async (_req, res) => {
    const result = await drainEmailOutbox();
    res.json({
      ok: true,
      provider: getEmailProviderName(),
      result,
    });
  })
);

/**
 * Manual test: queue + immediately send one email (admin only).
 * Body optional: { "to": "you@example.com" } — defaults to the admin's login email.
 */
jobsRouter.post(
  '/email-test',
  requireAdmin,
  validate(testEmailSchema, 'body'),
  asyncHandler(async (req, res) => {
    if (!req.user) throw new AppError('Authentication required', 401);

    const body = req.body as z.infer<typeof testEmailSchema>;
    let to = body.to?.trim();
    if (!to) {
      const me = await findUserById(req.user.id);
      to = me?.email;
    }
    if (!to) throw new AppError('No destination email available', 400);

    const providerName = getEmailProviderName();
    const subject = '[SSA Pre-Sales Tracker] Email delivery check';
    const bodyText = [
      `Hello ${req.user.name.split(' ')[0] || 'there'},`,
      '',
      'This is a controlled delivery check from your firm pre-sales tracker.',
      '',
      'What this confirms',
      '• SMTP / provider credentials are valid',
      '• Messages can reach your inbox',
      '• Reminder and digest mail can be delivered on the same path',
      '',
      `Provider: ${providerName}`,
      `Sent at: ${new Date().toISOString()}`,
      '',
      '—',
      'SSA Pre-Sales Tracker · automated systems message',
      'This is not a client lead reminder. No action is required.',
    ].join('\n');

    const outboxId = await enqueueEmail({
      toEmail: to,
      subject,
      body: bodyText,
      relatedType: 'email_test',
      relatedId: req.user.id,
      toUserId: req.user.id,
    });

    const provider = createEmailProvider();
    const sendResult = await provider.send({ to, subject, body: bodyText });
    const drain = await drainEmailOutbox(provider, 20);

    res.json({
      ok: sendResult.ok,
      provider: providerName,
      to,
      outboxId,
      sendResult,
      drain,
    });
  })
);
