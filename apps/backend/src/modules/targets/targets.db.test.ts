/**
 * Targets visibility / admin write tests against Postgres.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: targets DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('targets against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let listTargets: typeof import('./targets.service').listTargets;
  let upsertTarget: typeof import('./targets.service').upsertTarget;
  let runMigrations: () => Promise<{ applied: string[]; skipped: string[] }>;

  const firmId = '00000000-0000-4000-8000-0000000000f1';
  const admin = {
    id: 'cccccccc-1111-4111-8111-ccccccccccc1',
    role: 'admin' as const,
    active: true,
    email: 'admin@test.local',
    name: 'Admin',
  };
  const consultantA = {
    id: 'cccccccc-2222-4222-8222-ccccccccccc2',
    role: 'consultant' as const,
    active: true,
    email: 'a@test.local',
    name: 'Consultant A',
  };
  const consultantB = {
    id: 'cccccccc-3333-4333-8333-ccccccccccc3',
    role: 'consultant' as const,
    active: true,
    email: 'b@test.local',
    name: 'Consultant B',
  };

  before(async () => {
    const poolMod = await import('../../db/pool');
    const migrateMod = await import('../../db/migrate');
    const svc = await import('./targets.service');
    pool = poolMod.pool;
    runMigrations = migrateMod.runMigrations;
    listTargets = svc.listTargets;
    upsertTarget = svc.upsertTarget;
    await runMigrations();

    for (const u of [admin, consultantA, consultantB]) {
      await pool.query(
        `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, password_hash)
         VALUES ($1,$2,$3,$4,$5,$6,'Tester',TRUE,'x')
         ON CONFLICT (id) DO NOTHING`,
        [u.id, u.name, u.name, u.email, '9800000000', u.role]
      );
    }
  });

  after(async () => {
    await pool.query(`DELETE FROM targets WHERE firm_id = $1 AND month = DATE '2099-01-01'`, [
      firmId,
    ]);
    await pool.end();
  });

  it('admin upserts firm + consultant targets; consultant sees only own + firm', async () => {
    const month = '2099-01';
    await upsertTarget(admin, {
      scope: 'firm',
      month,
      targetNewLeads: 10,
      targetWonCount: 2,
      targetWonValuePaise: 1_000_00,
    });
    await upsertTarget(admin, {
      scope: 'consultant',
      userId: consultantA.id,
      month,
      targetNewLeads: 4,
      targetWonCount: 1,
      targetWonValuePaise: 5_00_00,
    });
    await upsertTarget(admin, {
      scope: 'consultant',
      userId: consultantB.id,
      month,
      targetNewLeads: 6,
      targetWonCount: 1,
      targetWonValuePaise: 6_00_00,
    });

    const adminRows = await listTargets(admin, month);
    assert.equal(adminRows.length, 3);

    const aRows = await listTargets(consultantA, month);
    assert.equal(aRows.length, 2);
    assert.ok(aRows.some((t) => t.scope === 'firm'));
    assert.ok(aRows.some((t) => t.scope === 'consultant' && t.userId === consultantA.id));
    assert.ok(!aRows.some((t) => t.userId === consultantB.id));

    await assert.rejects(
      () =>
        upsertTarget(consultantA, {
          scope: 'firm',
          month,
          targetNewLeads: 99,
          targetWonCount: 9,
          targetWonValuePaise: 9,
        }),
      /Forbidden/i
    );
  });
});
