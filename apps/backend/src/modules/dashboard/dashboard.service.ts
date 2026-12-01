import type { DashboardResponse, Target } from '@shared/types';
import { computeDashboard } from '@shared/domain';
import type {
  DashboardConsultationRow,
  DashboardFollowUpRow,
  DashboardLeadRow,
  DashboardStageHistoryRow,
  DashboardUserRow,
} from '@shared/domain';
import { istYmdFromInstant, istMonthStart, validatePeriodRange } from '@shared/utils/istPeriod';
import { pool } from '../../db/pool';
import { AppError } from '../../lib/errors';
import { visibleLeadsCondition } from '../../lib/visibleLeads';
import { mergeAppSettings } from '../../jobs/mappers';
import { DEFAULT_FIRM_ID } from '../targets/targets.service';
import type { RequestUser } from '../../middleware/requireAuth';

export type DashboardQuery = {
  from: string;
  to: string;
  consultantId?: string | null;
  asOf?: string | null;
};

function resolveScope(
  actor: RequestUser,
  consultantId: string | null | undefined
): { firmWide: boolean; consultantId: string | null } {
  if (actor.role === 'consultant') {
    if (consultantId && consultantId !== actor.id) {
      throw new AppError('Forbidden', 403);
    }
    return { firmWide: false, consultantId: actor.id };
  }
  if (consultantId) {
    return { firmWide: false, consultantId };
  }
  return { firmWide: true, consultantId: null };
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function toYmd(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (value instanceof Date) {
    // DATE columns come as UTC midnight; use UTC YMD.
    const y = value.getUTCFullYear();
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  const s = String(value);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

function mapLead(row: Record<string, unknown>): DashboardLeadRow {
  return {
    id: String(row.id),
    companyName: String(row.company_name ?? ''),
    source: String(row.source ?? 'Other'),
    referredBy: row.referred_by ? String(row.referred_by) : null,
    priority: row.priority as DashboardLeadRow['priority'],
    status: row.status as DashboardLeadRow['status'],
    ownerId: String(row.owner_id),
    createdAt: toIso(row.created_at),
    lastActivityAt: toIso(row.last_activity_at ?? row.created_at),
    estimatedFeePaise:
      row.estimated_fee_paise != null ? Number(row.estimated_fee_paise) : null,
    expectedCloseDate: toYmd(row.expected_close_date),
    statutoryDeadline: toYmd(row.statutory_deadline),
    closedReason: row.closed_reason ? String(row.closed_reason) : null,
  };
}

function mapFu(row: Record<string, unknown>): DashboardFollowUpRow {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    dueDate: toYmd(row.due_date) ?? '',
    status: row.status as DashboardFollowUpRow['status'],
    assignedToId: String(row.assigned_to_id),
    completedAt: row.completed_at ? toIso(row.completed_at) : null,
  };
}

function mapCons(row: Record<string, unknown>): DashboardConsultationRow {
  return {
    id: String(row.id),
    leadId: String(row.lead_id),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

function mapHist(row: Record<string, unknown>): DashboardStageHistoryRow {
  return {
    leadId: String(row.lead_id),
    fromStatus: row.from_status != null ? String(row.from_status) : null,
    toStatus: String(row.to_status),
    changedAt:
      row.changed_at instanceof Date
        ? row.changed_at.toISOString()
        : String(row.changed_at),
    backfilled: Boolean(row.backfilled),
  };
}

function mapUser(row: Record<string, unknown>): DashboardUserRow {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    role: row.role as DashboardUserRow['role'],
    active: Boolean(row.active),
    onLeaveFrom: row.on_leave_from
      ? String(row.on_leave_from).slice(0, 10)
      : null,
    onLeaveTo: row.on_leave_to ? String(row.on_leave_to).slice(0, 10) : null,
  };
}

function mapTarget(row: Record<string, unknown>): Target {
  const month =
    row.month instanceof Date
      ? row.month.toISOString().slice(0, 10)
      : String(row.month).slice(0, 10);
  return {
    id: String(row.id),
    firmId: String(row.firm_id),
    scope: row.scope as Target['scope'],
    userId: row.user_id ? String(row.user_id) : undefined,
    month,
    targetNewLeads: Number(row.target_new_leads ?? 0),
    targetWonCount: Number(row.target_won_count ?? 0),
    targetWonValuePaise: Number(row.target_won_value_paise ?? 0),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at ?? ''),
    updatedAt:
      row.updated_at instanceof Date
        ? row.updated_at.toISOString()
        : String(row.updated_at ?? ''),
  };
}

/**
 * Load visible lead/FU/consultation/history/target/user sets in a few queries, then compute.
 */
export async function getDashboard(
  actor: RequestUser,
  query: DashboardQuery
): Promise<DashboardResponse> {
  const range = validatePeriodRange(query.from, query.to, 366);
  if (!range.ok) throw new AppError(range.error, 400);

  const asOf =
    query.asOf && process.env.NODE_ENV !== 'production'
      ? query.asOf
      : istYmdFromInstant(new Date());

  if (query.asOf && process.env.NODE_ENV === 'production') {
    // Ignore client asOf in production (already using real today).
  }

  const scope = resolveScope(actor, query.consultantId ?? null);

  // Visibility actor: when admin filters by consultant, still admin-wide visibility
  // then restrict to that owner's leads for metrics. Consultants use their visibility.
  const visActor =
    actor.role === 'admin'
      ? actor
      : { id: actor.id, role: 'consultant' as const };

  const vis = visibleLeadsCondition(visActor, 'l', 1);
  const params: unknown[] = [...vis.params];
  let ownerFilter = '';
  if (scope.consultantId) {
    params.push(scope.consultantId);
    ownerFilter = ` AND l.owner_id = $${params.length}`;
  }

  const leadsRes = await pool.query(
    `SELECT l.*
     FROM leads l
     WHERE (${vis.sql})${ownerFilter}`,
    params
  );
  const leads = leadsRes.rows.map((r) => mapLead(r as Record<string, unknown>));
  const leadIds = leads.map((l) => l.id);

  if (leadIds.length === 0) {
    const settingsRes = await pool.query(`SELECT data FROM settings WHERE id = 1`);
    const holidaysRes = await pool.query(`SELECT date, name FROM holidays ORDER BY date`);
    const settings = mergeAppSettings(
      settingsRes.rows[0]?.data,
      holidaysRes.rows.map((r) => ({
        id: String(r.date).slice(0, 10),
        date: String(r.date).slice(0, 10),
        name: String(r.name ?? ''),
      }))
    );
    return computeDashboard({
      from: query.from,
      to: query.to,
      asOf,
      firmWide: scope.firmWide,
      consultantId: scope.consultantId,
      settings,
      leads: [],
      followUps: [],
      consultations: [],
      stageHistory: [],
      targets: [],
      users: [],
    });
  }

  const monthStart = istMonthStart(query.from);
  const monthEnd = istMonthStart(query.to);

  const [fuRes, consRes, histRes, targetsRes, usersRes, settingsRes, holidaysRes] =
    await Promise.all([
      pool.query(
        `SELECT id, lead_id, due_date, status, assigned_to_id, completed_at
         FROM follow_ups
         WHERE lead_id = ANY($1::uuid[])`,
        [leadIds]
      ),
      pool.query(
        `SELECT id, lead_id, created_at
         FROM consultations
         WHERE lead_id = ANY($1::uuid[])`,
        [leadIds]
      ),
      pool.query(
        `SELECT lead_id, from_status, to_status, changed_at, backfilled
         FROM lead_stage_history
         WHERE lead_id = ANY($1::uuid[])`,
        [leadIds]
      ),
      pool.query(
        `SELECT *
         FROM targets
         WHERE firm_id = $1
           AND month >= $2::date
           AND month <= $3::date
           AND (
             scope = 'firm'
             OR ($4::uuid IS NOT NULL AND scope = 'consultant' AND user_id = $4)
             OR ($4::uuid IS NULL AND scope = 'consultant')
           )`,
        [DEFAULT_FIRM_ID, monthStart, monthEnd, scope.consultantId]
      ),
      pool.query(
        `SELECT id, name, role, active, on_leave_from, on_leave_to
         FROM users`
      ),
      pool.query(`SELECT data FROM settings WHERE id = 1`),
      pool.query(`SELECT date, name FROM holidays ORDER BY date`),
    ]);

  const settings = mergeAppSettings(
    settingsRes.rows[0]?.data,
    holidaysRes.rows.map((r) => ({
      id: String(r.date).slice(0, 10),
      date: String(r.date).slice(0, 10),
      name: String(r.name ?? ''),
    }))
  );

  // Prefer the target month that matches `from`'s month (primary period month).
  const primaryMonth = monthStart;
  let targets = targetsRes.rows.map((r) => mapTarget(r as Record<string, unknown>));
  const primary = targets.filter((t) => t.month.slice(0, 7) === primaryMonth.slice(0, 7));
  if (primary.length > 0) targets = primary;

  return computeDashboard({
    from: query.from,
    to: query.to,
    asOf,
    firmWide: scope.firmWide,
    consultantId: scope.consultantId,
    settings,
    leads,
    followUps: fuRes.rows.map((r) => mapFu(r as Record<string, unknown>)),
    consultations: consRes.rows.map((r) => mapCons(r as Record<string, unknown>)),
    stageHistory: histRes.rows.map((r) => mapHist(r as Record<string, unknown>)),
    targets,
    users: usersRes.rows.map((r) => mapUser(r as Record<string, unknown>)),
  });
}
