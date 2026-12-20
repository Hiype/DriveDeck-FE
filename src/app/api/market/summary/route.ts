import { NextResponse } from 'next/server';
import { and, count, eq, gte, max } from 'drizzle-orm';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import {
  PLUS_PRICE_EUR,
  ULTIMATE_PRICE_EUR,
  isPaywallEnabled,
  isPolarConfigured,
} from '@/src/lib/server/entitlements';
import type { MarketSummaryStats } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Returns public aggregate availability metrics ONLY.
 * Never returns any gated listing rows.
 */
export async function GET() {
  const base: MarketSummaryStats = {
    availableCars: 0,
    newLast24h: 0,
    sourcesCount: 8,
    lastUpdatedAt: null,
    plusPriceEur: PLUS_PRICE_EUR,
    ultimatePriceEur: ULTIMATE_PRICE_EUR,
    polarConfigured: isPolarConfigured(),
    paywallEnabled: isPaywallEnabled(),
  };

  try {
    await ensureDatabaseReady();
    const db = getDb();
    const cutoff = new Date(Date.now() - 86_400_000);

    const [[activeRow], [recentRow], [sourceRow], [updatedRow]] = await Promise.all([
      db
        .select({ total: count() })
        .from(schema.marketListings)
        .where(eq(schema.marketListings.isActive, true)),
      db
        .select({ total: count() })
        .from(schema.marketListings)
        .where(
          and(
            eq(schema.marketListings.isActive, true),
            gte(schema.marketListings.firstSeenAt, cutoff)
          )
        ),
      db
        .select({ total: count() })
        .from(schema.scraperSources)
        .where(eq(schema.scraperSources.enabled, true)),
      db
        .select({ latest: max(schema.scraperSources.lastSuccessAt) })
        .from(schema.scraperSources),
    ]);

    return NextResponse.json({
      ...base,
      availableCars: Number(activeRow?.total ?? 0),
      newLast24h: Number(recentRow?.total ?? 0),
      sourcesCount: Number(sourceRow?.total ?? 8),
      lastUpdatedAt: updatedRow?.latest ? updatedRow.latest.toISOString() : null,
    });
  } catch {
    return NextResponse.json(base);
  }
}
