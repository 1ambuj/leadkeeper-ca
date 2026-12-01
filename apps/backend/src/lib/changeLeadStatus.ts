import type { PoolClient } from 'pg';
import type { LeadStatus } from '@shared/types';

type Queryable = Pick<PoolClient, 'query'>;

/**
 * Updates leads.status and appends one lead_stage_history row in the caller's transaction.
 * Pass initial: true after INSERT so the first row is (null → New) even though status is already New.
 */
export async function changeLeadStatus(
  client: Queryable,
  leadId: string,
  toStatus: LeadStatus,
  actorId: string | null,
  options?: { reason?: string; initial?: boolean }
): Promise<{ fromStatus: LeadStatus | null; changed: boolean }> {
  const locked = await client.query(
    `SELECT status FROM leads WHERE id = $1 FOR UPDATE`,
    [leadId]
  );
  if (locked.rowCount === 0) {
    throw new Error(`Lead ${leadId} not found for status change`);
  }

  const fromStatus = (locked.rows[0].status as LeadStatus) || 'New';

  if (options?.initial) {
    await client.query(
      `INSERT INTO lead_stage_history (lead_id, from_status, to_status, changed_by, changed_at)
       VALUES ($1, NULL, $2, $3, NOW())`,
      [leadId, toStatus, actorId]
    );
    return { fromStatus: null, changed: true };
  }

  if (fromStatus === toStatus) {
    return { fromStatus, changed: false };
  }

  await client.query(
    `UPDATE leads
     SET status = $1,
         last_activity_at = NOW()
     WHERE id = $2`,
    [toStatus, leadId]
  );

  await client.query(
    `INSERT INTO lead_stage_history (lead_id, from_status, to_status, changed_by, changed_at)
     VALUES ($1, $2, $3, $4, NOW())`,
    [leadId, fromStatus, toStatus, actorId]
  );

  return { fromStatus, changed: true };
}
