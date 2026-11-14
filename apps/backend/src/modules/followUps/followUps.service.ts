import { pool } from "../../db/pool";
import {
  visibleLeadsCondition,
  type VisibilityActor,
} from "../../lib/visibleLeads";
import { getLeadById } from "../leads/leads.service";

export type FollowUpType =
  | "Call"
  | "WhatsApp"
  | "Email"
  | "Meeting"
  | "Send proposal"
  | "Collect documents";

export type FollowUpStatus = "Pending" | "Done" | "Rescheduled" | "Missed" | "Cancelled";

export type FollowUpOutcome =
  | "Spoke, interested"
  | "Asked to call later"
  | "No answer"
  | "Wants a proposal"
  | "Not interested"
  | "Not now";

/** Client-facing create payload — createdById comes from the session. */
export type CreateFollowUpInput = {
  leadId: string;
  dueDate: string;
  dueTime?: string | null;
  type: FollowUpType;
  purpose: string;
  assignedToId: string;
};

/** @deprecated Prefer CreateFollowUpInput + actorId. */
export type NewFollowUp = CreateFollowUpInput & { createdById: string };

/** PATCH-safe follow-up fields only (no status/outcome). */
export type FollowUpPatch = {
  dueDate?: string;
  dueTime?: string | null;
  type?: FollowUpType;
  purpose?: string;
};

const followUpColumns: Record<keyof FollowUpPatch, string> = {
  dueDate: "due_date",
  dueTime: "due_time",
  type: "type",
  purpose: "purpose",
};

export type FollowUpFilters = {
  leadId?: string;
  status?: string;
  assignedToId?: string;
  dueDate?: string;
};

export const getFollowUps = async (
  filters: FollowUpFilters,
  viewer: VisibilityActor
) => {
  // If a specific lead is requested but not visible, callers treat this as 404.
  if (filters.leadId) {
    const lead = await getLeadById(filters.leadId, viewer);
    if (!lead) return null;
  }

  const where: string[] = [];
  const values: unknown[] = [];

  const add = (column: string, value: string | undefined) => {
    if (!value) return;
    values.push(value);
    where.push(`${column} = $${values.length}`);
  };

  add("follow_ups.lead_id", filters.leadId);
  add("follow_ups.status", filters.status);
  add("follow_ups.assigned_to_id", filters.assignedToId);
  add("follow_ups.due_date", filters.dueDate);

  const vis = visibleLeadsCondition(viewer, "leads", values.length + 1);
  values.push(...vis.params);
  where.push(vis.sql);

  const sql = `SELECT follow_ups.*
     FROM follow_ups
     INNER JOIN leads ON leads.id = follow_ups.lead_id
     WHERE ${where.join(" AND ")}
     ORDER BY follow_ups.due_date ASC, follow_ups.created_at DESC`;

  const result = await pool.query(sql, values);
  return result.rows;
};

export const getFollowUpById = async (id: string, viewer: VisibilityActor) => {
  const vis = visibleLeadsCondition(viewer, "leads", 2);
  const result = await pool.query(
    `SELECT follow_ups.*
     FROM follow_ups
     INNER JOIN leads ON leads.id = follow_ups.lead_id
     WHERE follow_ups.id = $1
       AND ${vis.sql}`,
    [id, ...vis.params]
  );
  return result.rows[0] ?? null;
};

export const createFollowUp = async (
  followUp: CreateFollowUpInput,
  createdById: string,
  viewer: VisibilityActor
) => {
  const lead = await getLeadById(followUp.leadId, viewer);
  if (!lead) return null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO follow_ups
        (lead_id, due_date, due_time, type, purpose, assigned_to_id, created_by_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        followUp.leadId,
        followUp.dueDate,
        followUp.dueTime ?? null,
        followUp.type,
        followUp.purpose,
        followUp.assignedToId,
        createdById,
      ]
    );
    await client.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [followUp.leadId]);
    await client.query("COMMIT");
    return result.rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const updateFollowUp = async (
  id: string,
  patch: FollowUpPatch,
  viewer: VisibilityActor
) => {
  const existing = await getFollowUpById(id, viewer);
  if (!existing) return null;

  const sets: string[] = [];
  const values: unknown[] = [];

  for (const key of Object.keys(followUpColumns) as (keyof FollowUpPatch)[]) {
    if (patch[key] !== undefined) {
      values.push(patch[key]);
      sets.push(`${followUpColumns[key]} = $${values.length}`);
    }
  }

  if (sets.length === 0) return existing;

  values.push(id);
  const result = await pool.query(
    `UPDATE follow_ups SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`,
    values
  );
  return result.rows[0] ?? null;
};

export const reassignFollowUp = async (
  id: string,
  newAssigneeId: string,
  viewer: VisibilityActor
) => {
  const existing = await getFollowUpById(id, viewer);
  if (!existing) return null;

  const result = await pool.query(
    `UPDATE follow_ups SET assigned_to_id = $1 WHERE id = $2 RETURNING *`,
    [newAssigneeId, id]
  );
  return result.rows[0] ?? null;
};

export type CompleteFollowUpInput = {
  outcome: FollowUpOutcome;
  outcomeNote?: string | null;
  nextFollowUpDate?: string | null;
  nextFollowUpType?: FollowUpType | null;
  nextFollowUpPurpose?: string | null;
  nextFollowUpAssigneeId?: string | null;
};

export const completeFollowUp = async (
  id: string,
  input: CompleteFollowUpInput,
  completedById: string,
  viewer: VisibilityActor
) => {
  const visible = await getFollowUpById(id, viewer);
  if (!visible) return null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query("SELECT * FROM follow_ups WHERE id = $1 FOR UPDATE", [id]);
    const row = current.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return null;
    }

    const completed = await client.query(
      `UPDATE follow_ups
       SET status = 'Done',
           outcome = $1,
           outcome_note = $2,
           completed_at = NOW(),
           completed_by_id = $3
       WHERE id = $4
       RETURNING *`,
      [input.outcome, input.outcomeNote ?? null, completedById, id]
    );

    let next = null;
    if (input.nextFollowUpDate && input.nextFollowUpPurpose) {
      const inserted = await client.query(
        `INSERT INTO follow_ups
          (lead_id, due_date, due_time, type, purpose, assigned_to_id, created_by_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          row.lead_id,
          input.nextFollowUpDate,
          row.due_time,
          input.nextFollowUpType ?? row.type,
          input.nextFollowUpPurpose,
          input.nextFollowUpAssigneeId ?? row.assigned_to_id,
          completedById,
        ]
      );
      next = inserted.rows[0];
      await client.query("UPDATE follow_ups SET next_follow_up_id = $1 WHERE id = $2", [next.id, id]);
      completed.rows[0].next_follow_up_id = next.id;
    }

    await client.query("UPDATE leads SET last_activity_at = NOW() WHERE id = $1", [row.lead_id]);
    await client.query("COMMIT");
    return { completedFollowUp: completed.rows[0], nextFollowUp: next };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
