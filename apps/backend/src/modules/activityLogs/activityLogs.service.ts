import type { ActivityLog } from "@shared/types";
import type { PoolClient } from "pg";
import { mapActivityLogRow } from "../../jobs/mappers";
import { pool } from "../../db/pool";

type Queryable = Pick<PoolClient, "query">;

export async function listActivityLogs(leadId?: string): Promise<ActivityLog[]> {
  const params: unknown[] = [];
  let where = "";
  if (leadId) {
    params.push(leadId);
    where = "WHERE a.lead_id = $1";
  }
  const result = await pool.query(
    `SELECT a.*,
            COALESCE(l.company_name, '') AS lead_name,
            COALESCE(u.name, '') AS actor_name
     FROM activity_logs a
     LEFT JOIN leads l ON l.id = a.lead_id
     LEFT JOIN users u ON u.id = a.actor_id
     ${where}
     ORDER BY a.created_at DESC
     LIMIT 1000`,
    params
  );
  return result.rows.map((row) => mapActivityLogRow(row as Record<string, unknown>));
}

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}

export async function createActivityLog(
  input: {
    leadId: string;
    action: string;
    details: string;
    oldValue?: string;
    newValue?: string;
    actorId: string;
  },
  db: Queryable = pool
): Promise<ActivityLog> {
  const leadId = isUuid(input.leadId) ? input.leadId : null;
  const entityId = input.leadId || 'system';
  const result = await db.query(
    `INSERT INTO activity_logs
      (entity_type, entity_id, lead_id, actor_id, action, details, old_value, new_value)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      leadId ? 'lead' : 'system',
      entityId,
      leadId,
      input.actorId,
      input.action,
      input.details,
      input.oldValue ?? null,
      input.newValue ?? null,
    ]
  );
  const joined = await db.query(
    `SELECT a.*,
            COALESCE(l.company_name, '') AS lead_name,
            COALESCE(u.name, '') AS actor_name
     FROM activity_logs a
     LEFT JOIN leads l ON l.id = a.lead_id
     LEFT JOIN users u ON u.id = a.actor_id
     WHERE a.id = $1`,
    [result.rows[0].id]
  );
  return mapActivityLogRow(joined.rows[0] as Record<string, unknown>);
}

export async function createActivityLogsBatch(
  items: Array<{
    leadId: string;
    action: string;
    details: string;
    oldValue?: string;
    newValue?: string;
  }>,
  actorId: string
): Promise<ActivityLog[]> {
  const created: ActivityLog[] = [];
  for (const item of items) {
    created.push(await createActivityLog({ ...item, actorId }));
  }
  return created;
}
