import { runReminderJob } from '@shared/domain';
import type { LeadStatus } from '@shared/types';
import { getEnv } from '../config/env';
import { changeLeadStatus } from '../lib/changeLeadStatus';
import { pool } from '../db/pool';
import { enqueueEmail } from '../modules/email/emailOutbox.repo';
import { insertNotifications, listRecentNotifications } from '../modules/notifications/notifications.repo';
import { drainEmailOutbox } from './emailDrain';
import {
  mapFollowUpRow,
  mapLeadRow,
  mapUserRow,
  mergeAppSettings,
} from './mappers';

export type ReminderJobResult = {
  ranAt: string;
  day: string;
  time: string;
  notificationsCreated: number;
  notificationsSkipped: number;
  emailsQueued: number;
  emailDrain: { attempted: number; sent: number; failed: number };
  reopenedLeads: number;
  staleMarked: number;
};

let running = false;

/**
 * Load firm data → pure runReminderJob → persist notifications + outbox → drain email.
 * Safe to call from cron or an admin HTTP trigger. Overlapping runs are skipped.
 */
export async function executeReminderJob(now = new Date()): Promise<ReminderJobResult> {
  if (running) {
    return {
      ranAt: now.toISOString(),
      day: now.toISOString().slice(0, 10),
      time: formatHm(now),
      notificationsCreated: 0,
      notificationsSkipped: 0,
      emailsQueued: 0,
      emailDrain: { attempted: 0, sent: 0, failed: 0 },
      reopenedLeads: 0,
      staleMarked: 0,
    };
  }

  running = true;
  try {
    // Use process local timezone (set TZ=Asia/Kolkata on the host for IST).
    const day = calendarDay(now);
    const time = formatHm(now);

    const [usersRes, leadsRes, fusRes, settingsRes, holidaysRes] = await Promise.all([
      pool.query(`SELECT * FROM users WHERE active = TRUE`),
      pool.query(`SELECT * FROM leads`),
      pool.query(`SELECT * FROM follow_ups`),
      pool.query(`SELECT data FROM settings WHERE id = 1`),
      // holidays PK is `date` (no separate id column) — use date as id
      pool.query(
        `SELECT date::text AS id, date::text, name FROM holidays ORDER BY date`
      ),
    ]);

    const users = usersRes.rows.map((r) => mapUserRow(r as Record<string, unknown>));
    const leads = leadsRes.rows.map((r) => mapLeadRow(r as Record<string, unknown>));
    const followUps = fusRes.rows.map((r) =>
      mapFollowUpRow(r as Record<string, unknown>)
    );
    const holidays = holidaysRes.rows.map((r) => ({
      id: String(r.id),
      date: String(r.date).slice(0, 10),
      name: String(r.name),
    }));
    const settings = mergeAppSettings(settingsRes.rows[0]?.data, holidays);
    const existing = await listRecentNotifications(21);

    const appBaseUrl = getEnv().CORS_ORIGIN;
    const result = runReminderJob(
      followUps,
      leads,
      day,
      users,
      settings,
      existing,
      time,
      appBaseUrl
    );

    const { inserted, skipped } = await insertNotifications(result.notifications, day);
    // Only mail for notifications that actually landed (stops digest re-spam when insert fails/dupes)
    const insertedIds = new Set(inserted.map((n) => n.id));
    const emails = result.emails.filter((email) => {
      if (!email.to || !email.userId) return false;
      return inserted.some(
        (n) =>
          insertedIds.has(n.id) &&
          n.userId === email.userId &&
          n.type === email.relatedType
      );
    });

    let emailsQueued = 0;
    for (const email of emails) {
      await enqueueEmail({
        toEmail: email.to,
        subject: email.subject,
        body: email.body,
        relatedType: email.relatedType,
        relatedId: email.relatedId,
        toUserId: email.userId || null,
      });
      emailsQueued += 1;
    }

    // Apply reopen + stale side-effects from the pure job.
    for (const leadId of result.reopenedLeadIds) {
      const status = (result.reopenedLeadStatuses[leadId] || 'New') as LeadStatus;
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const locked = await client.query(
          `SELECT status FROM leads WHERE id = $1 AND status = 'Archived' FOR UPDATE`,
          [leadId]
        );
        if (locked.rowCount === 0) {
          await client.query('ROLLBACK');
          continue;
        }
        // changed_by is nullable (system reopen has no interactive user UUID).
        await changeLeadStatus(client, leadId, status, null, {
          reason: 'archive_revisit',
        });
        await client.query(
          `UPDATE leads
           SET previous_status = NULL,
               archive_revisit_date = NULL,
               archive_reason = NULL,
               last_activity_at = NOW()
           WHERE id = $1`,
          [leadId]
        );
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      } finally {
        client.release();
      }
    }

    for (const leadId of result.staleLeadIdsNotified) {
      await pool.query(
        `UPDATE leads SET stale_notification_sent_at = NOW() WHERE id = $1`,
        [leadId]
      );
    }

    const emailDrain = await drainEmailOutbox();

    return {
      ranAt: now.toISOString(),
      day,
      time,
      notificationsCreated: inserted.length,
      notificationsSkipped: skipped,
      emailsQueued,
      emailDrain,
      reopenedLeads: result.reopenedLeadIds.length,
      staleMarked: result.staleLeadIdsNotified.length,
    };
  } finally {
    running = false;
  }
}

function calendarDay(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatHm(d: Date): string {
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}
