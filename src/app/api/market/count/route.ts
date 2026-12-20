import { NextResponse } from 'next/server';
import { and, count, eq, isNull } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireUltimatePlan } from '@/src/lib/server/entitlements';
import {
  buildMarketFilterConditions,
  marketFilterSchema,
} from '@/src/lib/server/marketQueries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const guard = await requireUltimatePlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const body = await req.json().catch(() => ({}));
  const parsed = marketFilterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid filter criteria.' }, { status: 400 });
  }

  const db = getDb();
  const conditions = buildMarketFilterConditions(parsed.data);

  const [[totalActive], [totalUnvoted]] = await Promise.all([
    db
      .select({ total: count() })
      .from(schema.marketListings)
      .where(and(...conditions)),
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
      .where(and(...conditions, isNull(schema.marketVotes.marketListingId))),
  ]);

  return NextResponse.json({
    totalMatches: Number(totalActive?.total ?? 0),
    unvotedMatches: Number(totalUnvoted?.total ?? 0),
  });
}
