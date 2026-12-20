import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requirePlusPlan } from '@/src/lib/server/entitlements';
import type { VoteDecision } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const voteSchema = z.object({
  decision: z.enum(['pass', 'like', 'want']),
});

function weightForDecision(decision: VoteDecision): number {
  if (decision === 'want') return 2;
  if (decision === 'like') return 1;
  return -1;
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requirePlusPlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const { id } = await context.params;
  const cleanId = id.trim();
  if (!cleanId || cleanId.length > 80) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = voteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid vote decision.' }, { status: 400 });
  }

  const db = getDb();
  const [existingListing] = await db
    .select({ id: schema.marketListings.id })
    .from(schema.marketListings)
    .where(eq(schema.marketListings.id, cleanId))
    .limit(1);

  if (!existingListing) {
    return NextResponse.json({ error: 'Car listing not found.' }, { status: 404 });
  }

  const decision = parsed.data.decision;
  const weight = weightForDecision(decision);
  const now = new Date();

  await db
    .insert(schema.marketVotes)
    .values({
      userId: guard.user.id,
      marketListingId: cleanId,
      decision,
      weight,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [schema.marketVotes.userId, schema.marketVotes.marketListingId],
      set: {
        decision,
        weight,
        updatedAt: now,
      },
    });

  return NextResponse.json({ ok: true, id: cleanId, decision, weight });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const guard = await requirePlusPlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const { id } = await context.params;
  const cleanId = id.trim();
  if (!cleanId || cleanId.length > 80) {
    return NextResponse.json({ error: 'Invalid listing ID.' }, { status: 400 });
  }

  await getDb()
    .delete(schema.marketVotes)
    .where(
      and(
        eq(schema.marketVotes.userId, guard.user.id),
        eq(schema.marketVotes.marketListingId, cleanId)
      )
    );

  return NextResponse.json({ ok: true, id: cleanId });
}
