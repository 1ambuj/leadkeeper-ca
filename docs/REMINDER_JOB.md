# Reminder job

`runReminderJob` in `packages/shared/domain/escalationRules.ts` is the one function that decides what to notify. It does not read the clock or the database. The caller passes the current moment and the current records.

## Inputs

- `followUps` and `leads`: the records to inspect
- `currentDateStr`: the date to treat as today (`YYYY-MM-DD`)
- `users`: people, leave dates, backup, role, and email preferences
- `settings`: digest time, meeting reminder minutes, quiet hours, working days, holidays, stale limits, escalation days, and visibility
- `existingNotifications`: alerts already stored, used so the same alert is not created again
- `currentTimeStr`: the time to treat as now (`HH:mm`)

## Outputs

- `notifications`: new in-app alerts for this run
- `emails`: outbox rows to write with `emailService.send`. Escalation emails are included even when the user turned other email off
- `reopenedLeadIds` and `reopenedLeadStatuses`: archived leads whose revisit date has arrived
- `staleLeadIdsNotified`: leads that should record `staleNotificationSentAt`
- `noNextStepLeadIds`: open leads that still have no pending follow-up

The notifications cover the morning digest, due-today reminders, meeting reminders, overdue repeats, owner and admin escalations, stale-lead alerts, archive-revisit alerts, and no-next-step alerts.

## How often to run it

On a server, run it every 5 minutes. Five minutes is short enough to catch a meeting reminder that is due one hour before the meeting, and long enough that a second run in the same minute does not matter.

The Simulate time control in the header calls this same function with the chosen date and time, then shows how many notifications and emails that run created.

### Backend (production path)

The API process runs an in-process scheduler (`apps/backend/src/jobs/scheduler.ts`) that:

1. Loads users, leads, follow-ups, settings, holidays from Postgres
2. Calls `runReminderJob` (shared pure rules)
3. Inserts in-app rows into `notifications` (idempotent `dedupe_key`)
4. Enqueues `email_outbox` then drains via `EMAIL_PROVIDER` (`console` today; SMTP/Resend later)

Manual admin trigger (cookie + CSRF + admin role):

- `POST /api/jobs/reminder`
- `POST /api/jobs/email-drain`

### In-app bell API

Authenticated routes under `/api/notifications` (cookie + CSRF):

- `GET /api/notifications` — consultant: own rows; admin: all recent
- `POST /api/notifications/:id/read` — mark one read
- `POST /api/notifications/read-all` — mark mine read
- `DELETE /api/notifications/:id` — dismiss
- `POST /api/notifications` — create (assign / transfer alerts)
- `DELETE /api/notifications?followUpId=` / `?leadId=` — GR-08 cleanup

The web bell loads from this API and refreshes about every 60 seconds.

Env: `REMINDER_JOB_ENABLED`, `REMINDER_JOB_INTERVAL_MS`, `EMAIL_PROVIDER`, host `TZ` (e.g. `Asia/Kolkata`).

### Real email (manual setup)

1. In `apps/backend/.env` set either:
   - `EMAIL_PROVIDER=smtp` + `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `EMAIL_FROM`
   - or `EMAIL_PROVIDER=resend` + `RESEND_API_KEY` + `EMAIL_FROM`
2. Restart the API.
3. As admin (cookie + CSRF), call:
   - `POST /api/jobs/email-test` with optional `{ "to": "you@example.com" }`
   - or `POST /api/jobs/reminder` then `POST /api/jobs/email-drain`

Outbox rows move `Queued` → `Sent` / `Failed`. Default `EMAIL_PROVIDER=console` only logs (no inbox).

**Not used:** Socket.io / Firebase realtime. Delivery is cron + outbox (correct for subscription CA SaaS). For 24h admin escalate, set Settings `escalationDays.adminEscalationDays` to `1`. For ~2h-before meeting reminder, set `reminderTimes.meetingReminderMinutes` to `120`.

## Idempotency

A second call with the same date, time, records, and the notifications returned by the first call returns no new notifications and no new emails. The match is user + type + follow-up or lead + date. A morning digest is one per user per date. A meeting reminder is one per follow-up per date.

Quiet hours (default 20:00?08:00) drop non-urgent reminders from the output. They are created on the next run after quiet hours end. Escalations are not dropped.
