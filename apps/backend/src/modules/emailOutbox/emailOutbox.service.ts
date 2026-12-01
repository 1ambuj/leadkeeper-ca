import type { EmailOutboxRecord } from "@shared/types";
import { mapEmailOutboxRow } from "../../jobs/mappers";
import { enqueueEmail, listQueued } from "../email/emailOutbox.repo";
import { pool } from "../../db/pool";

export async function listOutbox(limit = 200): Promise<EmailOutboxRecord[]> {
  const result = await pool.query(
    `SELECT * FROM email_outbox ORDER BY created_at DESC LIMIT $1`,
    [limit]
  );
  return result.rows.map((row) => mapEmailOutboxRow(row as Record<string, unknown>));
}

export async function enqueueOutboxEmail(input: {
  to: string;
  subject: string;
  body: string;
  relatedType: string;
  relatedId: string;
  userId?: string;
}): Promise<EmailOutboxRecord> {
  const id = await enqueueEmail({
    toEmail: input.to,
    subject: input.subject,
    body: input.body,
    relatedType: input.relatedType,
    relatedId: input.relatedId,
    toUserId: input.userId || null,
  });
  const result = await pool.query(`SELECT * FROM email_outbox WHERE id = $1`, [id]);
  return mapEmailOutboxRow(result.rows[0] as Record<string, unknown>);
}

export async function listQueuedOutbox(limit = 50): Promise<EmailOutboxRecord[]> {
  const rows = await listQueued(limit);
  return rows.map((row) => mapEmailOutboxRow(row as unknown as Record<string, unknown>));
}
