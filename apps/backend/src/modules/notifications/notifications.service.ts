import { pool } from '../../db/pool';
import { AppError } from '../../lib/errors';
import type { Notification, NotificationType } from '@shared/types';
import { mapNotificationRow } from '../../jobs/mappers';
import { buildDedupeKey } from '../../jobs/mappers';

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

function mapJoinedRow(row: Record<string, unknown>): Notification {
  const base = mapNotificationRow(row);
  const leadName = row.lead_name ? String(row.lead_name) : base.leadName;
  const severity =
    row.type === 'overdue_7d_admin' || row.type === 'no_next_step'
      ? 'urgent'
      : row.type === 'overdue_3d_owner' ||
          row.type === 'overdue_1d' ||
          row.type === 'stale_lead' ||
          row.type === 'revisit_reached'
        ? 'warning'
        : 'info';
  return { ...base, leadName, severity };
}

/**
 * Consultants: own rows only. Admins: all (bell / ops overview).
 */
export async function listNotificationsForViewer(input: {
  userId: string;
  role: 'admin' | 'consultant';
  limit?: number;
}): Promise<Notification[]> {
  const limit = Math.min(Math.max(input.limit ?? 100, 1), 300);

  const result =
    input.role === 'admin'
      ? await pool.query(
          `SELECT n.*, l.company_name AS lead_name
           FROM notifications n
           LEFT JOIN leads l ON l.id = n.lead_id
           ORDER BY n.created_at DESC
           LIMIT $1`,
          [limit]
        )
      : await pool.query(
          `SELECT n.*, l.company_name AS lead_name
           FROM notifications n
           LEFT JOIN leads l ON l.id = n.lead_id
           WHERE n.user_id = $1
           ORDER BY n.created_at DESC
           LIMIT $2`,
          [input.userId, limit]
        );

  return result.rows.map((row) => mapJoinedRow(row as Record<string, unknown>));
}

export async function markNotificationRead(input: {
  id: string;
  userId: string;
  role: 'admin' | 'consultant';
}): Promise<Notification> {
  if (!isUuid(input.id)) throw new AppError('Notification not found', 404);

  const ownerFilter = input.role === 'admin' ? '' : 'AND user_id = $2';
  const params =
    input.role === 'admin' ? [input.id] : [input.id, input.userId];

  const result = await pool.query(
    `UPDATE notifications
     SET read_at = COALESCE(read_at, NOW())
     WHERE id = $1 ${ownerFilter}
     RETURNING *`,
    params
  );
  if (!result.rows[0]) throw new AppError('Notification not found', 404);

  const joined = await pool.query(
    `SELECT n.*, l.company_name AS lead_name
     FROM notifications n
     LEFT JOIN leads l ON l.id = n.lead_id
     WHERE n.id = $1`,
    [input.id]
  );
  return mapJoinedRow(joined.rows[0] as Record<string, unknown>);
}

export async function markAllNotificationsRead(input: {
  userId: string;
}): Promise<{ updated: number }> {
  const result = await pool.query(
    `UPDATE notifications
     SET read_at = NOW()
     WHERE user_id = $1 AND read_at IS NULL`,
    [input.userId]
  );
  return { updated: result.rowCount ?? 0 };
}

export async function dismissNotification(input: {
  id: string;
  userId: string;
  role: 'admin' | 'consultant';
}): Promise<void> {
  if (!isUuid(input.id)) throw new AppError('Notification not found', 404);
  const ownerFilter = input.role === 'admin' ? '' : 'AND user_id = $2';
  const params =
    input.role === 'admin' ? [input.id] : [input.id, input.userId];
  const result = await pool.query(
    `DELETE FROM notifications WHERE id = $1 ${ownerFilter}`,
    params
  );
  if (!result.rowCount) throw new AppError('Notification not found', 404);
}

export async function createNotification(input: {
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  leadId?: string;
  followUpId?: string;
}): Promise<Notification> {
  if (!isUuid(input.userId)) throw new AppError('Invalid user', 400);
  if (input.leadId && !isUuid(input.leadId)) {
    throw new AppError('Invalid lead', 400);
  }
  if (input.followUpId && !isUuid(input.followUpId)) {
    throw new AppError('Invalid follow-up', 400);
  }

  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const day = createdAt.slice(0, 10);
  const dedupeKey = buildDedupeKey(
    {
      userId: input.userId,
      type: input.type,
      followUpId: input.followUpId,
      leadId: input.leadId || '',
      createdAt,
    },
    day
  );
  const message = `${input.title}\n\n${input.message}`;

  const result = await pool.query(
    `INSERT INTO notifications (
       id, user_id, type, message, lead_id, follow_up_id, dedupe_key, created_at
     ) VALUES (
       $1, $2, $3, $4,
       NULLIF($5, '')::uuid, NULLIF($6, '')::uuid,
       $7, $8::timestamptz
     )
     ON CONFLICT (dedupe_key) DO UPDATE SET message = EXCLUDED.message
     RETURNING *`,
    [
      id,
      input.userId,
      input.type,
      message,
      input.leadId || '',
      input.followUpId || '',
      dedupeKey,
      createdAt,
    ]
  );

  const joined = await pool.query(
    `SELECT n.*, l.company_name AS lead_name
     FROM notifications n
     LEFT JOIN leads l ON l.id = n.lead_id
     WHERE n.id = $1`,
    [result.rows[0].id]
  );
  return mapJoinedRow(joined.rows[0] as Record<string, unknown>);
}

export async function deleteByFollowUpId(followUpId: string): Promise<number> {
  if (!isUuid(followUpId)) return 0;
  const result = await pool.query(
    `DELETE FROM notifications WHERE follow_up_id = $1`,
    [followUpId]
  );
  return result.rowCount ?? 0;
}

export async function deleteByLeadId(leadId: string): Promise<number> {
  if (!isUuid(leadId)) return 0;
  const result = await pool.query(
    `DELETE FROM notifications WHERE lead_id = $1`,
    [leadId]
  );
  return result.rowCount ?? 0;
}
