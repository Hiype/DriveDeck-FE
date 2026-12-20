import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireUltimatePlan } from '@/src/lib/server/entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requireUltimatePlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const { id } = await context.params;
  const cleanId = id.trim();
  if (!cleanId || cleanId.length > 80) {
    return NextResponse.json({ error: 'Invalid preset ID.' }, { status: 400 });
  }

  await getDb()
    .delete(schema.marketFilterPresets)
    .where(
      and(
        eq(schema.marketFilterPresets.id, cleanId),
        eq(schema.marketFilterPresets.userId, guard.user.id)
      )
    );

  return NextResponse.json({ ok: true });
}
