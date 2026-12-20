import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import { runMigrationsWithPool } from './migrate';

const globalForDb = globalThis as typeof globalThis & {
  __drivedeckPgPool?: Pool;
  __drivedeckDb?: NodePgDatabase<typeof schema.schema>;
  __drivedeckMigrationPromise?: Promise<void>;
};

export function getDatabaseUrl(): string | null {
  const raw = process.env.DATABASE_URL?.trim();
  return raw ? raw : null;
}

export function getPool(): Pool {
  if (!globalForDb.__drivedeckPgPool) {
    const connectionString = getDatabaseUrl();
    globalForDb.__drivedeckPgPool = new Pool({
      connectionString: connectionString || undefined,
      max: Number(process.env.DATABASE_POOL_MAX) || 15,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 3_000,
    });
  }
  return globalForDb.__drivedeckPgPool;
}

export function getDb(): NodePgDatabase<typeof schema.schema> {
  if (!globalForDb.__drivedeckDb) {
    globalForDb.__drivedeckDb = drizzle(getPool(), { schema: schema.schema });
  }
  return globalForDb.__drivedeckDb;
}

/**
 * Ensures PostgreSQL schema migrations have run once per process lifecycle.
 * Safe to call at the start of API handlers; never connects during `next build`.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (!getDatabaseUrl()) {
    throw new Error('DATABASE_URL is not configured on the server.');
  }
  if (!globalForDb.__drivedeckMigrationPromise) {
    globalForDb.__drivedeckMigrationPromise = runMigrationsWithPool(getPool()).catch((err) => {
      // Allow retrying on subsequent requests if Postgres was still booting
      globalForDb.__drivedeckMigrationPromise = undefined;
      throw err;
    });
  }
  await globalForDb.__drivedeckMigrationPromise;
}

export async function pingDatabase(): Promise<boolean> {
  if (!getDatabaseUrl()) return false;
  try {
    const pool = getPool();
    await pool.query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export { schema };
