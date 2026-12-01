import type { Note } from "@shared/types";
import { AppError } from "../../lib/errors";
import { mapNoteRow } from "../../jobs/mappers";
import { pool } from "../../db/pool";
import { resolveLeadEditAccess } from "../../lib/leadEditPermission";
import type { VisibilityActor } from "../../lib/visibleLeads";

export async function listNotes(
  _viewer: VisibilityActor,
  leadId?: string
): Promise<Note[]> {
  const params: unknown[] = [];
  let where = "";
  if (leadId) {
    params.push(leadId);
    where = `WHERE n.lead_id = $1`;
  }

  const result = await pool.query(
    `SELECT n.*, u.name AS author_name
     FROM notes n
     LEFT JOIN users u ON u.id = n.author_id
     ${where}
     ORDER BY n.created_at DESC`,
    params
  );
  return result.rows.map((row) => mapNoteRow(row as Record<string, unknown>));
}

export async function createNote(
  input: { leadId: string; content: string },
  actor: { id: string; name: string; role: "admin" | "consultant" }
): Promise<Note> {
  const access = await resolveLeadEditAccess(input.leadId, {
    id: actor.id,
    role: actor.role,
  });
  if (access.status === "not_found") throw new AppError("Lead not found", 404);
  if (access.status === "forbidden") throw new AppError(access.error, 403);

  const result = await pool.query(
    `INSERT INTO notes (lead_id, author_id, text)
     VALUES ($1, $2, $3)
     RETURNING *`,
    [input.leadId, actor.id, input.content.trim()]
  );
  await pool.query(`UPDATE leads SET last_activity_at = NOW() WHERE id = $1`, [
    input.leadId,
  ]);

  return mapNoteRow({
    ...(result.rows[0] as Record<string, unknown>),
    author_name: actor.name,
  });
}
