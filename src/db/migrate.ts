import fs from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

const MIGRATION_LOCK_KEY = 48151623;

export async function runMigrationsWithPool(pool: Pool): Promise<void> {
  const client = await pool.connect();
  try {
    // Advisory lock prevents concurrent container instances from racing migrations
    await client.query('SELECT pg_advisory_lock($1)', [MIGRATION_LOCK_KEY]);

    await client.query(`
      CREATE TABLE IF NOT EXISTS "schema_migrations" (
        "name" text PRIMARY KEY NOT NULL,
        "applied_at" timestamp with time zone DEFAULT now() NOT NULL
      );
    `);

    const drizzleDir = path.resolve(process.cwd(), 'drizzle');
    if (!fs.existsSync(drizzleDir)) {
      return;
    }

    const files = fs
      .readdirSync(drizzleDir)
      .filter((f) => f.endsWith('.sql'))
      .sort();

    const appliedRes = await client.query<{ name: string }>('SELECT "name" FROM "schema_migrations"');
    const applied = new Set(appliedRes.rows.map((r) => r.name));

    for (const file of files) {
      if (applied.has(file)) continue;
      const fullPath = path.resolve(drizzleDir, file);
      if (!fullPath.startsWith(drizzleDir + path.sep)) continue;

      const sql = fs.readFileSync(fullPath, 'utf8');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO "schema_migrations" ("name") VALUES ($1)', [file]);
        await client.query('COMMIT');
        console.log(`[db] Applied migration: ${file}`);
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY]).catch(() => {});
    client.release();
  }
}

// Allow running directly via `npx tsx src/db/migrate.ts`
const isDirectRun =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]).endsWith(path.join('src', 'db', 'migrate.ts'));

if (isDirectRun) {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('[db] DATABASE_URL is not set.');
    process.exit(1);
  }
  const pool = new Pool({ connectionString });
  runMigrationsWithPool(pool)
    .then(async () => {
      console.log('[db] Migrations complete.');
      await pool.end();
    })
    .catch(async (err) => {
      console.error('[db] Migration failed:', err);
      await pool.end();
      process.exit(1);
    });
}
