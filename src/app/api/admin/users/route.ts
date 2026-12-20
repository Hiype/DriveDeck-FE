import { NextResponse } from 'next/server';
import { desc, eq, ilike, or } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireSiteAdmin, resolveEffectiveTier } from '@/src/lib/server/entitlements';
import type { AdminUserRow } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const guard = await requireSiteAdmin(req);
  if (!guard.ok) return guard.response;

  const url = new URL(req.url);
  const q = (url.searchParams.get('q') || '').trim();
  const db = getDb();

  const baseQuery = db
    .select({
      id: schema.user.id,
      name: schema.user.name,
      email: schema.user.email,
      emailVerified: schema.user.emailVerified,
      role: schema.user.role,
      createdAt: schema.user.createdAt,
      tier: schema.userSubscriptions.tier,
      status: schema.userSubscriptions.status,
      currentPeriodEnd: schema.userSubscriptions.currentPeriodEnd,
      adminOverrideTier: schema.userSubscriptions.adminOverrideTier,
    })
    .from(schema.user)
    .leftJoin(schema.userSubscriptions, eq(schema.userSubscriptions.userId, schema.user.id));

  const rows = q
    ? await baseQuery
        .where(or(ilike(schema.user.email, `%${q}%`), ilike(schema.user.name, `%${q}%`)))
        .orderBy(desc(schema.user.createdAt))
        .limit(60)
    : await baseQuery.orderBy(desc(schema.user.createdAt)).limit(60);

  const users: AdminUserRow[] = rows.map((row) => {
    const tier = row.tier ?? 'free';
    const status = row.status ?? 'free';
    const adminOverrideTier = row.adminOverrideTier ?? null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      emailVerified: row.emailVerified,
      role: row.role,
      tier,
      status,
      adminOverrideTier,
      effectiveTier: resolveEffectiveTier({
        tier,
        status,
        currentPeriodEnd: row.currentPeriodEnd,
        adminOverrideTier,
      }),
      createdAt: row.createdAt.toISOString(),
    };
  });

  return NextResponse.json({ users });
}
