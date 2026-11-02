import { pool } from "../../db/pool";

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

export type NewFollowUp = {
  leadId: string;
  dueDate: string;
  dueTime?: string | null;
  type: FollowUpType;
  purpose: string;
  assignedToId: string;
  createdById: string;
};

export type FollowUpPatch = {
  dueDate?: string;
  dueTime?: string | null;
  type?: FollowUpType;
  purpose?: string;
  assignedToId?: string;
  status?: FollowUpStatus;
  outcome?: FollowUpOutcome | null;
  outcomeNote?: string | null;
  snoozeCount?: number;
};

const followUpColumns: Record<keyof FollowUpPatch, string> = {
  dueDate: "due_date",
  dueTime: "due_time",
  type: "type",
  purpose: "purpose",
  assignedToId: "assigned_to_id",
  status: "status",
  outcome: "outcome",
  outcomeNote: "outcome_note",
  snoozeCount: "snooze_count",
};

export type FollowUpFilters = {
  leadId?: string;
  status?: string;
  assignedToId?: string;
  dueDate?: string;
};

export const getFollowUps = async (filters: FollowUpFilters) => {
  const where: string[] = [];
  const values: unknown[] = [];

  const add = (column: string, value: string | undefined) => {
    if (!value) return;
    values.push(value);
    where.push(`${column} = $${values.length}`);
  };

  add("lead_id", filters.leadId);
  add("status", filters.status);
  add("assigned_to_id", filters.assignedToId);
  add("due_date", filters.dueDate);

  const sql = `SELECT * FROM follow_ups ${
    where.length ? `WHERE ${where.join(" AND ")}` : ""
  } ORDER BY due_date ASC, created_at DESC`;

  const result = await pool.query(sql, values);
  return result.rows;
};

export const getFollowUpById = async (id: string) => {
  const result = await pool.query("SELECT * FROM follow_ups WHERE id = $1", [id]);
  return result.rows[0] ?? null;
};

export const createFollowUp = async (followUp: NewFollowUp) => {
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
        followUp.createdById,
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

export const updateFollowUp = async (id: string, patch: FollowUpPatch) => {
  const sets: string[] = [];
  const values: unknown[] = [];

  for (const key of Object.keys(followUpColumns) as (keyof FollowUpPatch)[]) {
    if (patch[key] !== undefined) {
      values.push(patch[key]);
      sets.push(`${followUpColumns[key]} = $${values.length}`);
    }
  }

  if (sets.length === 0) return getFollowUpById(id);

  values.push(id);
  const result = await pool.query(
    `UPDATE follow_ups SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`,
    values
  );
  return result.rows[0] ?? null;
};

export const reassignFollowUp = async (id: string, newAssigneeId: string) => {
  const result = await pool.query(
    `UPDATE follow_ups SET assigned_to_id = $1 WHERE id = $2 RETURNING *`,
    [newAssigneeId, id]
  );
  return result.rows[0] ?? null;
};

export type CompleteFollowUpInput = {
  outcome: FollowUpOutcome;
  outcomeNote?: string | null;
  completedById?: string | null;
  nextFollowUpDate?: string | null;
  nextFollowUpType?: FollowUpType | null;
  nextFollowUpPurpose?: string | null;
  nextFollowUpAssigneeId?: string | null;
};

export const completeFollowUp = async (id: string, input: CompleteFollowUpInput) => {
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
      [input.outcome, input.outcomeNote ?? null, input.completedById ?? null, id]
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
          input.completedById ?? row.created_by_id,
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
