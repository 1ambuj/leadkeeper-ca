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

  before(async () => {
    const poolMod = await import('../../db/pool');
    const migrateMod = await import('../../db/migrate');
    const svc = await import('./services.service');
    pool = poolMod.pool;
    runMigrations = migrateMod.runMigrations;
    listServices = svc.listServices;
    createService = svc.createService;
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
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [[admin.id, consultant.id]]);
  });

  it('lists standard+minimum for admin and omits minimum for consultant', async () => {
    const created = await createService(admin, {
      name: 'DB Test GST',
      family: 'Recurring',
      billingType: 'Monthly',
      unit: 'Return',
      gstRatePercent: 18,
    });
    await addServicePrice(admin, created.id, {
      standardPaise: 300_000,
      minimumPaise: 250_000,
      effectiveFrom: '2026-04-01',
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

  it('appends prices and never overwrites; rejects earlier effective dates', async () => {
    const created = await createService(admin, {
      name: 'DB Test Audit',
      family: 'Annual',
      billingType: 'Yearly',
      unit: 'Engagement',
      gstRatePercent: 18,
    });
    const first = await addServicePrice(admin, created.id, {
      standardPaise: 900_000,
      minimumPaise: 800_000,
      effectiveFrom: '2025-04-01',
    });
    const second = await addServicePrice(admin, created.id, {
      standardPaise: 950_000,
      minimumPaise: 850_000,
      effectiveFrom: '2026-04-01',
    });
    assert.notEqual(first.id, second.id);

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

  it('rejects consultant writes at the service layer', async () => {
    await assert.rejects(
      () =>
        createService(consultant, {
          name: 'DB Test Forbidden',
          family: 'One-time',
          billingType: 'One-time',
          unit: 'Job',
          gstRatePercent: 18,
        }),
      (err: unknown) => {
        assert.equal((err as { statusCode?: number }).statusCode, 403);
        return true;
      }
    );
  });
});
