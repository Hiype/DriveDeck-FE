import { NextResponse } from 'next/server';
import { and, count, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { hasUltimateAccess, requirePlusPlan } from '@/src/lib/server/entitlements';
import {
  buildMarketFilterConditions,
  buildMarketSortOrder,
  buildNotInCursorCondition,
  hasActiveMetricFilters,
  mapMarketListingRow,
  parseMarketFiltersFromSearchParams,
} from '@/src/lib/server/marketQueries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requirePlusPlan(req);
  if (!guard.ok || !guard.user || !guard.subscription) return guard.response;

  const url = new URL(req.url);
  const filters = parseMarketFiltersFromSearchParams(url.searchParams);
  const usingMetricFilters = hasActiveMetricFilters(filters);

  if (usingMetricFilters && !hasUltimateAccess(guard.subscription.effectiveTier)) {
    return NextResponse.json(
      { error: 'An Ultimate subscription is required to filter All cars by every metric.' },
      { status: 403 }
    );
  }

  const rawLimit = Number(url.searchParams.get('limit') || '30');
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 30;
  const offset = buildNotInCursorCondition(Number(url.searchParams.get('cursor') || '0'));

  const db = getDb();
  const baseConditions = buildMarketFilterConditions(filters);
  const unvotedCondition = and(
    ...baseConditions,
    isNull(schema.marketVotes.marketListingId)
  );

  const [rows, [totalRow]] = await Promise.all([
    db
      .select({
        listing: schema.marketListings,
        sourceName: schema.scraperSources.displayName,
      })
      .from(schema.marketListings)
      .leftJoin(
        schema.scraperSources,
        eq(schema.scraperSources.slug, schema.marketListings.sourceSlug)
      )
      .leftJoin(
        schema.marketVotes,
        and(
          eq(schema.marketVotes.marketListingId, schema.marketListings.id),
          eq(schema.marketVotes.userId, guard.user.id)
        )
      )
      .where(unvotedCondition)
      .orderBy(...buildMarketSortOrder(filters.sort))
      .limit(limit + 1)
      .offset(offset),
    db
      .select({ total: count() })
      .from(schema.marketListings)
      .leftJoin(
        schema.marketVotes,
        and(
          eq(schema.marketVotes.marketListingId, schema.marketListings.id),
          eq(schema.marketVotes.userId, guard.user.id)
        )
      )
      .where(unvotedCondition),
  ]);

  const hasMore = rows.length > limit;
  const pageRows = hasMore ? rows.slice(0, limit) : rows;

  return NextResponse.json({
    items: pageRows.map((entry) =>
      mapMarketListingRow({
        ...entry.listing,
        sourceName: entry.sourceName,
      })
    ),
    totalRemaining: Number(totalRow?.total ?? 0),
    nextCursor: hasMore ? offset + limit : null,
  });
}
