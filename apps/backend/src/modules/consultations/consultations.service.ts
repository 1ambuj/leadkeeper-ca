import type { Consultation, LeadStatus } from "@shared/types";
import { mapConsultationRow } from "../../jobs/mappers";
import { changeLeadStatus } from "../../lib/changeLeadStatus";
import { pool } from "../../db/pool";
import type { VisibilityActor } from "../../lib/visibleLeads";
import { getLeadById } from "../leads/leads.service";

export type ConsultationMode = "Call" | "Meeting" | "Video";

/** Client-facing create payload — conductedById comes from the session. */
export type CreateConsultationInput = {
  dateTime?: string | null;
  mode: ConsultationMode;
  attendees?: string;
  requirementsCaptured?: string;
  documentsReceived?: string;
  notes?: string;
  nextFollowUpDate: string;
  nextFollowUpPurpose: string;
  nextFollowUpType?: "Call" | "Meeting" | null;
  snoozeReason?: string | null;
};

/** @deprecated Prefer CreateConsultationInput + actor. */
export type NewConsultation = CreateConsultationInput & { conductedById: string };

const SNOOZE_LIMIT_WITHOUT_REASON = 3;

export const getConsultationsByLeadId = async (
  leadId: string,
  viewer: VisibilityActor
): Promise<Consultation[] | null> => {
  const lead = await getLeadById(leadId, viewer);
  if (!lead) return null;

  const result = await pool.query(
    "SELECT * FROM consultations WHERE lead_id = $1 ORDER BY created_at DESC",
    [leadId]
  );
  return result.rows.map((row) => mapConsultationRow(row as Record<string, unknown>));
};

export const createConsultation = async (
  leadId: string,
  input: CreateConsultationInput,
  actor: { id: string; name: string },
  viewer: VisibilityActor
) => {
  const visibleLead = await getLeadById(leadId, viewer);
  if (!visibleLead) return null;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const leadResult = await client.query("SELECT * FROM leads WHERE id = $1 FOR UPDATE", [leadId]);
    const lead = leadResult.rows[0];
    if (!lead) {
      await client.query("ROLLBACK");
      return null;
    }

    const consultation = await client.query(
      `INSERT INTO consultations
        (lead_id, conducted_by_id, conducted_by_name, date_time, mode, attendees, requirements_captured, documents_received, notes)
       VALUES ($1, $2, $3, COALESCE($4::timestamptz, NOW()), $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        leadId,
        actor.id,
        actor.name,
        input.dateTime ?? null,
        input.mode,
        input.attendees ?? "",
        input.requirementsCaptured ?? "",
        input.documentsReceived ?? "",
        input.notes ?? "",
      ]
    );

    const nextStatus = (lead.status === "New" ? "Consultation" : lead.status) as LeadStatus;
    await changeLeadStatus(client, leadId, nextStatus, actor.id);

    const followUpType = input.nextFollowUpType ?? (input.mode === "Call" ? "Call" : "Meeting");
    const pending = await client.query(
      "SELECT * FROM follow_ups WHERE lead_id = $1 AND status = 'Pending' FOR UPDATE",
      [leadId]
    );
    const existing = pending.rows[0];

    if (existing && existing.snooze_count >= SNOOZE_LIMIT_WITHOUT_REASON && !input.snoozeReason?.trim()) {
      await client.query("ROLLBACK");
      const error = new Error("A reason is required before this follow-up can be moved again.");
      throw Object.assign(error, { statusCode: 400 });
    }

    if (existing) {
      const note = input.snoozeReason?.trim()
        ? existing.outcome_note
          ? `${existing.outcome_note}; Rescheduled: ${input.snoozeReason.trim()}`
          : `Rescheduled: ${input.snoozeReason.trim()}`
        : existing.outcome_note;
      await client.query(
        `UPDATE follow_ups
         SET due_date = $1, purpose = $2, type = $3, snooze_count = snooze_count + 1, outcome_note = $4
         WHERE id = $5`,
        [input.nextFollowUpDate, input.nextFollowUpPurpose, followUpType, note, existing.id]
      );
    } else {
      await client.query(
        `INSERT INTO follow_ups
          (lead_id, due_date, type, purpose, assigned_to_id, created_by_id)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [leadId, input.nextFollowUpDate, followUpType, input.nextFollowUpPurpose, lead.owner_id, actor.id]
      );
    }

    await client.query("COMMIT");
    return mapConsultationRow(consultation.rows[0] as Record<string, unknown>);
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The transaction is already closed when we rolled back on purpose.
    }
    throw error;
  } finally {
    client.release();
  }
};
