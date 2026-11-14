/**
 * Active-user / owner-id checks against Postgres.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { AppError, FieldsValidationError } from './errors';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: active-user DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('active user helpers against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let assertActiveUserId: typeof import('./activeUser').assertActiveUserId;
  let resolveLeadCreateOwnerId: typeof import('./activeUser').resolveLeadCreateOwnerId;

  const ids = {
    active: 'aaaaaaaa-1111-4aaa-8aaa-aaaaaaaaaaa1',
    inactive: 'aaaaaaaa-2222-4aaa-8aaa-aaaaaaaaaaa2',
    admin: 'aaaaaaaa-3333-4aaa-8aaa-aaaaaaaaaaa3',
  };

  before(async () => {
    const poolMod = await import('../db/pool');
    const migrateMod = await import('../db/migrate');
    const mod = await import('./activeUser');
    pool = poolMod.pool;
    assertActiveUserId = mod.assertActiveUserId;
    resolveLeadCreateOwnerId = mod.resolveLeadCreateOwnerId;
    await migrateMod.runMigrations();

    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, avatar_color)
       VALUES
         ($1, 'Active Cons', 'Active', 'active-au@example.com', '9300000001', 'consultant', 'Consultant', TRUE, 'bg-blue-600'),
         ($2, 'Inactive Cons', 'Inactive', 'inactive-au@example.com', '9300000002', 'consultant', 'Consultant', FALSE, 'bg-slate-500'),
         ($3, 'Admin AU', 'Admin', 'admin-au@example.com', '9300000003', 'admin', 'Admin', TRUE, 'bg-slate-800')
       ON CONFLICT (id) DO UPDATE SET active = EXCLUDED.active`,
      [ids.active, ids.inactive, ids.admin]
    );
  });

  after(async () => {
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
      [ids.active, ids.inactive, ids.admin],
    ]);
    await pool.end();
  });

  it('assertActiveUserId rejects inactive users', async () => {
    await assert.rejects(
      () => assertActiveUserId(ids.inactive, 'assignedToId'),
      (err: unknown) => {
        assert.ok(err instanceof FieldsValidationError);
        assert.equal(err.fields.assignedToId, 'User not found or inactive');
        return true;
      }
    );
  });

  it('consultant cannot create with foreign owner; admin can use active owner', async () => {
    await assert.rejects(
      () =>
        resolveLeadCreateOwnerId(
          { id: ids.active, role: 'consultant' },
          ids.admin
        ),
      (err: unknown) => {
        assert.ok(err instanceof AppError);
        assert.equal(err.statusCode, 403);
        return true;
      }
    );

    const ownerId = await resolveLeadCreateOwnerId(
      { id: ids.admin, role: 'admin' },
      ids.active
    );
    assert.equal(ownerId, ids.active);
  });
});
