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
| `estimated_fee_paise` | Nullable pipeline fee estimate (BIGINT paise) |
| `expected_close_date` | Nullable expected close date |
| `statutory_deadline` | Nullable statutory / notice deadline |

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

## firms

Practice / tenant. Seeded default row `SSA` (`00000000-0000-4000-8000-0000000000f1`). New pricing tables reference `firm_id`; existing tables are unchanged in this step.

| Column | Purpose / rule |
|---|---|
| `id`, `name`, `short_name` | Identity (`short_name` unique) |
| `active`, `created_at` | Soft-disable |

---

## services

Sellable catalogue (GST, audit, notice, etc.).

| Column | Purpose / rule |
|---|---|
| `firm_id` | Tenant |
| `name`, `family` | Recurring / Annual / One-time / Notice / Advisory |
| `billing_type` | One-time / Monthly / Yearly |
| `unit` | Display unit (e.g. month, engagement) |
| `gst_rate_percent` | GST on professional fee for lines |
| `requires_acceptance_check`, `active` | Workflow / soft-hide |

---

## service_prices

Append-only price book. Money is **BIGINT paise** (never float). `CHECK minimum_paise > 0 AND minimum_paise <= standard_paise`. Unique `(service_id, effective_from)`. Triggers block `UPDATE` / `DELETE`. Domain: `getEffectivePrice` picks the latest row with `effective_from <= onDate`.

| Column | Purpose / rule |
|---|---|
| `standard_paise`, `minimum_paise` | List price and floor |
| `effective_from` | When this row becomes active |
| `created_by` | Who published the price |

**Indexes:** FKs; `(service_id, effective_from)`.

---

## proposals

One commercial proposal per opportunity (lead), versioned.

| Column | Purpose / rule |
|---|---|
| `firm_id`, `lead_id` | Tenant + opportunity |
| `current_version_no`, `status` | Pointer to active version |
| `created_by`, `created_at` | Audit |

---

## proposal_versions

Immutable body after leaving `Draft` (trigger allows only status / sent / accepted field changes). Partial unique index: at most one `Accepted` version per proposal. Statuses: Draft, Pending approval, Sent, Negotiating, Accepted, Rejected, Expired, Superseded. Totals stored as paise; `snapshot` freezes catalogue text at send time.

---

## proposal_items

Lines on a version. Discount is not a column — it is `unit_standard_paise − unit_quoted_paise`. `CHECK`: if `unit_quoted_paise < unit_minimum_paise`, reason code required and comment ≥ 20 chars. Domain: `computeLine` (qty × quoted, GST half-up per line) and `computeProposalTotals` (sum of rounded lines). Items cannot change when version status ≠ Draft.

---

## price_approvals

Below-minimum / exception workflow on a version (`Pending` / `Approved` / `Rejected`).

---

## proposal_events

Append-only audit trail of proposal actions (`UPDATE`/`DELETE` blocked by trigger).

---

## lead_stage_history

Append-only status transitions for a lead. Table only in this step — app does not write yet.

---

## Rule → table map (summary)

| Rule | Tables / constraints |
|---|---|
| GR-01 mandatory next step | `follow_ups` + `one_pending_follow_up_per_lead` |
| GR-02 assignee → ownership | `leads.owner_id` vs `follow_ups.assigned_to_id` |
| GR-03 history kept | notes, activity_logs, follow_ups (no deletes) |
| GR-06 mobile/PAN | validated in domain; columns on `leads` |
| F02 duplicates | indexes on mobile/email/pan; app checks |
| Reminder idempotency | `notifications.dedupe_key` |
| Leave cover | `users.backup_user_id`, `notifications.covering_for_user_id` |
| Settings / working days | `settings`, `holidays` |
| Price book append-only | `service_prices` triggers |
| Below-minimum quote | `proposal_items` CHECK + `pricingRules.validateBelowMinimumReason` |
| One accepted proposal version | `uq_proposal_versions_one_accepted` |
| Locked sent versions | `proposal_versions` / `proposal_items` triggers |
| Money in paise | all `*_paise` BIGINT columns; `formatRupees` / `computeLine` |
