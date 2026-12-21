import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { and, eq, gte, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import { requireSession } from '@/src/lib/server/sessionGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const viewSchema = z.object({
  viewType: z.enum(['description', 'next_image']),
  listingId: z.string().min(1).max(80),
  listingType: z.enum(['market', 'group']),
});

const VIEW_DEDUPE_WINDOW_MS = 2 * 60 * 1000;

export async function POST(
  req: Request,
  _context: { params: Promise<{ id?: string }> }
) {
  const guard = await requireSession(req, { requireVerifiedEmail: false });
  if (!guard.ok || !guard.user) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = viewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid view payload.' }, { status: 400 });
  }

  const { viewType, listingId, listingType } = parsed.data;
  const isMarket = listingType === 'market';

  await ensureDatabaseReady();
  const db = getDb();

  const table = isMarket ? schema.marketListings : schema.listings;
  const idColumn = isMarket ? schema.marketListings.id : schema.listings.id;

  const [existingListing] = await db.select({ id: idColumn }).from(table).where(eq(idColumn, listingId)).limit(1);

  if (!existingListing) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const now = new Date();
  const dedupeSince = new Date(now.getTime() - VIEW_DEDUPE_WINDOW_MS);

  const listingColumn = isMarket
    ? schema.listingViews.marketListingId
    : schema.listingViews.groupListingId;
  const otherColumn = isMarket
    ? schema.listingViews.groupListingId
    : schema.listingViews.marketListingId;

  const [alreadyViewed] = await db
    .select({ id: schema.listingViews.id })
    .from(schema.listingViews)
    .where(
      and(
        eq(listingColumn, listingId),
        isNull(otherColumn),
        eq(schema.listingViews.userId, guard.user.id),
        eq(schema.listingViews.viewType, viewType),
        gte(schema.listingViews.viewedAt, dedupeSince)
      )
    )
    .limit(1);

  if (alreadyViewed) {
    return NextResponse.json({ ok: true, recorded: false, viewType });
  }

  await db.insert(schema.listingViews).values({
    id: crypto.randomUUID(),
    marketListingId: isMarket ? listingId : null,
    groupListingId: isMarket ? null : listingId,
    userId: guard.user.id,
    viewType,
    viewedAt: now,
  });

  return NextResponse.json({ ok: true, recorded: true, viewType });
}
