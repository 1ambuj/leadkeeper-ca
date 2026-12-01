import { pool } from "../../db/pool";
import { AppError } from "../../lib/errors";
import { changeLeadStatus } from "../../lib/changeLeadStatus";
import { mapFollowUpRow, mapLeadRow, mapUserRow } from "../../jobs/mappers";
import {
  canArchiveLead,
  canCloseLead,
  canReopenLead,
  planOwnerChange,
} from "@shared/domain";
import type { ClosedReason, Lead, LeadStatus } from "@shared/types";
import {
  visibleLeadsCondition,
  type VisibilityActor,
} from "../../lib/visibleLeads";

/** Fields accepted from the client when creating a lead (no actor id). */
export type CreateLeadInput = {
  companyName: string;
  contactPerson: string;
  mobile: string;
  email: string;
  pan?: string | null;
  city: string;
  source: "Referral" | "Manual" | "Website" | "Walk-in" | "Call" | "Other";
  referredBy?: string | null;
  services: string[];
  priority: "Hot" | "Warm" | "Cold";
  ownerId: string;
  estimatedFeePaise?: number | null;
  expectedCloseDate?: string | null;
  statutoryDeadline?: string | null;
};

/** @deprecated Prefer CreateLeadInput + actorId. Kept for patch typing. */
export type NewLead = CreateLeadInput & { createdById: string };

/** PATCH-safe columns only — never owner/status/audit fields. */
export type PatchLeadInput = Omit<CreateLeadInput, "ownerId">;

const leadPatchColumns: Record<keyof PatchLeadInput, string> = {
  companyName: "company_name",
  contactPerson: "contact_person",
  mobile: "mobile",
  email: "email",
  pan: "pan",
  city: "city",
  source: "source",
  referredBy: "referred_by",
  services: "services",
  priority: "priority",
  estimatedFeePaise: "estimated_fee_paise",
  expectedCloseDate: "expected_close_date",
  statutoryDeadline: "statutory_deadline",
};

/** Raw row for internal joins / FOR UPDATE; prefer mapped helpers for HTTP. */
export const getLeadRowById = async (id: string, viewer: VisibilityActor) => {
  const vis = visibleLeadsCondition(viewer, "leads", 2);
  const result = await pool.query(
    `SELECT leads.*
     FROM leads
     WHERE leads.id = $1
       AND ${vis.sql}`,
    [id, ...vis.params]
  );
  return result.rows[0] ?? null;
};

export const getLeads = async (viewer: VisibilityActor): Promise<Lead[]> => {
  const vis = visibleLeadsCondition(viewer, "leads", 1);
  const result = await pool.query(
    `SELECT leads.*
     FROM leads
     WHERE ${vis.sql}
     ORDER BY leads.created_at DESC`,
    vis.params
  );
  return result.rows.map((row) => mapLeadRow(row as Record<string, unknown>));
};

export const getLeadById = async (
  id: string,
  viewer: VisibilityActor
): Promise<Lead | null> => {
  const row = await getLeadRowById(id, viewer);
  return row ? mapLeadRow(row as Record<string, unknown>) : null;
};

export const createLead = async (
  lead: CreateLeadInput,
  createdById: string
): Promise<Lead> => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO leads
        (company_name, contact_person, mobile, email, pan, city, source, referred_by, services, priority, owner_id, created_by_id,
         estimated_fee_paise, expected_close_date, statutory_deadline)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING *`,
      [
        lead.companyName,
        lead.contactPerson,
        lead.mobile,
        lead.email,
        lead.pan ?? null,
        lead.city,
        lead.source,
        lead.referredBy ?? null,
        lead.services,
        lead.priority,
        lead.ownerId,
        createdById,
        lead.estimatedFeePaise ?? null,
        lead.expectedCloseDate ?? null,
        lead.statutoryDeadline ?? null,
      ]
    );
    const created = result.rows[0] as Record<string, unknown>;
    await changeLeadStatus(client, String(created.id), "New", createdById, {
      initial: true,
    });
    await client.query("COMMIT");
    return mapLeadRow(created);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const updateLead = async (
  id: string,
  lead: Partial<PatchLeadInput>
): Promise<Lead | null> => {
  const sets: string[] = [];
  const values: unknown[] = [];

  for (const key of Object.keys(leadPatchColumns) as (keyof PatchLeadInput)[]) {
    if (lead[key] !== undefined) {
      values.push(lead[key]);
      sets.push(`${leadPatchColumns[key]} = $${values.length}`);
    }
  }

  if (sets.length === 0) {
    const current = await pool.query("SELECT * FROM leads WHERE id = $1", [id]);
    return current.rows[0]
      ? mapLeadRow(current.rows[0] as Record<string, unknown>)
      : null;
  }

  values.push(id);
  const result = await pool.query(
    `UPDATE leads
     SET ${sets.join(", ")}, last_activity_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );
  return result.rows[0]
    ? mapLeadRow(result.rows[0] as Record<string, unknown>)
    : null;
};

async function cancelPendingFollowUps(
  client: { query: typeof pool.query },
  leadId: string
): Promise<void> {
  await client.query(
    `UPDATE follow_ups
     SET status = 'Cancelled'
     WHERE lead_id = $1 AND status = 'Pending'`,
    [leadId]
  );
  await client.query(
    `DELETE FROM notifications WHERE lead_id = $1 AND follow_up_id IS NOT NULL`,
    [leadId]
  );
}

export const closeLead = async (
  id: string,
  input: { reason: ClosedReason; note?: string | null },
  viewer: VisibilityActor
): Promise<Lead> => {
  const check = canCloseLead(input.reason);
  if (!check.isValid) throw new AppError(check.error || "Cannot close lead", 400);

  const visible = await getLeadRowById(id, viewer);
  if (!visible) throw new AppError("Lead not found", 404);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await cancelPendingFollowUps(client, id);
    await changeLeadStatus(client, id, "Closed", viewer.id, {
      reason: input.reason,
    });
    const result = await client.query(
      `UPDATE leads
       SET closed_reason = $1,
           closed_note = $2,
           archive_revisit_date = NULL,
           archive_reason = NULL,
           last_activity_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [input.reason, input.note ?? null, id]
    );
    await client.query("COMMIT");
    return mapLeadRow(result.rows[0] as Record<string, unknown>);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const archiveLead = async (
  id: string,
  input: { archiveRevisitDate: string; archiveReason: string },
  viewer: VisibilityActor
): Promise<Lead> => {
  const check = canArchiveLead(input.archiveRevisitDate, input.archiveReason);
  if (!check.isValid) throw new AppError(check.error || "Cannot archive lead", 400);

  const visible = await getLeadRowById(id, viewer);
  if (!visible) throw new AppError("Lead not found", 404);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await cancelPendingFollowUps(client, id);
    await changeLeadStatus(client, id, "Archived", viewer.id, {
      reason: input.archiveReason.trim(),
    });
    const result = await client.query(
      `UPDATE leads
       SET previous_status = $1,
           archive_revisit_date = $2,
           archive_reason = $3,
           closed_reason = NULL,
           closed_note = NULL,
           last_activity_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [visible.status, input.archiveRevisitDate, input.archiveReason.trim(), id]
    );
    await client.query("COMMIT");
    return mapLeadRow(result.rows[0] as Record<string, unknown>);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const reopenLead = async (
  id: string,
  input: { reason: string; followUpDate: string; followUpPurpose: string },
  actorId: string,
  viewer: VisibilityActor
): Promise<{ lead: Lead; followUp: ReturnType<typeof mapFollowUpRow> }> => {
  const check = canReopenLead(input.reason, input.followUpDate, input.followUpPurpose);
  if (!check.isValid) throw new AppError(check.error || "Cannot reopen lead", 400);

  const visible = await getLeadRowById(id, viewer);
  if (!visible) throw new AppError("Lead not found", 404);

  const targetStatus = (visible.previous_status as LeadStatus) || "New";
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await changeLeadStatus(client, id, targetStatus, actorId, {
      reason: input.reason,
    });
    const leadResult = await client.query(
      `UPDATE leads
       SET previous_status = NULL,
           closed_reason = NULL,
           closed_note = NULL,
           archive_revisit_date = NULL,
           archive_reason = NULL,
           last_activity_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [id]
    );
    await client.query(
      `UPDATE follow_ups SET status = 'Cancelled'
       WHERE lead_id = $1 AND status = 'Pending'`,
      [id]
    );
    const fuResult = await client.query(
      `INSERT INTO follow_ups
        (lead_id, due_date, type, purpose, assigned_to_id, created_by_id)
       VALUES ($1, $2, 'Call', $3, $4, $5)
       RETURNING *`,
      [
        id,
        input.followUpDate,
        input.followUpPurpose.trim(),
        leadResult.rows[0].owner_id,
        actorId,
      ]
    );
    await client.query("COMMIT");
    return {
      lead: mapLeadRow(leadResult.rows[0] as Record<string, unknown>),
      followUp: mapFollowUpRow(fuResult.rows[0] as Record<string, unknown>),
    };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const changeLeadOwners = async (input: {
  actor: { id: string; role: "admin" | "consultant"; name: string };
  leadIds: string[];
  newOwnerId: string;
  reason: string;
  movePendingFollowUps: boolean;
}): Promise<{ leads: Lead[]; followUps: ReturnType<typeof mapFollowUpRow>[] }> => {
  if (input.actor.role !== "admin") {
    throw new AppError("Only an Admin can change a lead owner.", 403);
  }

  const usersRes = await pool.query(
    `SELECT id, name, short_name, email, mobile, role, designation, active, avatar_color,
            backup_user_id, on_leave_from, on_leave_to, email_digest_enabled, email_reminders_enabled
     FROM users`
  );
  const leadsRes = await pool.query(`SELECT * FROM leads WHERE id = ANY($1::uuid[])`, [
    input.leadIds,
  ]);
  const fusRes = await pool.query(
    `SELECT * FROM follow_ups WHERE lead_id = ANY($1::uuid[])`,
    [input.leadIds]
  );

  const users = usersRes.rows.map((r) => mapUserRow(r as Record<string, unknown>));
  const leads = leadsRes.rows.map((r) => mapLeadRow(r as Record<string, unknown>));
  const followUps = fusRes.rows.map((r) => mapFollowUpRow(r as Record<string, unknown>));

  const planned = planOwnerChange({
    actor: {
      id: input.actor.id,
      name: input.actor.name,
      shortName: input.actor.name,
      email: "",
      mobile: "",
      role: input.actor.role,
      designation: "",
      active: true,
      avatarColor: "",
    },
    leads,
    users,
    followUps,
    leadIds: input.leadIds,
    newOwnerId: input.newOwnerId,
    reason: input.reason,
    movePendingFollowUps: input.movePendingFollowUps,
    nowIso: new Date().toISOString(),
  });
  if (!planned.ok) throw new AppError(planned.error, 400);

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const lead of planned.leads) {
      if (!input.leadIds.includes(lead.id)) continue;
      await client.query(
        `UPDATE leads SET owner_id = $1, last_activity_at = NOW() WHERE id = $2`,
        [lead.ownerId, lead.id]
      );
    }
    if (input.movePendingFollowUps) {
      for (const fu of planned.followUps) {
        if (fu.status !== "Pending") continue;
        if (!input.leadIds.includes(fu.leadId)) continue;
        await client.query(`UPDATE follow_ups SET assigned_to_id = $1 WHERE id = $2`, [
          fu.assignedToId,
          fu.id,
        ]);
      }
    }
    for (const audit of planned.audits) {
      await client.query(
        `INSERT INTO activity_logs
          (entity_type, entity_id, lead_id, actor_id, action, details, old_value, new_value)
         VALUES ('lead', $1, $1, $2, $3, $4, $5, $6)`,
        [
          audit.leadId,
          input.actor.id,
          audit.action,
          audit.details,
          audit.oldValue ?? null,
          audit.newValue ?? null,
        ]
      );
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }

  const refreshedLeads = await pool.query(`SELECT * FROM leads WHERE id = ANY($1::uuid[])`, [
    input.leadIds,
  ]);
  const refreshedFus = await pool.query(
    `SELECT * FROM follow_ups WHERE lead_id = ANY($1::uuid[])`,
    [input.leadIds]
  );
  return {
    leads: refreshedLeads.rows.map((r) => mapLeadRow(r as Record<string, unknown>)),
    followUps: refreshedFus.rows.map((r) => mapFollowUpRow(r as Record<string, unknown>)),
  };
};
