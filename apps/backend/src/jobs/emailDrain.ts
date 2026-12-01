import {
  listQueued,
  markFailed,
  markSent,
} from '../modules/email/emailOutbox.repo';
import {
  createEmailProvider,
  type EmailProvider,
} from '../modules/email/emailProvider';

export type DrainResult = {
  attempted: number;
  sent: number;
  failed: number;
};

/**
 * Send Queued outbox rows through the configured provider.
 */
export async function drainEmailOutbox(
  provider: EmailProvider = createEmailProvider(),
  limit = 50
): Promise<DrainResult> {
  const queued = await listQueued(limit);
  let sent = 0;
  let failed = 0;

  for (const row of queued) {
    const result = await provider.send({
      to: row.to_email,
      subject: row.subject,
      body: row.body,
    });
    if (result.ok) {
      await markSent(row.id);
      sent += 1;
    } else {
      await markFailed(row.id, result.error);
      failed += 1;
    }
  }

  return { attempted: queued.length, sent, failed };
}
