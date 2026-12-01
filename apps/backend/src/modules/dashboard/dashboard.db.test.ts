/**
 * Dashboard integration + optional volume timing.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: dashboard DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('dashboard against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let getDashboard: typeof import('./dashboard.service').getDashboard;
  let runMigrations: () => Promise<{ applied: string[]; skipped: string[] }>;

  const admin = {
    id: 'dddddddd-1111-4111-8111-ddddddddddd1',
    role: 'admin' as const,
    active: true,
    name: 'Dash Admin',
  };
  const consultantA = {
    id: 'dddddddd-2222-4222-8222-ddddddddddd2',
    role: 'consultant' as const,
    active: true,
    name: 'Dash A',
  };
  const consultantB = {
    id: 'dddddddd-3333-4333-8333-ddddddddddd3',
    role: 'consultant' as const,
    active: true,
    name: 'Dash B',
  };

  before(async () => {
    const poolMod = await import('../../db/pool');
    const migrateMod = await import('../../db/migrate');
    const svc = await import('./dashboard.service');
    pool = poolMod.pool;
    runMigrations = migrateMod.runMigrations;
    getDashboard = svc.getDashboard;
    await runMigrations();

    for (const u of [admin, consultantA, consultantB]) {
      await pool.query(
        `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6,'Tester',TRUE,'x')
         ON CONFLICT (id) DO NOTHING`,
        [u.id, u.name, u.name, `${u.id}@test.local`, '9800000001', u.role]
      );
    }
  });

  after(async () => {
    await pool.end();
  });

  it('consultant cannot request another consultantId', async () => {
    await assert.rejects(
      () =>
        getDashboard(consultantA, {
          from: '2026-12-01',
          to: '2026-12-31',
          consultantId: consultantB.id,
        }),
      /Forbidden/i
    );
  });

  it('returns a shaped payload for an empty period', async () => {
    const dash = await getDashboard(admin, {
      from: '2098-01-01',
      to: '2098-01-31',
      asOf: '2098-01-15',
    });
    assert.equal(dash.newLeads.count, 0);
    assert.equal(dash.onTimeFollowUps.rate, null);
    assert.ok(Array.isArray(dash.weekly));
    assert.ok(Array.isArray(dash.funnel));
  });
});

describe('dashboard volume timing', { skip: !testDbUrl || process.env.DASHBOARD_PERF !== '1' }, () => {
  it('responds under 500ms for ~5k leads / 20k follow-ups', async () => {
    process.env.DATABASE_URL = testDbUrl!;
    const { pool } = await import('../../db/pool');
    const { runMigrations } = await import('../../db/migrate');
    const { getDashboard } = await import('./dashboard.service');
    await runMigrations();

    const ownerId = 'eeeeeeee-1111-4111-8111-eeeeeeeeeee1';
    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, password_hash)
       VALUES ($1,'Perf Admin','PA','perf@test.local','9800000099','admin','T',TRUE,'x')
       ON CONFLICT (id) DO NOTHING`,
      [ownerId]
    );

    // Bulk insert if not already present
    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS c FROM leads WHERE company_name LIKE 'Perf Lead %'`
    );
    if (countRes.rows[0].c < 5000) {
      await pool.query(`DELETE FROM follow_ups WHERE lead_id IN (SELECT id FROM leads WHERE company_name LIKE 'Perf Lead %')`);
      await pool.query(`DELETE FROM lead_stage_history WHERE lead_id IN (SELECT id FROM leads WHERE company_name LIKE 'Perf Lead %')`);
      await pool.query(`DELETE FROM leads WHERE company_name LIKE 'Perf Lead %'`);

      await pool.query(`
        INSERT INTO leads (
          company_name, contact_person, mobile, email, city, source, services, priority, status,
          owner_id, created_by_id, created_at, last_activity_at, estimated_fee_paise, expected_close_date
        )
        SELECT
          'Perf Lead ' || g,
          'Contact ' || g,
          right('9' || lpad(g::text, 9, '0'), 10),
          'perf' || g || '@example.com',
          'Mumbai',
          'Website',
          ARRAY['GST Return & Audit'],
          CASE WHEN g % 3 = 0 THEN 'Hot' WHEN g % 3 = 1 THEN 'Warm' ELSE 'Cold' END,
          CASE WHEN g % 11 = 0 THEN 'Converted' ELSE 'Consultation' END,
          $1::uuid,
          $1::uuid,
          timestamptz '2026-11-01' + ((g % 40) || ' days')::interval,
          timestamptz '2026-12-01' + ((g % 20) || ' days')::interval,
          (100000 + (g % 50) * 10000),
          DATE '2026-12-01' + ((g % 28))
        FROM generate_series(1, 5000) AS g
      `, [ownerId]);

      await pool.query(`
        INSERT INTO follow_ups (
          lead_id, due_date, type, purpose, assigned_to_id, created_by_id, status, completed_at
        )
        SELECT
          l.id,
          (l.created_at::date + ((gs % 10)))::date,
          'Call',
          'Perf FU',
          $1::uuid,
          $1::uuid,
          CASE WHEN gs % 4 = 0 THEN 'Done' WHEN gs % 4 = 1 THEN 'Pending' ELSE 'Missed' END,
          CASE WHEN gs % 4 = 0 THEN l.created_at + interval '2 hours' ELSE NULL END
        FROM leads l
        CROSS JOIN generate_series(1, 4) AS gs
        WHERE l.company_name LIKE 'Perf Lead %'
      `, [ownerId]);
    }

    const t0 = performance.now();
    const dash = await getDashboard(
      { id: ownerId, role: 'admin', active: true, name: 'Perf Admin' },
      { from: '2026-11-01', to: '2026-12-31', asOf: '2026-12-15' }
    );
    const ms = performance.now() - t0;
    console.log(`dashboard volume timing: ${ms.toFixed(1)} ms (leads=${dash.newLeads.count})`);
    assert.ok(ms < 500, `expected <500ms, got ${ms.toFixed(1)}ms`);
  });
});
