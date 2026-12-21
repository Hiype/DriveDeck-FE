import { NextResponse } from 'next/server';
import { and, eq, lt } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import { requirePlusPlan } from '@/src/lib/server/entitlements';
import { marketFilterSchema } from '@/src/lib/server/marketQueries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const requestSchema = z.object({ filters: marketFilterSchema });

export async function POST(req: Request) {
  const guard = await requirePlusPlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid filter usage payload.' }, { status: 400 });
  }

  const { query: _query, featuresQuery: _featuresQuery, ...structuredFilters } = parsed.data.filters;
  const hasStructuredFilters = Object.values(structuredFilters).some((value) =>
    Array.isArray(value)
      ? value.length > 0
      : typeof value === 'string'
        ? value.trim().length > 0
        : value !== undefined && value !== false,
  );
  if (!hasStructuredFilters) return NextResponse.json({ ok: true, recorded: false });

  await ensureDatabaseReady();
  const db = getDb();
  const appliedAt = new Date();
  await db.insert(schema.marketFilterUsage).values({
    id: crypto.randomUUID(),
    userId: guard.user.id,
    filters: structuredFilters,
    appliedAt,
  });
  await db.delete(schema.marketFilterUsage)
    .where(and(
      eq(schema.marketFilterUsage.userId, guard.user.id),
      lt(schema.marketFilterUsage.appliedAt, new Date(appliedAt.getTime() - 180 * 86_400_000)),
    ));

  return NextResponse.json({ ok: true, recorded: true });
}
