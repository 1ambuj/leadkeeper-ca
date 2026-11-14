/**
 * Session + lockout integration tests against Postgres.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../lib/errors';
import { ACCESS_COOKIE_NAME } from '../../lib/sessionToken';
import { hashPassword } from '../../lib/password';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: auth session/lockout DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

function mockReq(partial: Record<string, unknown> = {}) {
  return {
    cookies: {},
    ...partial,
  } as import('express').Request;
}

function captureNext() {
  let err: unknown;
  const next = ((e?: unknown) => {
    err = e;
  }) as import('express').NextFunction;
  return { next, getErr: () => err };
}

describe('auth sessions and lockout against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let requireAuth: typeof import('../../middleware/requireAuth').requireAuth;
  let loginWithPassword: typeof import('./auth.service').loginWithPassword;
  let createSession: typeof import('./sessions.service').createSession;
  let revokeSessionByRawToken: typeof import('./sessions.service').revokeSessionByRawToken;

  const userId = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
  const email = 'session-lockout-test@example.com';
  const password = 'SessionTest@1';

  before(async () => {
    const poolMod = await import('../../db/pool');
    const migrateMod = await import('../../db/migrate');
    const authMw = await import('../../middleware/requireAuth');
    const authSvc = await import('./auth.service');
    const sess = await import('./sessions.service');
    pool = poolMod.pool;
    requireAuth = authMw.requireAuth;
    loginWithPassword = authSvc.loginWithPassword;
    createSession = sess.createSession;
    revokeSessionByRawToken = sess.revokeSessionByRawToken;
    await migrateMod.runMigrations();

    const passwordHash = await hashPassword(password);
    await pool.query(
      `INSERT INTO users (
         id, name, short_name, email, mobile, role, designation, active, avatar_color, password_hash,
         failed_login_count, locked_until
       ) VALUES (
         $1, 'Session Tester', 'Sess', $2, '9400000001', 'consultant', 'Consultant', TRUE, 'bg-blue-600', $3,
         0, NULL
       )
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         active = TRUE,
         password_hash = EXCLUDED.password_hash,
         failed_login_count = 0,
         locked_until = NULL`,
      [userId, email, passwordHash]
    );
  });

  after(async () => {
    await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  });

  async function resetUserLockout() {
    await pool.query(
      `UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = $1`,
      [userId]
    );
  }

  it('returns 401 for a revoked session', async () => {
    const { rawToken, session } = await createSession({ userId });
    await revokeSessionByRawToken(rawToken);

    const req = mockReq({ cookies: { [ACCESS_COOKIE_NAME]: rawToken } });
    const { next, getErr } = captureNext();
    await requireAuth(req, {} as import('express').Response, next);
    const err = getErr() as AppError;
    assert.ok(err instanceof AppError);
    assert.equal(err.statusCode, 401);

    await pool.query('DELETE FROM sessions WHERE id = $1', [session.id]);
  });

  it('returns 401 for an expired session', async () => {
    const raw = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(raw, 'utf8').digest('hex');
    const past = new Date(Date.now() - 60_000).toISOString();
    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO sessions (user_id, token_hash, created_at, expires_at, last_seen_at)
       VALUES ($1, $2, $3, $3, NOW())
       RETURNING id`,
      [userId, hash, past]
    );

    const req = mockReq({ cookies: { [ACCESS_COOKIE_NAME]: raw } });
    const { next, getErr } = captureNext();
    await requireAuth(req, {} as import('express').Response, next);
    assert.equal((getErr() as AppError).statusCode, 401);

    await pool.query('DELETE FROM sessions WHERE id = $1', [inserted.rows[0].id]);
  });

  it('returns 401 for an idle session', async () => {
    const raw = randomBytes(32).toString('base64url');
    const hash = createHash('sha256').update(raw, 'utf8').digest('hex');
    const idlePast = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
    const future = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO sessions (user_id, token_hash, created_at, expires_at, last_seen_at)
       VALUES ($1, $2, NOW(), $3, $4)
       RETURNING id`,
      [userId, hash, future, idlePast]
    );

    const req = mockReq({ cookies: { [ACCESS_COOKIE_NAME]: raw } });
    const { next, getErr } = captureNext();
    await requireAuth(req, {} as import('express').Response, next);
    assert.equal((getErr() as AppError).statusCode, 401);

    await pool.query('DELETE FROM sessions WHERE id = $1', [inserted.rows[0].id]);
  });

  it('locks the account after 5 wrong passwords', async () => {
    await resetUserLockout();
    for (let i = 0; i < 4; i++) {
      await assert.rejects(
        () => loginWithPassword(email, 'wrong-password'),
        (err: unknown) => {
          assert.ok(err instanceof AppError);
          assert.equal(err.statusCode, 401);
          return true;
        }
      );
    }
    await assert.rejects(
      () => loginWithPassword(email, 'wrong-password'),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 429);
        return true;
      }
    );

    // Even the correct password is rejected while locked.
    await assert.rejects(
      () => loginWithPassword(email, password),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 429);
        return true;
      }
    );
  });

  it('allows a correct password after the lock time has passed', async () => {
    await pool.query(
      `UPDATE users
       SET failed_login_count = 5,
           locked_until = NOW() - INTERVAL '1 minute'
       WHERE id = $1`,
      [userId]
    );

    const result = await loginWithPassword(email, password);
    assert.equal(result.user.id, userId);
    assert.ok(result.token.length > 20);

    const row = await pool.query<{ failed_login_count: number; locked_until: Date | null }>(
      `SELECT failed_login_count, locked_until FROM users WHERE id = $1`,
      [userId]
    );
    assert.equal(row.rows[0].failed_login_count, 0);
    assert.equal(row.rows[0].locked_until, null);

    await revokeSessionByRawToken(result.token);
  });
});
