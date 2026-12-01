import { pool } from '../../db/pool';
import type { Notification } from '@shared/types';
import { buildDedupeKey, mapNotificationRow } from '../../jobs/mappers';

export async function listRecentNotifications(days = 14): Promise<Notification[]> {
  const result = await pool.query(
    `SELECT * FROM notifications
     WHERE created_at >= NOW() - ($1::text || ' days')::interval
     ORDER BY created_at DESC`,
    [String(days)]
  );
  return result.rows.map((row) => mapNotificationRow(row as Record<string, unknown>));
}

/**
 * Insert notifications; skip rows that collide on dedupe_key (idempotent).
 * Returns the successfully inserted rows so email enqueue can stay in sync.
 */
export async function insertNotifications(
  items: Notification[],
  day: string
): Promise<{ inserted: Notification[]; skipped: number }> {
  const inserted: Notification[] = [];
  let skipped = 0;

  for (const item of items) {
    // Skip non-UUID recipients (e.g. legacy "system" id) — FK requires users.id
    if (!isUuid(item.userId)) {
      skipped += 1;
      continue;
    }
    // Non-UUID leadId (legacy sentinel like "today") would throw on ::uuid — treat as null
    const leadId = item.leadId && isUuid(item.leadId) ? item.leadId : '';
    const dedupeKey =
      item.type === 'morning_digest'
        ? `${day}|${item.type}|${item.userId}|none`
        : buildDedupeKey({ ...item, leadId }, day);
    const message = item.title
      ? `${item.title}\n\n${item.message}`
      : item.message;

    try {
      const result = await pool.query(
        `INSERT INTO notifications (
           id, user_id, type, message, lead_id, follow_up_id, dedupe_key, created_at
         ) VALUES (
           $1::uuid, $2::uuid, $3, $4,
           NULLIF($5, '')::uuid, NULLIF($6, '')::uuid,
           $7, $8::timestamptz
         )
         ON CONFLICT (dedupe_key) DO NOTHING
         RETURNING id`,
        [
          item.id,
          item.userId,
          item.type,
          message,
          leadId,
          item.followUpId || '',
          dedupeKey,
          item.createdAt,
        ]
      );
      if (result.rowCount && result.rowCount > 0) inserted.push(item);
      else skipped += 1;
    } catch {
      skipped += 1;
    }
  }

  return { inserted, skipped };
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}
