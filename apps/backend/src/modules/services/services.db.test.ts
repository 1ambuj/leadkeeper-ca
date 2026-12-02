/**
 * Services API persistence tests. Skipped when TEST_DATABASE_URL is unset.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: services DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('services module against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let runMigrations: () => Promise<unknown>;
  let listServices: typeof import('./services.service').listServices;
  let createService: typeof import('./services.service').createService;
  let patchService: typeof import('./services.service').patchService;
  let addServicePrice: typeof import('./services.service').addServicePrice;
  let listServicePrices: typeof import('./services.service').listServicePrices;
  let DEFAULT_FIRM_ID: string;

  const admin = {
    id: 'aaaaaaaa-1111-4111-8111-aaaaaaaaaaa1',
    role: 'admin' as const,
    active: true,
    name: 'Test Admin',
  };
  const consultant = {
    id: 'aaaaaaaa-2222-4222-8222-aaaaaaaaaaa2',
    role: 'consultant' as const,
    active: true,
    name: 'Test Consultant',
  };

  const baseService = {
    family: 'Recurring' as const,
    billingType: 'Monthly' as const,
    unit: 'Return',
    gstRatePercent: 18,
  };

  before(async () => {
    const poolMod = await import('../../db/pool');
    const migrateMod = await import('../../db/migrate');
    const svc = await import('./services.service');
    pool = poolMod.pool;
    runMigrations = migrateMod.runMigrations;
    listServices = svc.listServices;
    createService = svc.createService;
    patchService = svc.patchService;
    addServicePrice = svc.addServicePrice;
    listServicePrices = svc.listServicePrices;
    DEFAULT_FIRM_ID = svc.DEFAULT_FIRM_ID;

    await runMigrations();

    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, active, avatar_color, password_hash)
       VALUES ($1,'Test Admin','TA','svc-admin@test.local','9800000001','admin','Admin',TRUE,'bg-slate-800','x'),
              ($2,'Test Consultant','TC','svc-con@test.local','9800000002','consultant','Consultant',TRUE,'bg-slate-600','x')
       ON CONFLICT (id) DO NOTHING`,
      [admin.id, consultant.id]
    );
  });

  after(async () => {
    await pool.query(`DELETE FROM service_prices WHERE firm_id = $1 AND created_by = ANY($2::uuid[])`, [
      DEFAULT_FIRM_ID,
      [admin.id],
    ]);
    await pool.query(`DELETE FROM services WHERE firm_id = $1 AND name LIKE 'DB Test %'`, [
      DEFAULT_FIRM_ID,
    ]);
    await pool.query(
      `DELETE FROM activity_logs WHERE actor_id = ANY($1::uuid[]) AND action LIKE 'Service%'`,
      [[admin.id]]
    );
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [[admin.id, consultant.id]]);
  });

  it('lists standard+minimum for admin and omits minimum for consultant', async () => {
    const created = await createService(admin, {
      name: 'DB Test GST',
      ...baseService,
      initialPrice: {
        standardPaise: 300_000,
        minimumPaise: 250_000,
        effectiveFrom: '2026-04-01',
      },
    });

    const adminList = await listServices(admin);
    const adminRow = adminList.find((s) => s.id === created.id);
    assert.ok(adminRow);
    assert.equal(adminRow!.standardPaise, 300_000);
    assert.equal(adminRow!.minimumPaise, 250_000);

    const consultantList = await listServices(consultant);
    const consultantRow = consultantList.find((s) => s.id === created.id);
    assert.ok(consultantRow);
    assert.equal(consultantRow!.standardPaise, 300_000);
    assert.equal(Object.prototype.hasOwnProperty.call(consultantRow, 'minimumPaise'), false);
  });

  it('creates service+price in one transaction with two audit entries', async () => {
    const beforeServices = await pool.query(
      `SELECT COUNT(*)::int AS n FROM services WHERE firm_id = $1 AND name = $2`,
      [DEFAULT_FIRM_ID, 'DB Test Bundle']
    );
    const created = await createService(admin, {
      name: 'DB Test Bundle',
      ...baseService,
      family: 'Annual',
      billingType: 'Yearly',
      unit: 'Engagement',
      initialPrice: {
        standardPaise: 900_000,
        minimumPaise: 800_000,
        effectiveFrom: '2026-01-01',
      },
    });

    const prices = await listServicePrices(admin, created.id);
    assert.equal(prices.length, 1);
    assert.equal(prices[0].standardPaise, 900_000);

    const afterServices = await pool.query(
      `SELECT COUNT(*)::int AS n FROM services WHERE firm_id = $1 AND name = $2`,
      [DEFAULT_FIRM_ID, 'DB Test Bundle']
    );
    assert.equal(afterServices.rows[0].n, beforeServices.rows[0].n + 1);

    const audits = await pool.query(
      `SELECT action FROM activity_logs
       WHERE actor_id = $1 AND details LIKE $2
       ORDER BY created_at ASC`,
      [admin.id, '%DB Test Bundle%']
    );
    const actions = audits.rows.map((r) => r.action);
    assert.ok(actions.includes('Service Created'));
    assert.ok(actions.includes('Service Price Added'));
  });

  it('rolls back when the initial price is invalid', async () => {
    await assert.rejects(
      () =>
        createService(admin, {
          name: 'DB Test Invalid Price',
          ...baseService,
          initialPrice: {
            standardPaise: 100_000,
            minimumPaise: 200_000,
            effectiveFrom: '2026-01-01',
          },
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /Minimum cannot be above/i);
        return true;
      }
    );

    const orphan = await pool.query(
      `SELECT id FROM services WHERE firm_id = $1 AND name = $2`,
      [DEFAULT_FIRM_ID, 'DB Test Invalid Price']
    );
    assert.equal(orphan.rowCount, 0);
  });

  it('appends prices and never overwrites; rejects earlier effective dates', async () => {
    const created = await createService(admin, {
      name: 'DB Test Audit',
      family: 'Annual',
      billingType: 'Yearly',
      unit: 'Engagement',
      gstRatePercent: 18,
      initialPrice: {
        standardPaise: 900_000,
        minimumPaise: 800_000,
        effectiveFrom: '2025-04-01',
      },
    });
    const firstHistory = await listServicePrices(admin, created.id);
    assert.equal(firstHistory.length, 1);

    const second = await addServicePrice(admin, created.id, {
      standardPaise: 950_000,
      minimumPaise: 850_000,
      effectiveFrom: '2026-04-01',
    });
    assert.notEqual(firstHistory[0].id, second.id);

    await assert.rejects(
      () =>
        addServicePrice(admin, created.id, {
          standardPaise: 960_000,
          minimumPaise: 860_000,
          effectiveFrom: '2025-10-01',
        }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /cannot be earlier|already exists/i);
        return true;
      }
    );

    const history = await listServicePrices(admin, created.id);
    assert.equal(history.length, 2);
    assert.equal(history[0].effectiveFrom, '2026-04-01');
    assert.equal(history[1].standardPaise, 900_000);
  });

  it('allows activate when a price is already in effect today', async () => {
    const created = await createService(admin, {
      name: 'DB Test Activate Ok',
      ...baseService,
      initialPrice: {
        standardPaise: 400_000,
        minimumPaise: 300_000,
        effectiveFrom: '2020-01-01',
      },
    });
    await patchService(admin, created.id, { active: false });
    const reactivated = await patchService(admin, created.id, { active: true });
    assert.equal(reactivated.active, true);
  });

  it('rejects activating when only a future price exists', async () => {
    const created = await createService(admin, {
      name: 'DB Test Activate Blocked',
      ...baseService,
      initialPrice: {
        standardPaise: 400_000,
        minimumPaise: 300_000,
        effectiveFrom: '2099-06-01',
      },
    });
    await patchService(admin, created.id, { active: false });
    await assert.rejects(
      () => patchService(admin, created.id, { active: true }),
      (err: unknown) => {
        assert.ok(err instanceof Error);
        assert.match(err.message, /Add a price that is in effect today first/);
        return true;
      }
    );
  });

  it('rejects consultant writes at the service layer', async () => {
    await assert.rejects(
      () =>
        createService(consultant, {
          name: 'DB Test Forbidden',
          family: 'One-time',
          billingType: 'One-time',
          unit: 'Job',
          gstRatePercent: 18,
          initialPrice: {
            standardPaise: 100_000,
            minimumPaise: 80_000,
            effectiveFrom: '2026-01-01',
          },
        }),
      (err: unknown) => {
        assert.equal((err as { statusCode?: number }).statusCode, 403);
        return true;
      }
    );
  });
});
