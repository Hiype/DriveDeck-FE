import { NextResponse } from 'next/server';
import { and, count, eq, isNotNull, sql } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireUltimatePlan } from '@/src/lib/server/entitlements';
import { buildMarketFilterOptions } from '@/src/lib/server/marketFilterOptions';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requireUltimatePlan(req);
  if (!guard.ok) return guard.response;

  const db = getDb();
  const active = eq(schema.marketListings.isActive, true);

  const [sourceRows, makeRows, modelRows, bodyRows, driveRows, colorRows, cityRows] = await Promise.all([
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
      .selectDistinct({
        make: schema.marketListings.make,
        model: schema.marketListings.model,
      })
      .from(schema.marketListings)
      .where(
        and(
          active,
          sql`trim(${schema.marketListings.make}) <> ''`,
          sql`trim(${schema.marketListings.model}) <> ''`,
        ),
      )
      .limit(2000),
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

  return NextResponse.json(
    buildMarketFilterOptions({
      sources: sourceRows,
      makes: makeRows.map((row) => row.val),
      models: modelRows,
      bodyStyles: bodyRows.map((row) => row.val),
      drivetrains: driveRows.map((row) => row.val),
      colors: colorRows.map((row) => row.val),
      cities: cityRows.map((row) => row.val),
    }),
  );
}
