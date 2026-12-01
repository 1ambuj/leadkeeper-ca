/**
 * Pure dashboard metric computations. See docs/DASHBOARD_METRICS.md.
 * All money is integer paise. Empty denominators → null (never 100 / NaN / Infinity).
 */

import type {
  AppSettings,
  DashboardAttentionItem,
  DashboardDisciplineRow,
  DashboardFunnelStage,
  DashboardLostReasonRow,
  DashboardReferrerRow,
  DashboardResponse,
  DashboardSourceRow,
  DashboardWeeklyBucket,
  LeadStatus,
  Priority,
  Target,
  UserRole,
} from '../types';
import {
  addCalendarDays,
  daysInclusive,
  elapsedDaysInPeriod,
  endOfIstDayUtc,
  instantInPeriod,
  istYmdFromInstant,
  isYmdInRange,
  listIstWeeksInPeriod,
} from '../utils/istPeriod';

export const FUNNEL_STAGES: LeadStatus[] = [
  'New',
  'Consultation',
  'Proposal pending',
  'Proposal sent',
  'Contract pending',
  'Converted',
];

const OPEN_STATUSES = new Set<LeadStatus>([
  'New',
  'Consultation',
  'Proposal pending',
  'Proposal sent',
  'Contract pending',
]);

export type DashboardLeadRow = {
  id: string;
  companyName: string;
  source: string;
  referredBy?: string | null;
  priority: Priority;
  status: LeadStatus;
  ownerId: string;
  createdAt: string;
  lastActivityAt: string;
  estimatedFeePaise?: number | null;
  expectedCloseDate?: string | null;
  statutoryDeadline?: string | null;
  closedReason?: string | null;
};

export type DashboardFollowUpRow = {
  id: string;
  leadId: string;
  dueDate: string;
  status: 'Pending' | 'Done' | 'Rescheduled' | 'Missed' | 'Cancelled';
  assignedToId: string;
  completedAt?: string | null;
};

export type DashboardConsultationRow = {
  id: string;
  leadId: string;
  createdAt: string;
};

export type DashboardStageHistoryRow = {
  leadId: string;
  fromStatus: string | null;
  toStatus: string;
  changedAt: string;
  backfilled?: boolean;
};

export type DashboardUserRow = {
  id: string;
  name: string;
  role: UserRole;
  active: boolean;
  onLeaveFrom?: string | null;
  onLeaveTo?: string | null;
};

export type DashboardComputeInput = {
  from: string;
  to: string;
  asOf: string;
  firmWide: boolean;
  consultantId: string | null;
  settings: Pick<
    AppSettings,
    'priorityProbabilities' | 'staleLimits' | 'firstResponseLimitHours'
  >;
  leads: DashboardLeadRow[];
  followUps: DashboardFollowUpRow[];
  consultations: DashboardConsultationRow[];
  stageHistory: DashboardStageHistoryRow[];
  targets: Target[];
  users: DashboardUserRow[];
};

function roundHalfUp(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.floor(n + 0.5);
}

function safePct(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return roundHalfUp((numerator / denominator) * 100);
}

function safeRatio(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator)) return null;
  return numerator / denominator;
}

function median(nums: number[]): number | null {
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function isOpen(status: LeadStatus): boolean {
  return OPEN_STATUSES.has(status);
}

function hoursBetween(fromIso: string, toIso: string): number {
  const a = new Date(fromIso).getTime();
  const b = new Date(toIso).getTime();
  return (b - a) / 3_600_000;
}

function pickTarget(
  targets: Target[],
  consultantId: string | null
): Target | null {
  if (consultantId) {
    return (
      targets.find((t) => t.scope === 'consultant' && t.userId === consultantId) ??
      null
    );
  }
  return targets.find((t) => t.scope === 'firm') ?? null;
}

function isOnLeave(
  user: DashboardUserRow,
  asOf: string
): boolean {
  if (!user.onLeaveFrom) return false;
  const from = user.onLeaveFrom.slice(0, 10);
  const to = user.onLeaveTo ? user.onLeaveTo.slice(0, 10) : null;
  if (asOf < from) return false;
  if (to && asOf > to) return false;
  return true;
}

function severityRank(s: DashboardAttentionItem['severity']): number {
  if (s === 'critical') return 0;
  if (s === 'high') return 1;
  return 2;
}

/** Weighted forecast for one lead (half-up to whole paise). */
export function forecastPaiseForLead(
  feePaise: number,
  priority: Priority,
  probabilities: AppSettings['priorityProbabilities']
): number {
  const pct = probabilities[priority] ?? 0;
  return roundHalfUp((feePaise * pct) / 100);
}

export function computeDashboard(input: DashboardComputeInput): DashboardResponse {
  const { from, to, asOf, settings } = input;
  const days = daysInclusive(from, to);
  const elapsed = elapsedDaysInPeriod(from, to, asOf);
  const target = pickTarget(input.targets, input.consultantId);

  const leadsById = new Map(input.leads.map((l) => [l.id, l]));
  const fusByLead = new Map<string, DashboardFollowUpRow[]>();
  for (const f of input.followUps) {
    const list = fusByLead.get(f.leadId) ?? [];
    list.push(f);
    fusByLead.set(f.leadId, list);
  }
  const consByLead = new Map<string, DashboardConsultationRow[]>();
  for (const c of input.consultations) {
    const list = consByLead.get(c.leadId) ?? [];
    list.push(c);
    consByLead.set(c.leadId, list);
  }

  // --- 1. newLeads ---
  const createdInPeriod = input.leads.filter((l) =>
    instantInPeriod(l.createdAt, from, to)
  );
  const newLeadsCount = createdInPeriod.length;
  const newTarget = target ? target.targetNewLeads : null;
  const pace =
    newTarget == null || days <= 0
      ? null
      : roundHalfUp((newTarget * elapsed) / days);

  // --- 2. won (Converted transitions in period) ---
  const convertedEvents = input.stageHistory.filter(
    (h) => h.toStatus === 'Converted' && instantInPeriod(h.changedAt, from, to)
  );
  const wonLeadIds = new Set(convertedEvents.map((h) => h.leadId));
  let wonValue = 0;
  let missingFeeCount = 0;
  for (const id of wonLeadIds) {
    const lead = leadsById.get(id);
    const fee = lead?.estimatedFeePaise;
    if (fee == null) {
      missingFeeCount += 1;
      wonValue += 0;
    } else {
      wonValue += fee;
    }
  }
  const wonCount = wonLeadIds.size;

  // --- 3. forecast + unscheduled ---
  let weightedPaise = 0;
  let unscheduledPaise = 0;
  let openPipelineFee = 0;
  for (const lead of input.leads) {
    if (!isOpen(lead.status)) continue;
    const fee = lead.estimatedFeePaise;
    if (fee != null && fee > 0) openPipelineFee += fee;
    if (fee == null || fee <= 0) continue;
    if (!lead.expectedCloseDate) {
      unscheduledPaise += fee;
      continue;
    }
    if (isYmdInRange(lead.expectedCloseDate, from, to)) {
      weightedPaise += forecastPaiseForLead(
        fee,
        lead.priority,
        settings.priorityProbabilities
      );
    }
  }

  // --- 4. pipelineCoverage ---
  const targetWonValue = target ? target.targetWonValuePaise : null;
  const remainder =
    targetWonValue == null ? null : targetWonValue - wonValue;
  const pipelineCoverage =
    remainder == null ? null : safeRatio(openPipelineFee, remainder);

  // --- 5. onTimeFollowUps ---
  let onTimeNum = 0;
  let onTimeDen = 0;
  for (const f of input.followUps) {
    if (f.status === 'Cancelled') continue;
    if (!isYmdInRange(f.dueDate, from, to)) continue;
    if (f.dueDate > asOf) continue; // only due on or before today
    const dueEnd = endOfIstDayUtc(f.dueDate);
    if (f.status === 'Done') {
      onTimeDen += 1;
      if (f.completedAt && new Date(f.completedAt).getTime() <= dueEnd.getTime()) {
        onTimeNum += 1;
      }
    } else if (f.status === 'Pending' || f.status === 'Missed' || f.status === 'Rescheduled') {
      onTimeDen += 1;
    }
  }
  const onTimeRate = safePct(onTimeNum, onTimeDen);

  // --- 6. firstResponse ---
  const limitHours = settings.firstResponseLimitHours;
  const responseHours: number[] = [];
  let breaches = 0;
  let responded = 0;
  let unansweredPastLimit = 0;
  for (const lead of createdInPeriod) {
    const fus = (fusByLead.get(lead.id) ?? [])
      .filter((f) => f.status === 'Done' && f.completedAt)
      .sort(
        (a, b) =>
          new Date(a.completedAt!).getTime() - new Date(b.completedAt!).getTime()
      );
    const cons = (consByLead.get(lead.id) ?? []).sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
    const firstFu = fus[0]?.completedAt ?? null;
    const firstCons = cons[0]?.createdAt ?? null;
    let firstResponseAt: string | null = null;
    if (firstFu && firstCons) {
      firstResponseAt =
        new Date(firstFu).getTime() <= new Date(firstCons).getTime()
          ? firstFu
          : firstCons;
    } else {
      firstResponseAt = firstFu ?? firstCons;
    }
    if (firstResponseAt) {
      responded += 1;
      const h = hoursBetween(lead.createdAt, firstResponseAt);
      responseHours.push(h);
      if (h > limitHours) breaches += 1;
    } else {
      const openHours = hoursBetween(lead.createdAt, endOfIstDayUtc(asOf).toISOString());
      // Use asOf end-of-day IST as the "now" bound for unanswered
      const nowIso =
        asOf === istYmdFromInstant(new Date())
          ? new Date().toISOString()
          : endOfIstDayUtc(asOf).toISOString();
      const elapsedH = hoursBetween(lead.createdAt, nowIso);
      if (elapsedH > limitHours) {
        unansweredPastLimit += 1;
        breaches += 1;
      }
      void openHours;
    }
  }

  // --- 7. needsAttention ---
  const attention: DashboardAttentionItem[] = [];
  const asOfPlus7 = addCalendarDays(asOf, 7);

  for (const lead of input.leads) {
    if (!isOpen(lead.status)) continue;
    const fee = lead.estimatedFeePaise ?? null;

    if (
      lead.statutoryDeadline &&
      lead.statutoryDeadline >= asOf &&
      lead.statutoryDeadline <= asOfPlus7
    ) {
      attention.push({
        leadId: lead.id,
        companyName: lead.companyName,
        severity: 'critical',
        reason: `Statutory deadline on ${lead.statutoryDeadline}`,
        rule: 'statutory_deadline',
        deadline: lead.statutoryDeadline,
        estimatedFeePaise: fee,
      });
    }

    const pending = (fusByLead.get(lead.id) ?? []).filter((f) => f.status === 'Pending');
    const overdue3 = pending.filter((f) => {
      const daysLate = daysInclusive(f.dueDate, asOf) - 1;
      return f.dueDate < asOf && daysLate >= 3;
    });
    if (overdue3.length > 0) {
      const earliest = [...overdue3].sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
      attention.push({
        leadId: lead.id,
        companyName: lead.companyName,
        severity: 'high',
        reason: `Follow-up overdue since ${earliest.dueDate}`,
        rule: 'follow_up_overdue',
        deadline: earliest.dueDate,
        estimatedFeePaise: fee,
      });
    }

    if (pending.length === 0) {
      attention.push({
        leadId: lead.id,
        companyName: lead.companyName,
        severity: 'high',
        reason: 'Open lead with no pending follow-up',
        rule: 'no_next_step',
        estimatedFeePaise: fee,
      });
    }

    // first response breach for open leads created any time (still unanswered past limit)
    {
      const fusDone = (fusByLead.get(lead.id) ?? []).filter(
        (f) => f.status === 'Done' && f.completedAt
      );
      const cons = consByLead.get(lead.id) ?? [];
      const hasResponse = fusDone.length > 0 || cons.length > 0;
      if (!hasResponse) {
        const nowIso = endOfIstDayUtc(asOf).toISOString();
        if (hoursBetween(lead.createdAt, nowIso) > limitHours) {
          attention.push({
            leadId: lead.id,
            companyName: lead.companyName,
            severity: 'high',
            reason: `No first response within ${limitHours}h`,
            rule: 'first_response_breach',
            estimatedFeePaise: fee,
          });
        }
      } else {
        const firstFu = [...fusDone].sort(
          (a, b) =>
            new Date(a.completedAt!).getTime() - new Date(b.completedAt!).getTime()
        )[0]?.completedAt;
        const firstCons = [...cons].sort(
          (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        )[0]?.createdAt;
        let firstAt = firstFu ?? firstCons ?? null;
        if (firstFu && firstCons) {
          firstAt =
            new Date(firstFu).getTime() <= new Date(firstCons).getTime()
              ? firstFu
              : firstCons;
        }
        if (firstAt && hoursBetween(lead.createdAt, firstAt) > limitHours) {
          attention.push({
            leadId: lead.id,
            companyName: lead.companyName,
            severity: 'high',
            reason: `First response exceeded ${limitHours}h`,
            rule: 'first_response_breach',
            estimatedFeePaise: fee,
          });
        }
      }
    }

    const staleLimit = settings.staleLimits[lead.priority] ?? 7;
    const lastYmd = istYmdFromInstant(lead.lastActivityAt);
    if (lastYmd && daysInclusive(lastYmd, asOf) - 1 >= staleLimit) {
      attention.push({
        leadId: lead.id,
        companyName: lead.companyName,
        severity: 'warning',
        reason: `Stale (${lead.priority} SLA ${staleLimit}d)`,
        rule: 'stale',
        deadline: addCalendarDays(lastYmd, staleLimit),
        estimatedFeePaise: fee,
      });
    }
  }

  attention.sort((a, b) => {
    const sr = severityRank(a.severity) - severityRank(b.severity);
    if (sr !== 0) return sr;
    const da = a.deadline ?? '9999-99-99';
    const db = b.deadline ?? '9999-99-99';
    if (da !== db) return da.localeCompare(db);
    return (b.estimatedFeePaise ?? 0) - (a.estimatedFeePaise ?? 0);
  });

  const counts = { critical: 0, high: 0, warning: 0 };
  for (const a of attention) counts[a.severity] += 1;

  // --- 8. weekly ---
  const weeks = listIstWeeksInPeriod(from, to);
  const weekly: DashboardWeeklyBucket[] = weeks.map((w) => {
    let forecast = 0;
    for (const lead of input.leads) {
      if (!isOpen(lead.status)) continue;
      const fee = lead.estimatedFeePaise;
      if (fee == null || fee <= 0 || !lead.expectedCloseDate) continue;
      if (
        lead.expectedCloseDate >= w.labelStart &&
        lead.expectedCloseDate <= w.labelEnd
      ) {
        forecast += forecastPaiseForLead(
          fee,
          lead.priority,
          settings.priorityProbabilities
        );
      }
    }
    return {
      weekStart: w.weekStart,
      weekEnd: w.weekEnd,
      labelStart: w.labelStart,
      labelEnd: w.labelEnd,
      forecastPaise: forecast,
      wonCount: 0, // filled below uniquely
      wonValuePaise: 0,
    };
  });

  // unique won per week
  for (let i = 0; i < weekly.length; i++) {
    const w = weekly[i];
    const ids = new Set<string>();
    let value = 0;
    for (const h of convertedEvents) {
      const ymd = istYmdFromInstant(h.changedAt);
      if (ymd >= w.labelStart && ymd <= w.labelEnd && !ids.has(h.leadId)) {
        ids.add(h.leadId);
        value += leadsById.get(h.leadId)?.estimatedFeePaise ?? 0;
      }
    }
    w.wonCount = ids.size;
    w.wonValuePaise = value;
  }

  // --- 9. funnel (cohort = created in period) ---
  const cohortIds = new Set(createdInPeriod.map((l) => l.id));
  const cohortHistory = input.stageHistory
    .filter((h) => cohortIds.has(h.leadId))
    .sort(
      (a, b) =>
        new Date(a.changedAt).getTime() - new Date(b.changedAt).getTime()
    );

  const reached = new Map<LeadStatus, Set<string>>();
  for (const s of FUNNEL_STAGES) reached.set(s, new Set());

  const stays: Array<{ leadId: string; stage: string; days: number }> = [];
  const byLeadHist = new Map<string, DashboardStageHistoryRow[]>();
  for (const h of cohortHistory) {
    const list = byLeadHist.get(h.leadId) ?? [];
    list.push(h);
    byLeadHist.set(h.leadId, list);
  }
  for (const [leadId, rows] of byLeadHist) {
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (FUNNEL_STAGES.includes(row.toStatus as LeadStatus)) {
        reached.get(row.toStatus as LeadStatus)!.add(leadId);
      }
      const next = rows[i + 1];
      if (next && row.toStatus) {
        const enter = istYmdFromInstant(row.changedAt);
        const leave = istYmdFromInstant(next.changedAt);
        if (enter && leave) {
          stays.push({
            leadId,
            stage: row.toStatus,
            days: Math.max(0, daysInclusive(enter, leave) - 1),
          });
        }
      }
    }
  }

  const funnel: DashboardFunnelStage[] = FUNNEL_STAGES.map((stage, idx) => {
    const count = reached.get(stage)!.size;
    const prev = idx === 0 ? null : reached.get(FUNNEL_STAGES[idx - 1])!.size;
    const conversionFromPreviousPct =
      prev == null ? null : safePct(count, prev);
    const stageStays = stays.filter((s) => s.stage === stage).map((s) => s.days);
    const avgDaysInStage =
      stageStays.length === 0
        ? null
        : Math.round(
            (stageStays.reduce((a, b) => a + b, 0) / stageStays.length) * 10
          ) / 10;
    return { stage, reached: count, conversionFromPreviousPct, avgDaysInStage };
  });

  // --- 10. discipline ---
  const disciplineUsers = input.users.filter((u) => {
    if (!u.active && !input.leads.some((l) => l.ownerId === u.id)) return false;
    if (u.role === 'consultant' && u.active) return true;
    if (u.role === 'admin' && input.leads.some((l) => l.ownerId === u.id)) return true;
    return false;
  });

  const discipline: DashboardDisciplineRow[] = disciplineUsers
    .filter((u) => (input.consultantId ? u.id === input.consultantId : true))
    .map((user) => {
      const openLeads = input.leads.filter(
        (l) => l.ownerId === user.id && isOpen(l.status)
      ).length;
      const dueInPeriod = input.followUps.filter(
        (f) =>
          f.assignedToId === user.id &&
          f.status !== 'Cancelled' &&
          isYmdInRange(f.dueDate, from, to)
      );
      let num = 0;
      let den = 0;
      for (const f of dueInPeriod) {
        if (f.dueDate > asOf) continue;
        if (f.status === 'Done') {
          den += 1;
          const dueEnd = endOfIstDayUtc(f.dueDate);
          if (f.completedAt && new Date(f.completedAt).getTime() <= dueEnd.getTime()) {
            num += 1;
          }
        } else if (
          f.status === 'Pending' ||
          f.status === 'Missed' ||
          f.status === 'Rescheduled'
        ) {
          den += 1;
        }
      }
      const overdueNow = input.followUps.filter(
        (f) =>
          f.assignedToId === user.id &&
          f.status === 'Pending' &&
          f.dueDate < asOf
      ).length;
      const ownedOpen = input.leads.filter(
        (l) => l.ownerId === user.id && isOpen(l.status)
      );
      const noNextStep = ownedOpen.filter((l) => {
        const pending = (fusByLead.get(l.id) ?? []).some((f) => f.status === 'Pending');
        return !pending;
      }).length;

      return {
        userId: user.id,
        name: user.name,
        role: user.role,
        openLeads,
        followUpsDueInPeriod: dueInPeriod.length,
        onTimePct: safePct(num, den),
        overdueNow,
        noNextStep,
        onLeave: isOnLeave(user, asOf),
      };
    });

  // --- 11. sources & referrers ---
  const sourceMap = new Map<string, DashboardSourceRow>();
  const referrerMap = new Map<string, DashboardReferrerRow>();
  for (const lead of createdInPeriod) {
    const src = lead.source || 'Other';
    const s =
      sourceMap.get(src) ??
      ({
        source: src,
        leads: 0,
        converted: 0,
        conversionPct: null,
        wonValuePaise: 0,
      } satisfies DashboardSourceRow);
    s.leads += 1;
    if (wonLeadIds.has(lead.id) || lead.status === 'Converted') {
      // conversion of cohort: reached Converted (via history in period or currently converted with history)
      if (wonLeadIds.has(lead.id)) {
        s.converted += 1;
        s.wonValuePaise += lead.estimatedFeePaise ?? 0;
      }
    }
    sourceMap.set(src, s);

    if (lead.referredBy?.trim()) {
      const key = lead.referredBy.trim();
      const r =
        referrerMap.get(key) ??
        ({
          referredBy: key,
          leads: 0,
          converted: 0,
          conversionPct: null,
          wonValuePaise: 0,
        } satisfies DashboardReferrerRow);
      r.leads += 1;
      if (wonLeadIds.has(lead.id)) {
        r.converted += 1;
        r.wonValuePaise += lead.estimatedFeePaise ?? 0;
      }
      referrerMap.set(key, r);
    }
  }
  const sources = [...sourceMap.values()].map((s) => ({
    ...s,
    conversionPct: safePct(s.converted, s.leads),
  }));
  const referrers = [...referrerMap.values()].map((r) => ({
    ...r,
    conversionPct: safePct(r.converted, r.leads),
  }));

  // --- 12. lostReasons ---
  const closedInPeriod = input.leads.filter(
    (l) =>
      l.status === 'Closed' &&
      // use last stage history to Closed in period, else lastActivity in period
      (input.stageHistory.some(
        (h) =>
          h.leadId === l.id &&
          h.toStatus === 'Closed' &&
          instantInPeriod(h.changedAt, from, to)
      ) ||
        (!input.stageHistory.some(
          (h) => h.leadId === l.id && h.toStatus === 'Closed'
        ) &&
          instantInPeriod(l.lastActivityAt, from, to)))
  );
  const lostMap = new Map<string, DashboardLostReasonRow>();
  for (const lead of closedInPeriod) {
    const reason = lead.closedReason || 'Other';
    const row =
      lostMap.get(reason) ??
      ({ reason, count: 0, valuePaise: 0 } satisfies DashboardLostReasonRow);
    row.count += 1;
    row.valuePaise += lead.estimatedFeePaise ?? 0;
    lostMap.set(reason, row);
  }

  // Prefer history-based closed set
  const closedViaHistory = new Set(
    input.stageHistory
      .filter(
        (h) => h.toStatus === 'Closed' && instantInPeriod(h.changedAt, from, to)
      )
      .map((h) => h.leadId)
  );
  if (closedViaHistory.size > 0) {
    lostMap.clear();
    for (const id of closedViaHistory) {
      const lead = leadsById.get(id);
      if (!lead) continue;
      const reason = lead.closedReason || 'Other';
      const row =
        lostMap.get(reason) ??
        ({ reason, count: 0, valuePaise: 0 } satisfies DashboardLostReasonRow);
      row.count += 1;
      row.valuePaise += lead.estimatedFeePaise ?? 0;
      lostMap.set(reason, row);
    }
  }

  // --- 13. dataQuality ---
  const openLeads = input.leads.filter((l) => isOpen(l.status));
  const openNoFee = openLeads.filter(
    (l) => l.estimatedFeePaise == null || l.estimatedFeePaise < 0
  ).length;
  const openNoExpectedClose = openLeads.filter((l) => !l.expectedCloseDate).length;
  const flags: string[] = [];
  if (missingFeeCount > 0) {
    flags.push(`${missingFeeCount} won lead(s) missing estimated fee`);
  }
  if (openNoFee > 0) flags.push(`${openNoFee} open lead(s) missing fee`);
  if (openNoExpectedClose > 0) {
    flags.push(`${openNoExpectedClose} open lead(s) missing expected close date`);
  }

  return {
    period: { from, to, asOf, days, elapsedDays: elapsed },
    scope: {
      firmWide: input.firmWide,
      consultantId: input.consultantId,
    },
    newLeads: {
      count: newLeadsCount,
      target: newTarget,
      pace,
    },
    won: {
      count: wonCount,
      valuePaise: wonValue,
      targetCount: target ? target.targetWonCount : null,
      targetValuePaise: targetWonValue,
      missingFeeCount,
    },
    forecast: { weightedPaise, unscheduledPaise },
    pipelineCoverage,
    onTimeFollowUps: {
      rate: onTimeRate,
      numerator: onTimeNum,
      denominator: onTimeDen,
    },
    firstResponse: {
      medianHours: median(responseHours),
      limitHours,
      breaches,
      responded,
      unansweredPastLimit,
    },
    needsAttention: {
      items: attention.slice(0, 10),
      counts,
      total: attention.length,
    },
    weekly,
    funnel,
    discipline,
    sources,
    referrers,
    lostReasons: [...lostMap.values()],
    dataQuality: { openNoFee, openNoExpectedClose, flags },
  };
}
