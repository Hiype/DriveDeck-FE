import { NextResponse } from 'next/server';
import { count, eq, isNotNull } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireUltimatePlan } from '@/src/lib/server/entitlements';
import type { MarketFilterOptions } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requireUltimatePlan(req);
  if (!guard.ok) return guard.response;

  const db = getDb();
  const active = eq(schema.marketListings.isActive, true);

  const [sourceRows, makeRows, bodyRows, driveRows, colorRows, cityRows] = await Promise.all([
    db
      .select({
        slug: schema.scraperSources.slug,
        displayName: schema.scraperSources.displayName,
        total: count(schema.marketListings.id),
      })
      .from(schema.scraperSources)
      .leftJoin(
        schema.marketListings,
        eq(schema.marketListings.sourceSlug, schema.scraperSources.slug)
      )
      .groupBy(schema.scraperSources.slug, schema.scraperSources.displayName),
    db
      .selectDistinct({ val: schema.marketListings.make })
      .from(schema.marketListings)
      .where(active)
      .limit(120),
    db
      .selectDistinct({ val: schema.marketListings.bodyStyle })
      .from(schema.marketListings)
      .where(isNotNull(schema.marketListings.bodyStyle))
      .limit(40),
    db
      .selectDistinct({ val: schema.marketListings.drivetrain })
      .from(schema.marketListings)
      .where(isNotNull(schema.marketListings.drivetrain))
      .limit(20),
    db
      .selectDistinct({ val: schema.marketListings.color })
      .from(schema.marketListings)
      .where(active)
      .limit(40),
    db
      .selectDistinct({ val: schema.marketListings.city })
      .from(schema.marketListings)
      .where(isNotNull(schema.marketListings.city))
      .limit(80),
  ]);

  const payload: MarketFilterOptions = {
    sources: sourceRows.map((r) => ({
      slug: r.slug,
      displayName: r.displayName,
      count: Number(r.total ?? 0),
    })),
    makes: makeRows
      .map((r) => r.val)
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
    bodyStyles: bodyRows
      .map((r) => r.val || '')
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
    drivetrains: driveRows
      .map((r) => r.val || '')
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
    colors: colorRows
      .map((r) => r.val)
      .filter((c) => c && c !== 'Unspecified')
      .sort((a, b) => a.localeCompare(b)),
    cities: cityRows
      .map((r) => r.val || '')
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b)),
  };

  return NextResponse.json(payload);
}
