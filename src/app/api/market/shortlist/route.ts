import { NextResponse } from 'next/server';
import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requirePlusPlan } from '@/src/lib/server/entitlements';
import { mapMarketListingRow } from '@/src/lib/server/marketQueries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Returns every car the user swiped Like or Want on,
 * with Middle-button ("want") cars strictly pinned at the top.
 */
export async function GET(req: Request) {
  const guard = await requirePlusPlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const rows = await getDb()
    .select({
      listing: schema.marketListings,
      sourceName: schema.scraperSources.displayName,
      decision: schema.marketVotes.decision,
      votedAt: schema.marketVotes.updatedAt,
    })
    .from(schema.marketVotes)
    .innerJoin(
      schema.marketListings,
      eq(schema.marketListings.id, schema.marketVotes.marketListingId)
    )
    .leftJoin(
      schema.scraperSources,
      eq(schema.scraperSources.slug, schema.marketListings.sourceSlug)
    )
    .where(
      and(
        eq(schema.marketVotes.userId, guard.user.id),
        inArray(schema.marketVotes.decision, ['want', 'like'])
      )
    )
    .orderBy(
      sql`CASE WHEN ${schema.marketVotes.decision} = 'want' THEN 0 ELSE 1 END ASC`,
      desc(schema.marketVotes.updatedAt)
    );

  const items = rows.map((entry) =>
    mapMarketListingRow({
      ...entry.listing,
      sourceName: entry.sourceName,
      userDecision: entry.decision,
      userVotedAt: entry.votedAt,
    })
  );

  const wantItems = items.filter((item) => item.userDecision === 'want');
  const likeItems = items.filter((item) => item.userDecision === 'like');

  return NextResponse.json({
    items,
    wantCount: wantItems.length,
    likeCount: likeItems.length,
  });
}
