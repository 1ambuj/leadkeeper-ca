import dotenv from 'dotenv';
dotenv.config();
import { pool } from '../src/db/pool';

async function main() {
  await pool.query(
    `DELETE FROM follow_ups WHERE lead_id IN (SELECT id FROM leads WHERE company_name LIKE 'Perf Lead %')`
  );
  await pool.query(
    `DELETE FROM lead_stage_history WHERE lead_id IN (SELECT id FROM leads WHERE company_name LIKE 'Perf Lead %')`
  );
  const res = await pool.query(`DELETE FROM leads WHERE company_name LIKE 'Perf Lead %'`);
  console.log(`Removed ${res.rowCount ?? 0} perf leads`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
