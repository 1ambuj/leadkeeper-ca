/**
 * Pricing / proposal schema constraint tests.
 * Skipped when TEST_DATABASE_URL is not set.
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

const testDbUrl = process.env.TEST_DATABASE_URL;

if (!testDbUrl) {
  console.log(
    'SKIP: pricing DB tests — set TEST_DATABASE_URL to a disposable Postgres database to run them.'
  );
} else {
  process.env.DATABASE_URL = testDbUrl;
}

describe('pricing schema against database', { skip: !testDbUrl }, () => {
  let pool: import('pg').Pool;
  let runMigrations: () => Promise<{ applied: string[]; skipped: string[] }>;

  const firmId = '00000000-0000-4000-8000-0000000000f1';
  const ids = {
    user: 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbb1',
    lead: 'bbbbbbbb-2222-4222-8222-bbbbbbbbbbb2',
    service: 'bbbbbbbb-3333-4333-8333-bbbbbbbbbbb3',
    price: 'bbbbbbbb-4444-4444-8444-bbbbbbbbbbb4',
    proposal: 'bbbbbbbb-5555-4555-8555-bbbbbbbbbbb5',
    version1: 'bbbbbbbb-6666-4666-8666-bbbbbbbbbbb6',
    version2: 'bbbbbbbb-7777-4777-8777-bbbbbbbbbbb7',
    item: 'bbbbbbbb-8888-4888-8888-bbbbbbbbbbb8',
  };

  before(async () => {
    const poolMod = await import('../db/pool');
    const migrateMod = await import('../db/migrate');
    pool = poolMod.pool;
    runMigrations = migrateMod.runMigrations;
    await runMigrations();
    await runMigrations();

    await pool.query(
      `INSERT INTO users (id, name, short_name, email, mobile, role, designation, avatar_color)
       VALUES ($1, 'Price Tester', 'Price', 'price-db@example.com', '9500000001', 'admin', 'Admin', 'bg-slate-800')
       ON CONFLICT (id) DO NOTHING`,
      [ids.user]
    );
    await pool.query(
      `INSERT INTO leads (
         id, company_name, contact_person, mobile, email, city, source, services,
         priority, status, owner_id, created_by_id
       ) VALUES (
         $1, 'Price Co', 'Owner', '9500000002', 'price-co@example.com', 'Mumbai', 'Referral',
         ARRAY['GST'], 'Warm', 'New', $2, $2
       )
       ON CONFLICT (id) DO NOTHING`,
      [ids.lead, ids.user]
    );
    await pool.query(
      `INSERT INTO services (
         id, firm_id, name, family, billing_type, unit, gst_rate_percent, requires_acceptance_check, active
       ) VALUES (
         $1, $2, 'GST Monthly', 'Recurring', 'Monthly', 'month', 18, FALSE, TRUE
       )
       ON CONFLICT (id) DO NOTHING`,
      [ids.service, firmId]
    );
  });

  after(async () => {
    await pool.query('DELETE FROM proposal_items WHERE id = $1', [ids.item]);
    await pool.query('DELETE FROM proposal_versions WHERE id = ANY($1::uuid[])', [
      [ids.version1, ids.version2],
    ]);
    await pool.query('DELETE FROM proposals WHERE id = $1', [ids.proposal]);
    await pool.query('DELETE FROM service_prices WHERE service_id = $1', [ids.service]);
    await pool.query('DELETE FROM services WHERE id = $1', [ids.service]);
    await pool.query('DELETE FROM leads WHERE id = $1', [ids.lead]);
    await pool.query('DELETE FROM users WHERE id = $1', [ids.user]);
    await pool.end();
  });

  it('runs migrations twice without error', async () => {
    const second = await runMigrations();
    assert.equal(second.applied.length, 0);
    assert.ok(second.skipped.length >= 15);
  });

  it('rejects a price with minimum above standard', async () => {
    await assert.rejects(
      () =>
        pool.query(
          `INSERT INTO service_prices (
             id, firm_id, service_id, standard_paise, minimum_paise, effective_from, created_by
           ) VALUES ($1, $2, $3, 100000, 150000, '2026-01-01', $4)`,
          [ids.price, firmId, ids.service, ids.user]
        ),
      (err: unknown) => {
        assert.ok(err && typeof err === 'object' && 'code' in err);
        assert.equal((err as { code: string }).code, '23514');
        return true;
      }
    );
  });

  it('blocks UPDATE and DELETE on service_prices', async () => {
    await pool.query(
      `INSERT INTO service_prices (
         id, firm_id, service_id, standard_paise, minimum_paise, effective_from, created_by
       ) VALUES ($1, $2, $3, 300000, 250000, '2026-02-01', $4)
       ON CONFLICT (id) DO NOTHING`,
      [ids.price, firmId, ids.service, ids.user]
    );

    await assert.rejects(
      () =>
        pool.query(`UPDATE service_prices SET standard_paise = 310000 WHERE id = $1`, [
          ids.price,
        ]),
      /append-only/i
    );
    await assert.rejects(
      () => pool.query(`DELETE FROM service_prices WHERE id = $1`, [ids.price]),
      /append-only/i
    );
  });

  it('rejects a second Accepted version for the same proposal', async () => {
    await pool.query(
      `INSERT INTO proposals (id, firm_id, lead_id, current_version_no, status, created_by)
       VALUES ($1, $2, $3, 1, 'Draft', $4)
       ON CONFLICT (id) DO NOTHING`,
      [ids.proposal, firmId, ids.lead, ids.user]
    );
    await pool.query(
      `INSERT INTO proposal_versions (
         id, proposal_id, version_no, status, subtotal_paise, gst_paise, total_paise, created_by
       ) VALUES
         ($1, $3, 1, 'Accepted', 0, 0, 0, $4),
         ($2, $3, 2, 'Draft', 0, 0, 0, $4)
       ON CONFLICT (id) DO NOTHING`,
      [ids.version1, ids.version2, ids.proposal, ids.user]
    );

    await assert.rejects(
      () =>
        pool.query(`UPDATE proposal_versions SET status = 'Accepted' WHERE id = $1`, [
          ids.version2,
        ]),
      (err: unknown) => {
        assert.ok(err && typeof err === 'object' && 'code' in err);
        assert.equal((err as { code: string }).code, '23505');
        return true;
      }
    );
  });

  it('blocks changing items on a Sent version', async () => {
    await pool.query(
      `UPDATE proposal_versions SET status = 'Draft' WHERE id = $1`,
      [ids.version2]
    );
    await pool.query(`DELETE FROM proposal_items WHERE version_id = $1`, [ids.version2]);
    await pool.query(
      `INSERT INTO proposal_items (
         id, version_id, service_id, description, quantity,
         unit_standard_paise, unit_minimum_paise, unit_quoted_paise, gst_rate_percent,
         line_subtotal_paise, line_gst_paise
       ) VALUES (
         $1, $2, $3, 'GST Monthly', 12,
         300000, 250000, 270000, 18,
         3240000, 583200
       )`,
      [ids.item, ids.version2, ids.service]
    );
    await pool.query(`UPDATE proposal_versions SET status = 'Sent' WHERE id = $1`, [
      ids.version2,
    ]);

    await assert.rejects(
      () =>
        pool.query(`UPDATE proposal_items SET quantity = 6 WHERE id = $1`, [ids.item]),
      /cannot be changed/i
    );
  });
});
