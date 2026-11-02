import { pool } from "../../db/pool";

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

export const getUsers = async () => {
  const result = await pool.query("SELECT * FROM users ORDER BY name");
  return result.rows;
};

export const createUser = async (user: NewUser) => {
  const result = await pool.query(
    `INSERT INTO users
      (name, short_name, email, mobile, role, designation, active, avatar_color, backup_user_id, on_leave_from, on_leave_to)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING *`,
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
  return result.rows[0];
};
