import { pool } from "../../db/pool";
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
};

export const getLeads = async (viewer: VisibilityActor) => {
  const vis = visibleLeadsCondition(viewer, "leads", 1);
  const result = await pool.query(
    `SELECT leads.*
     FROM leads
     WHERE ${vis.sql}
     ORDER BY leads.created_at DESC`,
    vis.params
  );
  return result.rows;
};

export const getLeadById = async (id: string, viewer: VisibilityActor) => {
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

export const createLead = async (lead: CreateLeadInput, createdById: string) => {
  const result = await pool.query(
    `INSERT INTO leads
      (company_name, contact_person, mobile, email, pan, city, source, referred_by, services, priority, owner_id, created_by_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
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
    ]
  );
  return result.rows[0];
};

export const updateLead = async (id: string, lead: Partial<PatchLeadInput>) => {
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
    return current.rows[0] ?? null;
  }

  values.push(id);
  const result = await pool.query(
    `UPDATE leads
     SET ${sets.join(", ")}, last_activity_at = NOW()
     WHERE id = $${values.length}
     RETURNING *`,
    values
  );
  return result.rows[0] ?? null;
};
