/**
 * Visibility integration tests against Postgres.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: visible-leads DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('visible leads against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let getLeads: typeof import('../modules/leads/leads.service').getLeads;
  let getLeadById: typeof import('../modules/leads/leads.service').getLeadById;
  let getUsers: typeof import('../modules/users/users.service').getUsers;

  const ids = {
    admin: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    owner: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2',
    assignee: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3',
    stranger: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4',
    leadOwned: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
    leadAssigned: 'ffffffff-ffff-4fff-8fff-fffffffffff2',
    leadHidden: 'ffffffff-ffff-4fff-8fff-fffffffffff3',
    fuAssigned: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeee1',
  };

  before(async () => {
    const poolMod = await import('../db/pool');
    const migrateMod = await import('../db/migrate');
    const leadsMod = await import('../modules/leads/leads.service');
    const usersMod = await import('../modules/users/users.service');
    pool = poolMod.pool;
    getLeads = leadsMod.getLeads;
    getLeadById = leadsMod.getLeadById;
    getUsers = usersMod.getUsers;

    await migrateMod.runMigrations();

    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, avatar_color, password_hash)
       VALUES
         ($1, 'Vis Admin', 'Admin', 'vis-admin@example.com', '9100000001', 'admin', 'Admin', TRUE, 'bg-slate-800', 'x'),
         ($2, 'Vis Owner', 'Owner', 'vis-owner@example.com', '9100000002', 'consultant', 'Consultant', TRUE, 'bg-blue-600', 'x'),
         ($3, 'Vis Assignee', 'Assign', 'vis-assign@example.com', '9100000003', 'consultant', 'Consultant', TRUE, 'bg-emerald-600', 'x'),
         ($4, 'Vis Stranger', 'Stranger', 'vis-stranger@example.com', '9100000004', 'consultant', 'Consultant', TRUE, 'bg-purple-600', 'x')
       ON CONFLICT (id) DO UPDATE SET active = TRUE, password_hash = 'x'`,
      [ids.admin, ids.owner, ids.assignee, ids.stranger]
    );

    for (const [leadId, ownerId, company] of [
      [ids.leadOwned, ids.owner, 'Owned Co'],
      [ids.leadAssigned, ids.owner, 'Assigned Co'],
      [ids.leadHidden, ids.owner, 'Hidden Co'],
    ] as const) {
      await pool.query(
        `INSERT INTO leads (
           id, company_name, contact_person, mobile, email, city, source, services,
           priority, status, owner_id, created_by_id
         ) VALUES (
           $1, $2, 'Contact', '9111111111', $3, 'Mumbai', 'Manual', ARRAY['GST'],
           'Warm', 'New', $4, $4
         )
         ON CONFLICT (id) DO UPDATE SET owner_id = EXCLUDED.owner_id, company_name = EXCLUDED.company_name`,
        [leadId, company, `${leadId}@ex.com`, ownerId]
      );
    }

    await pool.query(
      `INSERT INTO follow_ups (
         id, lead_id, due_date, type, purpose, assigned_to_id, created_by_id, status
       ) VALUES (
         $1, $2, '2026-10-15', 'Call', 'Call them', $3, $4, 'Pending'
       )
       ON CONFLICT (id) DO UPDATE SET assigned_to_id = EXCLUDED.assigned_to_id, status = 'Pending'`,
      [ids.fuAssigned, ids.leadAssigned, ids.assignee, ids.owner]
    );
  });

  after(async () => {
    await pool.query('DELETE FROM follow_ups WHERE id = $1', [ids.fuAssigned]);
    await pool.query('DELETE FROM leads WHERE id = ANY($1::uuid[])', [
      [ids.leadOwned, ids.leadAssigned, ids.leadHidden],
    ]);
    await pool.query('DELETE FROM users WHERE id = ANY($1::uuid[])', [
      [ids.admin, ids.owner, ids.assignee, ids.stranger],
    ]);
    await pool.end();
  });

  it('admin sees all seeded visibility leads', async () => {
    const rows = await getLeads({ id: ids.admin, role: 'admin' });
    const idsFound = new Set(rows.map((r: { id: string }) => r.id));
    assert.ok(idsFound.has(ids.leadOwned));
    assert.ok(idsFound.has(ids.leadAssigned));
    assert.ok(idsFound.has(ids.leadHidden));
  });

  it('consultant sees owned leads plus pending-assigned leads only', async () => {
    const asOwner = await getLeads({ id: ids.owner, role: 'consultant' });
    const ownerIds = new Set(asOwner.map((r: { id: string }) => r.id));
    assert.ok(ownerIds.has(ids.leadOwned));
    assert.ok(ownerIds.has(ids.leadAssigned));
    assert.ok(ownerIds.has(ids.leadHidden)); // owns all three

    const asAssignee = await getLeads({ id: ids.assignee, role: 'consultant' });
    const assigneeIds = new Set(asAssignee.map((r: { id: string }) => r.id));
    assert.ok(assigneeIds.has(ids.leadAssigned));
    assert.equal(assigneeIds.has(ids.leadOwned), false);
    assert.equal(assigneeIds.has(ids.leadHidden), false);

    const asStranger = await getLeads({ id: ids.stranger, role: 'consultant' });
    const strangerIds = new Set(asStranger.map((r: { id: string }) => r.id));
    assert.equal(strangerIds.has(ids.leadOwned), false);
    assert.equal(strangerIds.has(ids.leadAssigned), false);
    assert.equal(strangerIds.has(ids.leadHidden), false);
  });

  it('hidden lead returns null (API maps to 404)', async () => {
    const hidden = await getLeadById(ids.leadHidden, {
      id: ids.assignee,
      role: 'consultant',
    });
    assert.equal(hidden, null);
  });

  it('users responses never include password_hash', async () => {
    const asAdmin = (await getUsers('admin')) as Record<string, unknown>[];
    const asConsultant = (await getUsers('consultant')) as Record<string, unknown>[];
    for (const row of [...asAdmin, ...asConsultant]) {
      assert.equal(Object.prototype.hasOwnProperty.call(row, 'password_hash'), false);
    }
    const sample = asConsultant.find((u) => u.id === ids.owner);
    assert.ok(sample);
    assert.equal('email' in sample, false);
    assert.equal('mobile' in sample, false);
    assert.ok('name' in sample);
    assert.ok('short_name' in sample);
  });
});
