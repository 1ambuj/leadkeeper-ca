import { pool } from '../../db/pool';
import { AppError } from '../../lib/errors';
import { signAccessToken, type AccessTokenPayload } from '../../lib/jwt';
import { verifyPassword } from '../../lib/password';

export type AuthUserDto = {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'consultant';
  designation: string;
  active: boolean;
};

type UserAuthRow = {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'consultant';
  designation: string;
  active: boolean;
  password_hash: string | null;
};

function toDto(row: UserAuthRow): AuthUserDto {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    designation: row.designation,
    active: row.active,
  };
}

function toPayload(row: UserAuthRow): AccessTokenPayload {
  return {
    sub: row.id,
    email: row.email,
    role: row.role,
    name: row.name,
  };
}

export async function findUserByEmail(email: string): Promise<UserAuthRow | null> {
  const result = await pool.query<UserAuthRow>(
    `SELECT id, name, email, role, designation, active, password_hash
     FROM users
     WHERE lower(email) = lower($1)
     LIMIT 1`,
    [email.trim()]
  );
  return result.rows[0] ?? null;
}

export async function findUserById(id: string): Promise<UserAuthRow | null> {
  const result = await pool.query<UserAuthRow>(
    `SELECT id, name, email, role, designation, active, password_hash
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}

export async function loginWithPassword(
  email: string,
  password: string
): Promise<{ user: AuthUserDto; token: string }> {
  const user = await findUserByEmail(email);
  if (!user || !user.active) {
    throw new AppError('Invalid email or password', 401);
  }
  if (!user.password_hash) {
    throw new AppError(
      'This account has no password set. Re-run database seed in development.',
      401
    );
  }
  const ok = await verifyPassword(password, user.password_hash);
  if (!ok) {
    throw new AppError('Invalid email or password', 401);
  }
  const token = signAccessToken(toPayload(user));
  return { user: toDto(user), token };
}

export async function getSessionUser(userId: string): Promise<AuthUserDto> {
  const user = await findUserById(userId);
  if (!user || !user.active) {
    throw new AppError('Session invalid', 401);
  }
  return toDto(user);
}
