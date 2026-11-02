import { pool } from "../../db/pool";

export type NewLead = {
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
  createdById: string;
};

const leadColumns: Record<keyof NewLead, string> = {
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
  ownerId: "owner_id",
  createdById: "created_by_id",
};

export const getLeads = async () => {
  const result = await pool.query("SELECT * FROM leads ORDER BY created_at DESC");
  return result.rows;
};

export const getLeadById = async (id: string) => {
  const result = await pool.query("SELECT * FROM leads WHERE id = $1", [id]);
  return result.rows[0] ?? null;
};

export const createLead = async (lead: NewLead) => {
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
      lead.createdById,
    ]
  );
  return result.rows[0];
};


export const updateLead = async (id: string, lead: Partial<NewLead>) => {
  const sets: string[] = [];
  const values: unknown[] = [];

  for (const key of Object.keys(leadColumns) as (keyof NewLead)[]) {
    if (lead[key] !== undefined) {
      values.push(lead[key]);
      sets.push(`${leadColumns[key]} = $${values.length}`);
    }
  }

  if (sets.length === 0) {
    return getLeadById(id);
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