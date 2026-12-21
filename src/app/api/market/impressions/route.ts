import { NextResponse } from 'next/server';
import { and, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import { requirePlusPlan } from '@/src/lib/server/entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const impressionSchema = z.object({
  sessionId: z.string().uuid(),
  listingId: z.string().min(1).max(80),
  position: z.number().int().min(0).max(1_000_000),
});

export async function POST(req: Request) {
  const guard = await requirePlusPlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = impressionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid market impression payload.' }, { status: 400 });
  }

  await ensureDatabaseReady();
  const db = getDb();
  const now = new Date();
  const [session] = await db
    .select({
      id: schema.marketFeedSessions.id,
      algorithmVersion: schema.marketFeedSessions.algorithmVersion,
    })
    .from(schema.marketFeedSessions)
    .where(and(
      eq(schema.marketFeedSessions.id, parsed.data.sessionId),
      eq(schema.marketFeedSessions.userId, guard.user.id),
      gte(schema.marketFeedSessions.expiresAt, now),
    ))
    .limit(1);
  if (!session) {
    return NextResponse.json({ error: 'Market feed session expired.' }, { status: 409 });
  }

  const [listing] = await db
    .select({ id: schema.marketListings.id })
    .from(schema.marketListings)
    .where(and(
      eq(schema.marketListings.id, parsed.data.listingId),
      eq(schema.marketListings.isActive, true),
    ))
    .limit(1);
  if (!listing) return NextResponse.json({ error: 'Active listing not found.' }, { status: 404 });

  const inserted = await db.insert(schema.marketImpressions)
    .values({
      id: crypto.randomUUID(),
      userId: guard.user.id,
      marketListingId: listing.id,
      feedSessionId: session.id,
      algorithmVersion: session.algorithmVersion,
      position: parsed.data.position,
      shownAt: now,
    })
    .onConflictDoNothing({
      target: [schema.marketImpressions.feedSessionId, schema.marketImpressions.marketListingId],
    })
    .returning({ id: schema.marketImpressions.id });

  return NextResponse.json({ ok: true, recorded: inserted.length > 0 });
}
