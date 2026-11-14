import { pool } from '../../db/pool';
import {
  createSessionToken,
  hashSessionToken,
  sessionAbsoluteMs,
  sessionIdleMs,
} from '../../lib/sessionToken';

export type SessionRow = {
  id: string;
  user_id: string;
  token_hash: string;
  created_at: Date;
  expires_at: Date;
  last_seen_at: Date;
  revoked_at: Date | null;
  ip: string | null;
  user_agent: string | null;
};

export async function createSession(input: {
  userId: string;
  ip?: string | null;
  userAgent?: string | null;
}): Promise<{ rawToken: string; session: SessionRow }> {
  const { raw, hash } = createSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + sessionAbsoluteMs());
  const result = await pool.query<SessionRow>(
    `INSERT INTO sessions (user_id, token_hash, created_at, expires_at, last_seen_at, ip, user_agent)
     VALUES ($1, $2, $3, $4, $3, $5, $6)
     RETURNING *`,
    [
      input.userId,
      hash,
      now.toISOString(),
      expiresAt.toISOString(),
      input.ip ?? null,
      input.userAgent ?? null,
    ]
  );
  return { rawToken: raw, session: result.rows[0] };
}

export async function findSessionByRawToken(
  rawToken: string
): Promise<SessionRow | null> {
  const hash = hashSessionToken(rawToken);
  const result = await pool.query<SessionRow>(
    `SELECT * FROM sessions WHERE token_hash = $1 LIMIT 1`,
    [hash]
  );
  return result.rows[0] ?? null;
}

export function sessionIsValid(session: SessionRow, now = new Date()): boolean {
  if (session.revoked_at) return false;
  if (new Date(session.expires_at).getTime() <= now.getTime()) return false;
  const idleLimit = new Date(session.last_seen_at).getTime() + sessionIdleMs();
  if (idleLimit <= now.getTime()) return false;
  return true;
}

/** Bump last_seen_at at most once per minute. */
export async function touchSessionLastSeen(sessionId: string, lastSeenAt: Date): Promise<void> {
  const ageMs = Date.now() - new Date(lastSeenAt).getTime();
  if (ageMs < 60_000) return;
  await pool.query(
    `UPDATE sessions SET last_seen_at = NOW() WHERE id = $1 AND revoked_at IS NULL`,
    [sessionId]
  );
}

export async function revokeSessionByRawToken(rawToken: string): Promise<void> {
  const hash = hashSessionToken(rawToken);
  await pool.query(
    `UPDATE sessions SET revoked_at = NOW()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [hash]
  );
}

export async function revokeAllSessionsForUser(userId: string): Promise<void> {
  await pool.query(
    `UPDATE sessions SET revoked_at = NOW()
     WHERE user_id = $1 AND revoked_at IS NULL`,
    [userId]
  );
}
