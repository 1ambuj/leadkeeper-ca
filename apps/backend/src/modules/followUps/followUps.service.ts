import { nextStatusAfterOutcome } from "@shared/domain";
import { changeLeadStatus } from "../../lib/changeLeadStatus";
import type { ClosedReason, FollowUp, Lead, LeadStatus } from "@shared/types";
import { mapFollowUpRow, mapLeadRow } from "../../jobs/mappers";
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
  return result.rows.map((row) => mapFollowUpRow(row as Record<string, unknown>));
};

/** Raw row for edit gates that still read snake_case columns. */
export const getFollowUpRowById = async (id: string, viewer: VisibilityActor) => {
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

export const getFollowUpById = async (
  id: string,
  viewer: VisibilityActor
): Promise<FollowUp | null> => {
  const row = await getFollowUpRowById(id, viewer);
  return row ? mapFollowUpRow(row as Record<string, unknown>) : null;
};

export const createFollowUp = async (
  followUp: CreateFollowUpInput,
  createdById: string,
  viewer: VisibilityActor
): Promise<FollowUp | null> => {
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
    return mapFollowUpRow(result.rows[0] as Record<string, unknown>);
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
): Promise<FollowUp | null> => {
  const existing = await getFollowUpRowById(id, viewer);
  if (!existing) return null;

  const sets: string[] = [];
  const values: unknown[] = [];

  for (const key of Object.keys(followUpColumns) as (keyof FollowUpPatch)[]) {
    if (patch[key] !== undefined) {
      values.push(patch[key]);
      sets.push(`${followUpColumns[key]} = $${values.length}`);
    }
  }

  if (sets.length === 0) {
    return mapFollowUpRow(existing as Record<string, unknown>);
  }

  values.push(id);
  const result = await pool.query(
    `UPDATE follow_ups SET ${sets.join(", ")} WHERE id = $${values.length} RETURNING *`,
    values
  );
  return result.rows[0]
    ? mapFollowUpRow(result.rows[0] as Record<string, unknown>)
    : null;
};

export const rescheduleFollowUp = async (
  id: string,
  input: { dueDate: string; purpose?: string; snoozeReason?: string | null },
  viewer: VisibilityActor
): Promise<FollowUp | null> => {
  const existing = await getFollowUpRowById(id, viewer);
  if (!existing) return null;

  const note = input.snoozeReason?.trim()
    ? existing.outcome_note
      ? `${existing.outcome_note}; Rescheduled: ${input.snoozeReason.trim()}`
      : `Rescheduled: ${input.snoozeReason.trim()}`
    : existing.outcome_note;

  const result = await pool.query(
    `UPDATE follow_ups
     SET due_date = $1,
         purpose = COALESCE($2, purpose),
         snooze_count = snooze_count + 1,
         outcome_note = $3
     WHERE id = $4
     RETURNING *`,
    [input.dueDate, input.purpose ?? null, note, id]
  );
  await pool.query(`UPDATE leads SET last_activity_at = NOW() WHERE id = $1`, [
    existing.lead_id,
  ]);
  return result.rows[0]
    ? mapFollowUpRow(result.rows[0] as Record<string, unknown>)
    : null;
};

export const reassignFollowUp = async (
  id: string,
  newAssigneeId: string,
  viewer: VisibilityActor
): Promise<FollowUp | null> => {
  const existing = await getFollowUpRowById(id, viewer);
  if (!existing) return null;

  const result = await pool.query(
    `UPDATE follow_ups SET assigned_to_id = $1 WHERE id = $2 RETURNING *`,
    [newAssigneeId, id]
  );
  return result.rows[0]
    ? mapFollowUpRow(result.rows[0] as Record<string, unknown>)
    : null;
};

export const cancelPendingFollowUpsForLead = async (
  leadId: string
): Promise<FollowUp[]> => {
  await pool.query(
    `UPDATE follow_ups SET status = 'Cancelled' WHERE lead_id = $1 AND status = 'Pending'`,
    [leadId]
  );
  await pool.query(`DELETE FROM notifications WHERE lead_id = $1`, [leadId]);
  const result = await pool.query(
    `SELECT * FROM follow_ups WHERE lead_id = $1 ORDER BY created_at DESC`,
    [leadId]
  );
  return result.rows.map((row) => mapFollowUpRow(row as Record<string, unknown>));
};

export type CompleteFollowUpInput = {
  outcome: FollowUpOutcome;
  outcomeNote?: string | null;
  nextFollowUpDate?: string | null;
  nextFollowUpType?: FollowUpType | null;
  nextFollowUpPurpose?: string | null;
  nextFollowUpAssigneeId?: string | null;
  nextFollowUpDueTime?: string | null;
  closedReason?: ClosedReason | null;
  closedNote?: string | null;
  archiveRevisitDate?: string | null;
  archiveReason?: string | null;
  consecutiveNoAnswers?: number | null;
};

export const completeFollowUp = async (
  id: string,
  input: CompleteFollowUpInput,
  completedById: string,
  viewer: VisibilityActor
): Promise<{
  completedFollowUp: FollowUp;
  nextFollowUp: FollowUp | null;
  lead: Lead;
} | null> => {
  const visible = await getFollowUpRowById(id, viewer);
  if (!visible) return null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await client.query(
      "SELECT * FROM follow_ups WHERE id = $1 FOR UPDATE",
      [id]
    );
    const row = current.rows[0];
    if (!row) {
      await client.query("ROLLBACK");
      return null;
    }

    const leadRow = await client.query("SELECT * FROM leads WHERE id = $1 FOR UPDATE", [
      row.lead_id,
    ]);
    const lead = leadRow.rows[0];
    if (!lead) {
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
          input.nextFollowUpDueTime ?? row.due_time,
          input.nextFollowUpType ?? row.type,
          input.nextFollowUpPurpose,
          input.nextFollowUpAssigneeId ?? row.assigned_to_id,
          completedById,
        ]
      );
      next = inserted.rows[0];
      await client.query(
        "UPDATE follow_ups SET next_follow_up_id = $1 WHERE id = $2",
        [next.id, id]
      );
      completed.rows[0].next_follow_up_id = next.id;
    } else if (input.outcome === "Not interested" || input.outcome === "Not now") {
      await client.query(
        `UPDATE follow_ups SET status = 'Cancelled'
         WHERE lead_id = $1 AND status = 'Pending' AND id <> $2`,
        [row.lead_id, id]
      );
    }

    const nextStatus = nextStatusAfterOutcome(
      lead.status as LeadStatus,
      input.outcome
    ) as LeadStatus;
    const consecutive =
      input.consecutiveNoAnswers !== undefined && input.consecutiveNoAnswers !== null
        ? input.consecutiveNoAnswers
        : input.outcome === "No answer"
          ? Number(lead.consecutive_no_answers ?? 0) + 1
          : 0;

    const statusBefore = lead.status as LeadStatus;
    await changeLeadStatus(client, String(row.lead_id), nextStatus, completedById, {
      reason: input.outcome,
    });

    const updatedLead = await client.query(
      `UPDATE leads
       SET previous_status = CASE WHEN $1::text = 'Not now' THEN $2::text ELSE previous_status END,
           consecutive_no_answers = $3,
           closed_reason = CASE WHEN $1::text = 'Not interested' THEN $4 ELSE closed_reason END,
           closed_note = CASE WHEN $1::text = 'Not interested' THEN $5 ELSE closed_note END,
           archive_revisit_date = CASE WHEN $1::text = 'Not now' THEN $6 ELSE archive_revisit_date END,
           archive_reason = CASE WHEN $1::text = 'Not now' THEN $7 ELSE archive_reason END,
           last_activity_at = NOW()
       WHERE id = $8
       RETURNING *`,
      [
        input.outcome,
        statusBefore,
        consecutive,
        input.closedReason ?? null,
        input.closedNote ?? null,
        input.archiveRevisitDate ?? null,
        input.archiveReason ?? null,
        row.lead_id,
      ]
    );

    await client.query("COMMIT");
    return {
      completedFollowUp: mapFollowUpRow(completed.rows[0] as Record<string, unknown>),
      nextFollowUp: next
        ? mapFollowUpRow(next as Record<string, unknown>)
        : null,
      lead: mapLeadRow(updatedLead.rows[0] as Record<string, unknown>),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};
