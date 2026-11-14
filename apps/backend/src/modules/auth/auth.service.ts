import { pool } from '../../db/pool';
import { AppError } from '../../lib/errors';
import { verifyPassword } from '../../lib/password';
import {
  applyFailedLoginAttempt,
  isCurrentlyLocked,
  resetLockoutState,
} from '../../lib/sessionToken';
import { createSession, revokeAllSessionsForUser } from './sessions.service';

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
  failed_login_count: number;
  locked_until: Date | null;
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

export async function findUserByEmail(email: string): Promise<UserAuthRow | null> {
  const result = await pool.query<UserAuthRow>(
    `SELECT id, name, email, role, designation, active, password_hash,
            failed_login_count, locked_until
     FROM users
     WHERE lower(email) = lower($1)
     LIMIT 1`,
    [email.trim()]
  );
  return result.rows[0] ?? null;
}

export async function findUserById(id: string): Promise<UserAuthRow | null> {
  const result = await pool.query<UserAuthRow>(
    `SELECT id, name, email, role, designation, active, password_hash,
            failed_login_count, locked_until
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );
  return result.rows[0] ?? null;
}

async function persistLockout(
  userId: string,
  state: { failedLoginCount: number; lockedUntil: Date | null }
): Promise<void> {
  await pool.query(
    `UPDATE users
     SET failed_login_count = $1,
         locked_until = $2,
         updated_at = NOW()
     WHERE id = $3`,
    [state.failedLoginCount, state.lockedUntil?.toISOString() ?? null, userId]
  );
}

export async function loginWithPassword(
  email: string,
  password: string,
  meta?: { ip?: string | null; userAgent?: string | null }
): Promise<{ user: AuthUserDto; token: string }> {
  const user = await findUserByEmail(email);

  // Same generic 401 for unknown email (do not leak existence).
  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (isCurrentlyLocked(user.locked_until)) {
    throw new AppError(
      'Too many failed login attempts. Try again after the lockout period.',
      429
    );
  }

  if (!user.active) {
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
    const next = applyFailedLoginAttempt({
      failedLoginCount: user.failed_login_count ?? 0,
      lockedUntil: user.locked_until,
    });
    await persistLockout(user.id, {
      failedLoginCount: next.failedLoginCount,
      lockedUntil: next.lockedUntil,
    });
    if (next.justLocked) {
      throw new AppError(
        'Too many failed login attempts. Try again after the lockout period.',
        429
      );
    }
    throw new AppError('Invalid email or password', 401);
  }

  const cleared = resetLockoutState();
  await persistLockout(user.id, cleared);

  const { rawToken } = await createSession({
    userId: user.id,
    ip: meta?.ip ?? null,
    userAgent: meta?.userAgent ?? null,
  });

  return { user: toDto(user), token: rawToken };
}

export async function getSessionUser(userId: string): Promise<AuthUserDto> {
  const user = await findUserById(userId);
  if (!user || !user.active) {
    throw new AppError('Session invalid', 401);
  }
  return toDto(user);
}

/** When a user is deactivated, kill every live session. */
export async function onUserDeactivated(userId: string): Promise<void> {
  await revokeAllSessionsForUser(userId);
}
