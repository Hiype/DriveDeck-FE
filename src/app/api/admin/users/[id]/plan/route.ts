import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requireSiteAdmin } from '@/src/lib/server/entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const overrideSchema = z.object({
  adminOverrideTier: z.enum(['free', 'plus', 'ultimate']).nullable(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireSiteAdmin(req);
  if (!guard.ok) return guard.response;

  const { id } = await context.params;
  const cleanId = id.trim();
  if (!cleanId || cleanId.length > 80) {
    return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = overrideSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid plan override value.' }, { status: 400 });
  }

  const db = getDb();
  const [targetUser] = await db
    .select({ id: schema.user.id })
    .from(schema.user)
    .where(eq(schema.user.id, cleanId))
    .limit(1);

  if (!targetUser) {
    return NextResponse.json({ error: 'User not found.' }, { status: 404 });
  }

  const now = new Date();
  await db
    .insert(schema.userSubscriptions)
    .values({
      userId: cleanId,
      tier: 'free',
      status: 'free',
      adminOverrideTier: parsed.data.adminOverrideTier,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.userSubscriptions.userId,
      set: {
        adminOverrideTier: parsed.data.adminOverrideTier,
        updatedAt: now,
      },
    });

  return NextResponse.json({
    ok: true,
    userId: cleanId,
    adminOverrideTier: parsed.data.adminOverrideTier,
  });
}
