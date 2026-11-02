# Database schema

PostgreSQL schema for the CA Pre-Sales Tracker. Migrations live in `apps/backend/src/db/migrations/` and are applied by `npm run migrate` (`apps/backend/src/db/migrate.ts`). Applied files are recorded in `schema_migrations`.

Business rules referenced below are defined in `docs/BUSINESS_RULES.md`, `docs/API_CONTRACT.md`, and `docs/REMINDER_JOB.md`.

## schema_migrations

| Column | Purpose |
|---|---|
| `filename` | Migration file name (PK) |
| `applied_at` | When it was applied |

Supports idempotent migrate runs.

---

## users

Firm staff (consultants and admins).

| Column | Purpose / rule |
|---|---|
| `id` | UUID PK |
| `name`, `short_name` | Display names |
| `email`, `mobile` | Unique contact identifiers |
| `role` | `consultant` \| `admin` � access & escalation (GR visibility, partner alerts) |
| `designation`, `active`, `avatar_color` | Profile |
| `backup_user_id` | Leave cover � digest / reminders route to backup |
| `on_leave_from`, `on_leave_to` | Leave window |
| `password_hash` | Nullable until auth (B2) |
| `email_digest_enabled` | Morning digest email preference |
| `email_reminders_enabled` | Reminder email preference (escalations still sent) |
| `created_at`, `updated_at` | Audit timestamps |

---

## lead_sources / closed_reasons

Lookup tables replacing hard-coded CHECKs so Settings can add sources/reasons without DDL.

| Column | Purpose |
|---|---|
| `id` | Stable id (e.g. `src-1`) |
| `name` | Unique display value stored on leads |
| `active` | Soft-hide from pickers |
| `sort_order` | UI order |

---

## leads

Prospect / client opportunity. Status machine and mandatory next step (GR-01).

| Column | Purpose / rule |
|---|---|
| `id` | UUID PK |
| `company_name`, `contact_person` | Identity |
| `mobile` | Required; GR-06 / F02 duplicate key |
| `email`, `city` | **Nullable** � Quick Add treats email as optional; city has no required marker |
| `pan` | Optional; GR-06 / F02 |
| `source` | Free text aligned with `lead_sources.name` (no CHECK) |
| `referred_by`, `services`, `priority` | Qualification |
| `status` | Pipeline including Converted / Closed / Archived |
| `owner_id`, `created_by_id` | Ownership & access rules |
| `created_at`, `last_activity_at` | Stale-lead detection |
| `closed_reason`, `closed_note` | Close outcome (`closed_reason` TEXT) |
| `archive_revisit_date`, `archive_reason`, `previous_status` | Archive / reopen |
| `stale_notification_sent_at` | Stale alert once |
| `consecutive_no_answers` | Escalation signal |

**Indexes:** `owner_id`, `status`, `mobile`, `email`, `pan`.

---

## follow_ups

Scheduled next actions. **GR-01 / GR-08:** at most one `Pending` row per lead (`one_pending_follow_up_per_lead` partial unique index). History is never deleted (GR-03).

| Column | Purpose / rule |
|---|---|
| `id`, `lead_id` | Identity |
| `due_date`, `due_time` | Due / overdue / meeting reminder |
| `type`, `purpose` | What to do |
| `assigned_to_id`, `created_by_id` | Assignee vs owner (GR-02) |
| `status` | Pending / Done / Rescheduled / Missed / Cancelled |
| `outcome`, `outcome_note` | Completion |
| `completed_at`, `completed_by_id` | Who closed it |
| `snooze_count`, `next_follow_up_id` | Snooze limit & chain |

**Indexes:** `(assigned_to_id, status, due_date)`, `lead_id`.

---

## consultations

Logged meetings that can move a `New` lead to `Consultation` and set the next follow-up.

| Column | Purpose |
|---|---|
| `id`, `lead_id` | Belong to one lead |
| `conducted_by_id`, `conducted_by_name` | Who ran it |
| `date_time`, `mode` | When / Call\|Meeting\|Video |
| `attendees`, `requirements_captured`, `documents_received`, `notes` | Capture |
| `created_at` | Audit |

**Index:** `lead_id`.

---

## notes

Append-only comments on a lead (no update/delete in application code).

| Column | Purpose |
|---|---|
| `id`, `lead_id`, `author_id` | Who / which lead |
| `text` | Body |
| `created_at` | Order |

---

## activity_logs

Append-only audit trail (owner changes, imports, status changes, etc.).

| Column | Purpose |
|---|---|
| `id` | UUID |
| `entity_type`, `entity_id` | What changed |
| `lead_id` | Nullable link for lead-centric timeline |
| `actor_id`, `action`, `details` | Who / what |
| `old_value`, `new_value` | Diff |
| `created_at` | Order |

**Index:** `(lead_id, created_at)`.

---

## notifications

In-app alerts from the reminder job. **`dedupe_key` UNIQUE** prevents duplicate alerts for the same user/type/entity/date (see `docs/REMINDER_JOB.md`).

| Column | Purpose |
|---|---|
| `id`, `user_id`, `type`, `message` | Delivery |
| `lead_id`, `follow_up_id` | Context |
| `covering_for_user_id` | Leave cover |
| `dedupe_key` | Idempotency |
| `read_at`, `created_at` | Read state |

**Index:** `(user_id, read_at)`.

---

## email_outbox

Queued digest / reminder / escalation emails. App only inserts; a real sender can drain later.

| Column | Purpose |
|---|---|
| `to_user_id`, `to_email`, `subject`, `body` | Recipient |
| `status` | Queued / Sent / Failed |
| `related_type`, `related_id` | Link to notification / follow-up |
| `created_at`, `sent_at`, `error` | Delivery audit |

---

## settings

Single row (`id = 1`) JSONB matching front-end `AppSettings` (stale limits, escalation days, working days, reminder/quiet hours, visibility, probabilities, plus source/reason snapshots). Holidays are also stored in `holidays` for querying.

---

## holidays

| Column | Purpose |
|---|---|
| `date` | Unique calendar day |
| `name` | Label for non-working-day prompts |

Used with `workingDays` for escalation and scheduling.

---

## import_history

One row per finished Excel/CSV import (no unique on `file_hash + user_id`; hash is checked in app logic).

| Column | Purpose |
|---|---|
| `file_name`, `file_hash`, `user_id` | Who imported what |
| `imported`, `skipped`, `errored` | Counts |
| `created_at` | When |

---

## Rule ? table map (summary)

| Rule | Tables / constraints |
|---|---|
| GR-01 mandatory next step | `follow_ups` + `one_pending_follow_up_per_lead` |
| GR-02 assignee ? ownership | `leads.owner_id` vs `follow_ups.assigned_to_id` |
| GR-03 history kept | notes, activity_logs, follow_ups (no deletes) |
| GR-06 mobile/PAN | validated in domain; columns on `leads` |
| F02 duplicates | indexes on mobile/email/pan; app checks |
| Reminder idempotency | `notifications.dedupe_key` |
| Leave cover | `users.backup_user_id`, `notifications.covering_for_user_id` |
| Settings / working days | `settings`, `holidays` |
