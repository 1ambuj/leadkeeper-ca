import type { ImportHistoryRecord } from "@shared/types";
import { mapImportHistoryRow } from "../../jobs/mappers";
import { pool } from "../../db/pool";

export async function listImportHistory(
  viewer: { id: string; role: "admin" | "consultant" }
): Promise<ImportHistoryRecord[]> {
  const result =
    viewer.role === "admin"
      ? await pool.query(
          `SELECT i.*, COALESCE(u.name, '') AS user_name
           FROM import_history i
           LEFT JOIN users u ON u.id = i.user_id
           ORDER BY i.created_at DESC
           LIMIT 200`
        )
      : await pool.query(
          `SELECT i.*, COALESCE(u.name, '') AS user_name
           FROM import_history i
           LEFT JOIN users u ON u.id = i.user_id
           WHERE i.user_id = $1
           ORDER BY i.created_at DESC
           LIMIT 200`,
          [viewer.id]
        );
  return result.rows.map((row) => mapImportHistoryRow(row as Record<string, unknown>));
}

export async function addImportHistory(input: {
  fileName: string;
  fileHash: string;
  importedCount: number;
  skippedCount: number;
  errorCount: number;
  userId: string;
  userName: string;
}): Promise<ImportHistoryRecord> {
  const result = await pool.query(
    `INSERT INTO import_history
      (file_name, file_hash, user_id, imported, skipped, errored)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING *`,
    [
      input.fileName,
      input.fileHash,
      input.userId,
      input.importedCount,
      input.skippedCount,
      input.errorCount,
    ]
  );
  return mapImportHistoryRow({
    ...(result.rows[0] as Record<string, unknown>),
    user_name: input.userName,
  });
}
