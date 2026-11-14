import { pool } from "../../db/pool";
import { AppError } from "../../lib/errors";
import { revokeAllSessionsForUser } from "../auth/sessions.service";

export type NewUser = {
  name: string;
  shortName: string;
  email: string;
  mobile: string;
  role: "consultant" | "admin";
  designation: string;
  active?: boolean;
  avatarColor: string;
  backupUserId?: string | null;
  onLeaveFrom?: string | null;
  onLeaveTo?: string | null;
};

export type ViewerRole = "admin" | "consultant";

/** Admin-facing user row — never includes password_hash. */
const ADMIN_USER_COLUMNS = `
  id, name, short_name, email, mobile, role, designation, active, avatar_color,
  backup_user_id, on_leave_from, on_leave_to, email_digest_enabled, email_reminders_enabled,
  created_at, updated_at
`;

/** Consultant-facing subset — no email, mobile, or secrets. */
const CONSULTANT_USER_COLUMNS = `
  id, name, short_name, role, designation, active, avatar_color, on_leave_from, on_leave_to
`;

function stripPasswordHash<T extends Record<string, unknown>>(row: T): Omit<T, "password_hash"> {
  const { password_hash: _ignored, ...safe } = row as T & { password_hash?: unknown };
  return safe;
}

export const getUsers = async (viewerRole: ViewerRole) => {
  const columns = viewerRole === "admin" ? ADMIN_USER_COLUMNS : CONSULTANT_USER_COLUMNS;
  const result = await pool.query(
    `SELECT ${columns} FROM users ORDER BY name`
  );
  return result.rows.map((row) => stripPasswordHash(row));
};

export const createUser = async (user: NewUser) => {
  const result = await pool.query(
    `INSERT INTO users
      (name, short_name, email, mobile, role, designation, active, avatar_color, backup_user_id, on_leave_from, on_leave_to)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING ${ADMIN_USER_COLUMNS}`,
    [
      user.name,
      user.shortName,
      user.email,
      user.mobile,
      user.role,
      user.designation,
      user.active ?? true,
      user.avatarColor,
      user.backupUserId ?? null,
      user.onLeaveFrom ?? null,
      user.onLeaveTo ?? null,
    ]
  );
  return stripPasswordHash(result.rows[0]);
};

/**
 * Set active flag. When deactivating, revoke every live session for that user.
 */
export const setUserActive = async (userId: string, active: boolean) => {
  const result = await pool.query(
    `UPDATE users SET active = $1, updated_at = NOW() WHERE id = $2
     RETURNING ${ADMIN_USER_COLUMNS}`,
    [active, userId]
  );
  if (!result.rows[0]) {
    throw new AppError("User not found", 404);
  }
  if (!active) {
    await revokeAllSessionsForUser(userId);
  }
  return stripPasswordHash(result.rows[0]);
};
