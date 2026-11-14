/**
 * Route-level edit permission / field safety against Postgres.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: lead-edit DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('lead edit access against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let resolveLeadEditAccess: typeof import('./leadEditPermission').resolveLeadEditAccess;

  const ids = {
    owner: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    assignee: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
    stranger: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3',
    lead: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    fu: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
  };

  before(async () => {
    const poolMod = await import('../db/pool');
    const migrateMod = await import('../db/migrate');
    const editMod = await import('./leadEditPermission');
    pool = poolMod.pool;
    resolveLeadEditAccess = editMod.resolveLeadEditAccess;
    await migrateMod.runMigrations();

    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, avatar_color)
       VALUES
         ($1, 'Edit Owner', 'Owner', 'edit-owner@example.com', '9200000001', 'consultant', 'Consultant', TRUE, 'bg-blue-600'),
         ($2, 'Edit Assign', 'Assign', 'edit-assign@example.com', '9200000002', 'consultant', 'Consultant', TRUE, 'bg-emerald-600'),
         ($3, 'Edit Stranger', 'Stranger', 'edit-stranger@example.com', '9200000003', 'consultant', 'Consultant', TRUE, 'bg-purple-600')
       ON CONFLICT (id) DO NOTHING`,
      [ids.owner, ids.assignee, ids.stranger]
    );

    await pool.query(
      `INSERT INTO leads (
         id, company_name, contact_person, mobile, email, city, source, services,
         priority, status, owner_id, created_by_id
       ) VALUES (
         $1, 'Edit Co', 'Contact', '9211111111', 'edit@co.test', 'Mumbai', 'Manual',
         ARRAY['GST'], 'Warm', 'New', $2, $2
       )
       ON CONFLICT (id) DO UPDATE SET owner_id = EXCLUDED.owner_id`,
      [ids.lead, ids.owner]
    );

    await pool.query(
      `INSERT INTO follow_ups (
         id, lead_id, due_date, type, purpose, assigned_to_id, created_by_id, status
       ) VALUES (
         $1, $2, '2026-10-15', 'Call', 'Call', $3, $4, 'Pending'
       )
       ON CONFLICT (id) DO UPDATE SET assigned_to_id = EXCLUDED.assigned_to_id, status = 'Pending'`,
      [ids.fu, ids.lead, ids.assignee, ids.owner]
    );
  });

  after(async () => {
    await pool.query('DELETE FROM follow_ups WHERE id = $1', [ids.fu]);
    await pool.query('DELETE FROM leads WHERE id = $1', [ids.lead]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
      [ids.owner, ids.assignee, ids.stranger],
    ]);
    await pool.end();
  });

  it('owner and assignee are allowed; stranger gets not_found (not visible)', async () => {
    const asOwner = await resolveLeadEditAccess(ids.lead, {
      id: ids.owner,
      role: 'consultant',
    });
    assert.equal(asOwner.status, 'allowed');

    const asAssignee = await resolveLeadEditAccess(ids.lead, {
      id: ids.assignee,
      role: 'consultant',
    });
    assert.equal(asAssignee.status, 'allowed');

    const asStranger = await resolveLeadEditAccess(ids.lead, {
      id: ids.stranger,
      role: 'consultant',
    });
    assert.equal(asStranger.status, 'not_found');
  });
});
