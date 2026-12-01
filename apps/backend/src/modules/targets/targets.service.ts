import type { Target, TargetScope } from '@shared/types';
import { pool } from '../../db/pool';
import { AppError } from '../../lib/errors';
import { createActivityLog } from '../activityLogs/activityLogs.service';
import type { RequestUser } from '../../middleware/requireAuth';

export const DEFAULT_FIRM_ID = '00000000-0000-4000-8000-0000000000f1';

export type UpsertTargetInput = {
  scope: TargetScope;
  userId?: string | null;
  month: string;
  targetNewLeads: number;
  targetWonCount: number;
  targetWonValuePaise: number;
};

function monthFirstDay(month: string): string {
  // Accept YYYY-MM or YYYY-MM-DD; store as first day of month.
  const m = month.length === 7 ? `${month}-01` : month.slice(0, 10);
  if (!/^\d{4}-\d{2}-01$/.test(m) && !/^\d{4}-\d{2}-\d{2}$/.test(m)) {
    throw new AppError('month must be YYYY-MM or YYYY-MM-01', 400);
  }
  return `${m.slice(0, 7)}-01`;
}

function mapTarget(row: Record<string, unknown>): Target {
  const month =
    row.month instanceof Date
      ? row.month.toISOString().slice(0, 10)
      : String(row.month).slice(0, 10);
  return {
    id: String(row.id),
    firmId: String(row.firm_id),
    scope: row.scope as TargetScope,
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

export async function listTargets(
  actor: RequestUser,
  month: string
): Promise<Target[]> {
  const monthDay = monthFirstDay(month);
  if (actor.role === 'admin') {
    const result = await pool.query(
      `SELECT * FROM targets
       WHERE firm_id = $1 AND month = $2::date
       ORDER BY scope ASC, user_id ASC NULLS FIRST`,
      [DEFAULT_FIRM_ID, monthDay]
    );
    return result.rows.map((r) => mapTarget(r as Record<string, unknown>));
  }

  const result = await pool.query(
    `SELECT * FROM targets
     WHERE firm_id = $1
       AND month = $2::date
       AND (
         scope = 'firm'
         OR (scope = 'consultant' AND user_id = $3)
       )
     ORDER BY scope ASC`,
    [DEFAULT_FIRM_ID, monthDay, actor.id]
  );
  return result.rows.map((r) => mapTarget(r as Record<string, unknown>));
}

export async function upsertTarget(
  actor: RequestUser,
  input: UpsertTargetInput
): Promise<Target> {
  if (actor.role !== 'admin') {
    throw new AppError('Forbidden', 403);
  }

  const monthDay = monthFirstDay(input.month);
  const scope = input.scope;
  const userId = scope === 'firm' ? null : input.userId ?? null;
  if (scope === 'consultant' && !userId) {
    throw new AppError('userId is required for consultant targets.', 400);
  }
  if (
    input.targetNewLeads < 0 ||
    input.targetWonCount < 0 ||
    input.targetWonValuePaise < 0 ||
    !Number.isInteger(input.targetNewLeads) ||
    !Number.isInteger(input.targetWonCount) ||
    !Number.isInteger(input.targetWonValuePaise)
  ) {
    throw new AppError('Target values must be integers of 0 or more.', 400);
  }

  const existing = await pool.query(
    `SELECT * FROM targets
     WHERE firm_id = $1
       AND scope = $2
       AND month = $3::date
       AND (($4::uuid IS NULL AND user_id IS NULL) OR user_id = $4)`,
    [DEFAULT_FIRM_ID, scope, monthDay, userId]
  );
  const before = existing.rows[0]
    ? mapTarget(existing.rows[0] as Record<string, unknown>)
    : null;

  let result;
  if (before) {
    result = await pool.query(
      `UPDATE targets SET
         target_new_leads = $1,
         target_won_count = $2,
         target_won_value_paise = $3,
         updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [
        input.targetNewLeads,
        input.targetWonCount,
        input.targetWonValuePaise,
        before.id,
      ]
    );
  } else {
    result = await pool.query(
      `INSERT INTO targets (
         firm_id, scope, user_id, month,
         target_new_leads, target_won_count, target_won_value_paise
       ) VALUES ($1,$2,$3,$4::date,$5,$6,$7)
       RETURNING *`,
      [
        DEFAULT_FIRM_ID,
        scope,
        userId,
        monthDay,
        input.targetNewLeads,
        input.targetWonCount,
        input.targetWonValuePaise,
      ]
    );
  }

  const after = mapTarget(result.rows[0] as Record<string, unknown>);
  await createActivityLog({
    leadId: 'system',
    actorId: actor.id,
    action: before ? 'Target Updated' : 'Target Created',
    details: `${scope} target for ${monthDay}${userId ? ` (user ${userId})` : ''}`,
    oldValue: before ? JSON.stringify(before) : undefined,
    newValue: JSON.stringify(after),
  });
  return after;
}
