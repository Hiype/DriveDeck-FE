import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import { getListingStats } from '@/src/lib/server/marketQueries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const cleanId = id.trim();
  if (!cleanId || cleanId.length > 80) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  await ensureDatabaseReady();
  const db = getDb();

  const [listing] = await db
    .select({
      id: schema.marketListings.id,
      ssComCreatedAt: schema.marketListings.ssComCreatedAt,
    })
    .from(schema.marketListings)
    .where(eq(schema.marketListings.id, cleanId))
    .limit(1);

  if (!listing) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  const stats = await getListingStats(db, cleanId);

  return NextResponse.json({
    ok: true,
    id: cleanId,
    ssComCreatedAt: listing.ssComCreatedAt ?? null,
    uniqueViews: stats.uniqueViews,
    totalViews: stats.totalViews,
    likeCount: stats.likeCount,
    wantCount: stats.wantCount,
  });
}
