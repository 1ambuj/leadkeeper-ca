/**
 * Auth middleware unit tests (no DB required unless TEST_DATABASE_URL is set).
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { NextFunction, Request, Response } from 'express';
import { PROTECTED_API_MOUNTS } from '../apiMounts';
import { requireAdmin, requireAuth, type RequestUser } from './requireAuth';
import { ACCESS_COOKIE_NAME, createSessionToken } from '../lib/sessionToken';

function mockReq(partial: Partial<Request> = {}): Request {
  return {
    cookies: {},
    ...partial,
  } as Request;
}

function captureNext(): { next: NextFunction; getErr: () => unknown } {
  let err: unknown;
  const next = ((e?: unknown) => {
    err = e;
  }) as NextFunction;
  return { next, getErr: () => err };
}

function assertHttpError(err: unknown, statusCode: number, message: string) {
  assert.ok(err && typeof err === 'object');
  const e = err as { statusCode?: number; message?: string };
  assert.equal(e.statusCode, statusCode);
  assert.equal(e.message, message);
}

describe('requireAuth (no database)', () => {
  it('returns 401 when the access cookie is missing', async () => {
    const req = mockReq({ cookies: {} });
    const { next, getErr } = captureNext();
    await requireAuth(req, {} as Response, next);
    assertHttpError(getErr(), 401, 'Authentication required');
    assert.equal(req.user, undefined);
  });
});

describe('requireAdmin (no database)', () => {
  it('returns 403 for a consultant', () => {
    const req = mockReq({
      user: {
        id: 'u-consultant',
        role: 'consultant',
        active: true,
        name: 'Amit',
      } satisfies RequestUser,
    });
    const { next, getErr } = captureNext();
    requireAdmin(req, {} as Response, next);
    assertHttpError(getErr(), 403, 'Admin access required');
  });

  it('allows an admin through', () => {
    const req = mockReq({
      user: {
        id: 'u-admin',
        role: 'admin',
        active: true,
        name: 'Sharma',
      } satisfies RequestUser,
    });
    const { next, getErr } = captureNext();
    requireAdmin(req, {} as Response, next);
    assert.equal(getErr(), undefined);
  });
});

describe('protected API mounts', () => {
  it('lists every non-auth /api router mount in one place', () => {
    assert.deepEqual([...PROTECTED_API_MOUNTS], [
      '/api/users',
      '/api/leads/:leadId/consultations',
      '/api/leads',
      '/api/follow-ups',
      '/api/jobs',
      '/api/notifications',
      '/api/settings',
      '/api/notes',
      '/api/activity-logs',
      '/api/email-outbox',
      '/api/import-history',
      '/api/services',
      '/api/targets',
      '/api/dashboard',
    ]);
    for (const mount of PROTECTED_API_MOUNTS) {
      assert.ok(mount.startsWith('/api/'));
      assert.notEqual(mount, '/api/auth');
    }
  });
});

const testDbUrl = process.env.TEST_DATABASE_URL;

describe('requireAuth inactive user', { skip: !testDbUrl }, () => {
  it('returns 401 when the DB user is inactive', async () => {
    process.env.DATABASE_URL = testDbUrl;
    const { pool } = await import('../db/pool');
    const { runMigrations } = await import('../db/migrate');
    await runMigrations();

    const inactiveId = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';

    await pool.query(
      `INSERT INTO users (
         id, name, short_name, email, mobile, role, designation, active, avatar_color
       ) VALUES (
         $1, 'Inactive User', 'Inactive', 'inactive-auth-test@example.com', '9000000099',
         'consultant', 'Consultant', FALSE, 'bg-slate-500'
       )
       ON CONFLICT (id) DO UPDATE SET active = FALSE`,
      [inactiveId]
    );

    const { raw, hash } = createSessionToken();
    const expires = new Date(Date.now() + 12 * 60 * 60 * 1000).toISOString();
    await pool.query(
      `INSERT INTO sessions (user_id, token_hash, expires_at, last_seen_at)
       VALUES ($1, $2, $3, NOW())`,
      [inactiveId, hash, expires]
    );

    const req = mockReq({ cookies: { [ACCESS_COOKIE_NAME]: raw } });
    const { next, getErr } = captureNext();
    await requireAuth(req, {} as Response, next);

    assertHttpError(getErr(), 401, 'Authentication required');

    await pool.query('DELETE FROM sessions WHERE user_id = $1', [inactiveId]);
    await pool.query('DELETE FROM users WHERE id = $1', [inactiveId]);
  });
});
