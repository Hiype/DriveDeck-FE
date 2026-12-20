import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requireSiteAdmin } from '@/src/lib/server/entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const syncSchema = z.object({
  sourceSlug: z.string().trim().min(1).max(60).default('all'),
});

export async function POST(req: Request) {
  const guard = await requireSiteAdmin(req);
  if (!guard.ok || !guard.user) return guard.response;

  const body = await req.json().catch(() => ({}));
  const parsed = syncSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid source parameter.' }, { status: 400 });
  }

  const sourceSlug = parsed.data.sourceSlug;
  const db = getDb();

  if (sourceSlug !== 'all') {
    const [exists] = await db
      .select({ slug: schema.scraperSources.slug })
      .from(schema.scraperSources)
      .where(eq(schema.scraperSources.slug, sourceSlug))
      .limit(1);
    if (!exists) {
      return NextResponse.json({ error: 'Source not found.' }, { status: 404 });
    }
  }

  // Prevent flooding duplicate queued jobs for the same source
  const [alreadyQueued] = await db
    .select({ id: schema.scraperRuns.id })
    .from(schema.scraperRuns)
    .where(
      and(
        eq(schema.scraperRuns.sourceSlug, sourceSlug),
        eq(schema.scraperRuns.status, 'queued')
      )
    )
    .limit(1);

  if (alreadyQueued) {
    return NextResponse.json({ ok: true, runId: alreadyQueued.id, alreadyQueued: true });
  }

  const runId = `run_${crypto.randomBytes(8).toString('hex')}`;
  await db.insert(schema.scraperRuns).values({
    id: runId,
    sourceSlug,
    triggerType: 'manual',
    triggeredBy: guard.user.id,
    status: 'queued',
    createdAt: new Date(),
  });

  // Wake the separate collector Docker container immediately via PostgreSQL NOTIFY
  await db
    .execute(
      sql`SELECT pg_notify('drivedeck_collector_jobs', ${JSON.stringify({ runId, sourceSlug })})`
    )
    .catch(() => {});

  return NextResponse.json({ ok: true, runId, sourceSlug, status: 'queued' });
}
