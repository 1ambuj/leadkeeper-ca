import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { pool } from './pool';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

async function ensureMigrationsTable(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

async function appliedFilenames(): Promise<Set<string>> {
  const result = await pool.query<{ filename: string }>(
    'SELECT filename FROM schema_migrations ORDER BY filename'
  );
  return new Set(result.rows.map((r) => r.filename));
}

export async function runMigrations(): Promise<{ applied: string[]; skipped: string[] }> {
  if (!process.env.DATABASE_URL && !process.env.TEST_DATABASE_URL) {
    throw new Error('DATABASE_URL (or TEST_DATABASE_URL) is not set');
  }

  await ensureMigrationsTable();
  const applied = await appliedFilenames();

  const files = (await readdir(MIGRATIONS_DIR))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const newlyApplied: string[] = [];
  const skipped: string[] = [];

  for (const filename of files) {
    if (applied.has(filename)) {
      skipped.push(filename);
      console.log(`skip  ${filename} (already applied)`);
      continue;
    }

    const sql = await readFile(path.join(MIGRATIONS_DIR, filename), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
      await client.query('COMMIT');
      newlyApplied.push(filename);
      console.log(`apply ${filename}`);
    } catch (err) {
      await client.query('ROLLBACK');
      console.error(`FAILED ${filename}`);
      throw err;
    } finally {
      client.release();
    }
  }

  return { applied: newlyApplied, skipped };
}

async function main() {
  try {
    const result = await runMigrations();
    console.log(
      `Migrations done. Applied ${result.applied.length}, skipped ${result.skipped.length}.`
    );
  } catch (err) {
    console.error('Migration failed:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  void main();
}
