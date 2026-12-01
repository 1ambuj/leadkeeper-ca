import type { User } from "@shared/types";
import { pool } from "../../db/pool";
import { AppError } from "../../lib/errors";
import { mapUserRow } from "../../jobs/mappers";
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
  notificationPreferences?: {
    emailDigest?: boolean;
    emailReminders?: boolean;
  };
};

export type ViewerRole = "admin" | "consultant";

const ADMIN_USER_COLUMNS = `
  id, name, short_name, email, mobile, role, designation, active, avatar_color,
  backup_user_id, on_leave_from, on_leave_to, email_digest_enabled, email_reminders_enabled,
  created_at, updated_at
`;

const CONSULTANT_USER_COLUMNS = `
  id, name, short_name, email, mobile, role, designation, active, avatar_color,
  backup_user_id, on_leave_from, on_leave_to, email_digest_enabled, email_reminders_enabled
`;

export const getUsers = async (viewerRole: ViewerRole): Promise<User[]> => {
  const columns = viewerRole === "admin" ? ADMIN_USER_COLUMNS : CONSULTANT_USER_COLUMNS;
  const result = await pool.query(`SELECT ${columns} FROM users ORDER BY name`);
  return result.rows.map((row) => mapUserRow(row as Record<string, unknown>));
};

export const getUserById = async (id: string): Promise<User | null> => {
  const result = await pool.query(
    `SELECT ${ADMIN_USER_COLUMNS} FROM users WHERE id = $1`,
    [id]
  );
  return result.rows[0]
    ? mapUserRow(result.rows[0] as Record<string, unknown>)
    : null;
};

export const createUser = async (user: NewUser): Promise<User> => {
  const result = await pool.query(
    `INSERT INTO users
      (name, short_name, email, mobile, role, designation, active, avatar_color, backup_user_id, on_leave_from, on_leave_to,
       email_digest_enabled, email_reminders_enabled)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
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
      user.notificationPreferences?.emailDigest ?? true,
      user.notificationPreferences?.emailReminders ?? true,
    ]
  );
  return mapUserRow(result.rows[0] as Record<string, unknown>);
};

export const updateUser = async (
  userId: string,
  updates: Partial<NewUser> & {
    notificationPreferences?: { emailDigest?: boolean; emailReminders?: boolean };
  }
): Promise<User> => {
  const sets: string[] = [];
  const values: unknown[] = [];

  const push = (column: string, value: unknown) => {
    values.push(value);
    sets.push(`${column} = $${values.length}`);
  };

  if (updates.name !== undefined) push("name", updates.name);
  if (updates.shortName !== undefined) push("short_name", updates.shortName);
  if (updates.email !== undefined) push("email", updates.email);
  if (updates.mobile !== undefined) push("mobile", updates.mobile);
  if (updates.role !== undefined) push("role", updates.role);
  if (updates.designation !== undefined) push("designation", updates.designation);
  if (updates.avatarColor !== undefined) push("avatar_color", updates.avatarColor);
  if (updates.backupUserId !== undefined) push("backup_user_id", updates.backupUserId);
  if (updates.onLeaveFrom !== undefined) push("on_leave_from", updates.onLeaveFrom);
  if (updates.onLeaveTo !== undefined) push("on_leave_to", updates.onLeaveTo);
  if (updates.notificationPreferences?.emailDigest !== undefined) {
    push("email_digest_enabled", updates.notificationPreferences.emailDigest);
  }
  if (updates.notificationPreferences?.emailReminders !== undefined) {
    push("email_reminders_enabled", updates.notificationPreferences.emailReminders);
  }

  if (updates.active !== undefined) {
    push("active", updates.active);
  }

  if (sets.length === 0) {
    const existing = await getUserById(userId);
    if (!existing) throw new AppError("User not found", 404);
    return existing;
  }

  values.push(userId);
  const result = await pool.query(
    `UPDATE users SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING ${ADMIN_USER_COLUMNS}`,
    values
  );
  if (!result.rows[0]) throw new AppError("User not found", 404);

  if (updates.active === false) {
    await revokeAllSessionsForUser(userId);
  }

  return mapUserRow(result.rows[0] as Record<string, unknown>);
};

export const setUserActive = async (userId: string, active: boolean): Promise<User> => {
  return updateUser(userId, { active });
};
