/**
 * Local volume timing for GET /api/dashboard compute path.
 * Usage: npx tsx scripts/dashboardPerf.ts
 */
import dotenv from 'dotenv';
dotenv.config();

import { pool } from '../src/db/pool';
import { runMigrations } from '../src/db/migrate';
import { getDashboard } from '../src/modules/dashboard/dashboard.service';

async function main() {
  await runMigrations();
  const ownerId = '00000000-0000-4000-8000-000000000001'; // seeded admin

  const countRes = await pool.query(
    `SELECT COUNT(*)::int AS c FROM leads WHERE company_name LIKE 'Perf Lead %'`
  );
  if (countRes.rows[0].c < 5000) {
    console.log('Inserting 5000 leads × 4 follow-ups…');
    await pool.query(
      `DELETE FROM follow_ups WHERE lead_id IN (SELECT id FROM leads WHERE company_name LIKE 'Perf Lead %')`
    );
    await pool.query(
      `DELETE FROM lead_stage_history WHERE lead_id IN (SELECT id FROM leads WHERE company_name LIKE 'Perf Lead %')`
    );
    await pool.query(`DELETE FROM leads WHERE company_name LIKE 'Perf Lead %'`);

    await pool.query(
      `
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
    `,
      [ownerId]
    );

    await pool.query(
      `
      INSERT INTO follow_ups (
        lead_id, due_date, type, purpose, assigned_to_id, created_by_id, status, completed_at
      )
      SELECT
        l.id,
        (l.created_at::date + (gs % 10))::date,
        'Call',
        'Perf FU',
        $1::uuid,
        $1::uuid,
        CASE WHEN gs % 4 = 0 THEN 'Done' WHEN gs % 4 = 1 THEN 'Pending' ELSE 'Missed' END,
        CASE WHEN gs % 4 = 0 THEN l.created_at + interval '2 hours' ELSE NULL END
      FROM leads l
      CROSS JOIN generate_series(1, 4) AS gs
      WHERE l.company_name LIKE 'Perf Lead %'
    `,
      [ownerId]
    );
  }

  const totals = await pool.query(
    `SELECT
       (SELECT COUNT(*)::int FROM leads WHERE company_name LIKE 'Perf Lead %') AS leads,
       (SELECT COUNT(*)::int FROM follow_ups f
          JOIN leads l ON l.id = f.lead_id
         WHERE l.company_name LIKE 'Perf Lead %') AS fus`
  );
  console.log(`volume: leads=${totals.rows[0].leads} followUps=${totals.rows[0].fus}`);

  // Warm-up
  await getDashboard(
    { id: ownerId, role: 'admin', active: true, name: 'Perf' },
    { from: '2026-11-01', to: '2026-12-31', asOf: '2026-12-15' }
  );

  const runs: number[] = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    await getDashboard(
      { id: ownerId, role: 'admin', active: true, name: 'Perf' },
      { from: '2026-11-01', to: '2026-12-31', asOf: '2026-12-15' }
    );
    runs.push(performance.now() - t0);
  }
  const avg = runs.reduce((a, b) => a + b, 0) / runs.length;
  console.log(
    `dashboard timing ms: ${runs.map((r) => r.toFixed(1)).join(', ')} | avg=${avg.toFixed(1)}`
  );
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
