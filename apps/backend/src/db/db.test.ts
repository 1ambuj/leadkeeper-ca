/**
 * Database constraint / migration tests.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: server database tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  // Pool reads DATABASE_URL at import time.
  process.env.DATABASE_URL = testDbUrl;
}

describe('database migrations and constraints', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let runMigrations: () => Promise<{ applied: string[]; skipped: string[] }>;

  const ids = {
    userA: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
    userB: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
    lead: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    fu1: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    fu2: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
  };

  before(async () => {
    const poolMod = await import('./pool');
    const migrateMod = await import('./migrate');
    pool = poolMod.pool;
    runMigrations = migrateMod.runMigrations;

    await runMigrations();
    await runMigrations(); // second pass must be a no-op

    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, avatar_color)
       VALUES
         ($1, 'Test Admin', 'Admin', 'test-admin@example.com', '9000000001', 'admin', 'Admin', 'bg-slate-800'),
         ($2, 'Test Consultant', 'Cons', 'test-cons@example.com', '9000000002', 'consultant', 'Consultant', 'bg-blue-600')
       ON CONFLICT (id) DO NOTHING`,
      [ids.userA, ids.userB]
    );
  });

  after(async () => {
    await pool.query('DELETE FROM notifications WHERE user_id = ANY($1::uuid[])', [
      [ids.userA, ids.userB],
    ]);
    await pool.query('DELETE FROM follow_ups WHERE id = ANY($1::uuid[])', [[ids.fu1, ids.fu2]]);
    await pool.query('DELETE FROM leads WHERE id = $1', [ids.lead]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [[ids.userA, ids.userB]]);
    await pool.end();
  });

  it('runs migrations twice without error', async () => {
    const second = await runMigrations();
    assert.equal(second.applied.length, 0);
    assert.ok(second.skipped.length >= 4);
  });

  it('rejects a second Pending follow-up for the same lead', async () => {
    await pool.query(
      `INSERT INTO leads (
         id, company_name, contact_person, mobile, email, city, source, services,
         priority, status, owner_id, created_by_id
       ) VALUES (
         $1, 'Constraint Co', 'Owner', '9111111111', 'c@example.com', 'Mumbai', 'Referral',
         ARRAY['GST Return & Audit'], 'Warm', 'New', $2, $2
       )
       ON CONFLICT (id) DO NOTHING`,
      [ids.lead, ids.userA]
    );

    await pool.query(
      `INSERT INTO follow_ups (
         id, lead_id, due_date, type, purpose, assigned_to_id, created_by_id, status
       ) VALUES ($1, $2, CURRENT_DATE, 'Call', 'First pending', $3, $3, 'Pending')
       ON CONFLICT (id) DO NOTHING`,
      [ids.fu1, ids.lead, ids.userA]
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO follow_ups (
             id, lead_id, due_date, type, purpose, assigned_to_id, created_by_id, status
           ) VALUES ($1, $2, CURRENT_DATE, 'Call', 'Second pending', $3, $3, 'Pending')`,
          [ids.fu2, ids.lead, ids.userA]
        ),
      (err: unknown) => {
        assert.ok(err && typeof err === 'object' && 'code' in err);
        assert.equal((err as { code: string }).code, '23505');
        return true;
      }
    );
  });

  it('rejects duplicate notification dedupe_key', async () => {
    const dedupe = `test-dedupe-${ids.userA}`;
    await pool.query(
      `INSERT INTO notifications (user_id, type, message, lead_id, dedupe_key)
       VALUES ($1, 'due_today', 'Hello', $2, $3)
       ON CONFLICT (dedupe_key) DO NOTHING`,
      [ids.userA, ids.lead, dedupe]
    );

    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO notifications (user_id, type, message, lead_id, dedupe_key)
           VALUES ($1, 'due_today', 'Hello again', $2, $3)`,
          [ids.userA, ids.lead, dedupe]
        ),
      (err: unknown) => {
        assert.equal((err as { code: string }).code, '23505');
        return true;
      }
    );
  });

  it('allows a lead source not in the old CHECK list', async () => {
    await pool.query(
      `INSERT INTO lead_sources (id, name, active, sort_order)
       VALUES ('src-test-linkedin', 'LinkedIn', TRUE, 99)
       ON CONFLICT (id) DO NOTHING`
    );

    const leadId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb9';
    await pool.query(
      `INSERT INTO leads (
         id, company_name, contact_person, mobile, email, city, source, services,
         priority, status, owner_id, created_by_id
       ) VALUES (
         $1, 'New Source Co', 'Person', '9222222222', NULL, NULL, 'LinkedIn',
         ARRAY['Statutory Audit'], 'Hot', 'New', $2, $2
       )`,
      [leadId, ids.userA]
    );

    const row = await pool.query<{ source: string }>(
      'SELECT source FROM leads WHERE id = $1',
      [leadId]
    );
    assert.equal(row.rows[0]?.source, 'LinkedIn');
    await pool.query('DELETE FROM leads WHERE id = $1', [leadId]);
  });
});
