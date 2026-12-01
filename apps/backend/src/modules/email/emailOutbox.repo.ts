import { pool } from '../../db/pool';

export type OutboxRow = {
  id: string;
  to_email: string;
  subject: string;
  body: string;
  status: 'Queued' | 'Sent' | 'Failed';
  related_type: string;
  related_id: string;
  to_user_id: string | null;
  created_at: Date;
  sent_at: Date | null;
  error: string | null;
};

export async function enqueueEmail(input: {
  toEmail: string;
  subject: string;
  body: string;
  relatedType: string;
  relatedId: string;
  toUserId?: string | null;
}): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO email_outbox (
       to_user_id, to_email, subject, body, status, related_type, related_id
     ) VALUES ($1, $2, $3, $4, 'Queued', $5, $6)
     RETURNING id`,
    [
      input.toUserId ?? null,
      input.toEmail,
      input.subject,
      input.body,
      input.relatedType,
      input.relatedId || '',
    ]
  );
  return result.rows[0].id;
}

export async function listQueued(limit = 50): Promise<OutboxRow[]> {
  const result = await pool.query<OutboxRow>(
    `SELECT * FROM email_outbox
     WHERE status = 'Queued'
     ORDER BY created_at ASC
     LIMIT $1`,
    [limit]
  );
  return result.rows;
}

export async function markSent(id: string): Promise<void> {
  await pool.query(
    `UPDATE email_outbox
     SET status = 'Sent', sent_at = NOW(), error = NULL
     WHERE id = $1`,
    [id]
  );
}

export async function markFailed(id: string, error: string): Promise<void> {
  await pool.query(
    `UPDATE email_outbox
     SET status = 'Failed', error = $2
     WHERE id = $1`,
    [id, error.slice(0, 2000)]
  );
}
