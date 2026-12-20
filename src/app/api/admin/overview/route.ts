import { NextResponse } from 'next/server';
import { count, desc, eq, max } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireSiteAdmin } from '@/src/lib/server/entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requireSiteAdmin(req);
  if (!guard.ok) return guard.response;

  const db = getDb();
  const intervalHours = (() => {
    const raw = Number(process.env.COLLECTOR_INTERVAL_HOURS || '12');
    return Number.isFinite(raw) && raw >= 1 && raw <= 48 ? raw : 12;
  })();

  const [[activeCarsRow], [totalCarsRow], [usersRow], [heartbeatRow], sourceRows, runRows] =
    await Promise.all([
      db
        .select({ total: count() })
        .from(schema.marketListings)
        .where(eq(schema.marketListings.isActive, true)),
      db.select({ total: count() }).from(schema.marketListings),
      db.select({ total: count() }).from(schema.user),
      db
        .select({ latest: max(schema.scraperSources.workerHeartbeatAt) })
        .from(schema.scraperSources),
      db.select().from(schema.scraperSources).orderBy(schema.scraperSources.slug),
      db
        .select()
        .from(schema.scraperRuns)
        .orderBy(desc(schema.scraperRuns.createdAt))
        .limit(25),
    ]);

  const lastCompleted = runRows.find((r) => r.status === 'completed' && r.finishedAt);
  const nextScheduledRunAt = lastCompleted?.finishedAt
    ? new Date(lastCompleted.finishedAt.getTime() + intervalHours * 3_600_000).toISOString()
    : null;

  const heartbeatMs = heartbeatRow?.latest ? heartbeatRow.latest.getTime() : 0;
  const workerOnline = heartbeatMs > 0 && Date.now() - heartbeatMs < 3 * 60_000;

  return NextResponse.json({
    stats: {
      activeCars: Number(activeCarsRow?.total ?? 0),
      totalCars: Number(totalCarsRow?.total ?? 0),
      totalUsers: Number(usersRow?.total ?? 0),
      intervalHours,
      workerOnline,
      workerHeartbeatAt: heartbeatRow?.latest ? heartbeatRow.latest.toISOString() : null,
      nextScheduledRunAt,
    },
    sources: sourceRows.map((row) => ({
      slug: row.slug,
      displayName: row.displayName,
      baseUrl: row.baseUrl,
      category: row.category,
      extractionMode: row.extractionMode,
      enabled: row.enabled,
      status: row.status,
      activeCount: row.activeCount,
      lastRunAt: row.lastRunAt ? row.lastRunAt.toISOString() : null,
      lastSuccessAt: row.lastSuccessAt ? row.lastSuccessAt.toISOString() : null,
      lastError: row.lastError ?? null,
      workerHeartbeatAt: row.workerHeartbeatAt ? row.workerHeartbeatAt.toISOString() : null,
    })),
    runs: runRows.map((row) => ({
      id: row.id,
      sourceSlug: row.sourceSlug,
      triggerType: row.triggerType,
      triggeredBy: row.triggeredBy ?? null,
      status: row.status,
      startedAt: row.startedAt ? row.startedAt.toISOString() : null,
      finishedAt: row.finishedAt ? row.finishedAt.toISOString() : null,
      fetchedCount: row.fetchedCount,
      insertedCount: row.insertedCount,
      updatedCount: row.updatedCount,
      deactivatedCount: row.deactivatedCount,
      errorSummary: row.errorSummary ?? null,
      createdAt: row.createdAt.toISOString(),
    })),
  });
}
