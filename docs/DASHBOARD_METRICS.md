# Dashboard metrics (D2)

`GET /api/dashboard?from=YYYY-MM-DD&to=YYYY-MM-DD&consultantId=&asOf=`

- **Actor** always comes from the session. Consultants only see their own numbers; a foreign `consultantId` returns **403**.
- **asOf** defaults to today (IST). Honoured only when `NODE_ENV` is not `production`.
- Period length is at most **366** days. Calendar membership uses **Asia/Kolkata** dates.
- Money is integer **paise**. Empty denominators return **null** (never 100%, NaN, or Infinity).

## Sections

1. **newLeads** — Leads with `created_at` IST date in `[from,to]`. `target` from `targets` (firm row, or consultant row when scoped). `pace = round_half_up(target × elapsedDays / daysInPeriod)`; null if no target.

2. **won** — Distinct leads with a `lead_stage_history` row `to_status = Converted` whose `changed_at` IST date is in the period. `value` sums `estimated_fee_paise` (missing fee counts as 0 and increments `missingFeeCount`). Targets: `target_won_count` / `target_won_value_paise`.

3. **forecast** — Open leads (not Closed / Archived / Converted) with `expected_close_date` in the period and a fee: `round_half_up(fee × priorityProbability / 100)` per lead, then sum. **unscheduledPaise**: open leads with a fee but no expected close date (excluded from forecast).

4. **pipelineCoverage** — `openPipelineFee / (targetWonValue − wonValueSoFar)`. Null if the remainder is ≤ 0 or target is missing.

5. **onTimeFollowUps** — Follow-ups on visible leads with `due_date` in the period and `due_date ≤ asOf`. Numerator: `Done` with `completed_at ≤` end of due date IST (23:59:59.999). Denominator: Done + Pending/Missed/Rescheduled past-due in that set. Cancelled excluded. Empty denominator → null.

6. **firstResponse** — For leads created in the period: hours from `created_at` to the earlier of first completed follow-up (`completed_at`) or first consultation (`created_at`). Returns median hours, `firstResponseLimitHours`, and **breaches** (responded over the limit, or still unanswered past the limit).

7. **needsAttention** — One row per lead per matching rule (top 10 after sort). Critical: statutory deadline within 7 days (inclusive of day 7). High: follow-up overdue ≥ 3 days; open with no pending follow-up; first-response breach. Warning: stale beyond priority SLA from settings. Sort: severity → earliest deadline → largest fee. Also severity counts + total.

8. **weekly** — Per Monday-start IST week overlapping the period: forecast (expected close that week) and won (converted that week).

9. **funnel** — Cohort = leads created in the period. For stages New → Consultation → Proposal pending → Proposal sent → Contract pending → Converted: count that reached the stage in history, conversion % vs previous stage, average days in stage from completed stays (backfilled history is approximate).

10. **discipline** — Per active consultant, plus admins who own leads (consultants see only their own row): open leads, follow-ups due in period, on-time %, overdue now, leads with no next step, on-leave flag.

11. **sources / referrers** — Cohort created in period: lead count, converted-in-period count, conversion %, won value. Referrers grouped by `referred_by`.

12. **lostReasons** — Leads with history move to Closed in the period: count and fee by `closed_reason`.

13. **dataQuality** — Open leads with no fee; open leads with no expected close date; plus won-missing-fee flags.
