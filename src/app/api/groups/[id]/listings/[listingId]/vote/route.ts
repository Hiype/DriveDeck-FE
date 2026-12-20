import { NextResponse } from 'next/server';
import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { computeUndoVoteDelta, computeVoteDelta } from '@/src/lib/deckUtils';
import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';
import { mapListingRow, mapVoteRow } from '@/src/lib/server/groupMappers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const voteSchema = z.object({
  decision: z.enum(['pass', 'like', 'want']),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string; listingId: string }> }
) {
  const { id, listingId } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  let body: z.infer<typeof voteSchema>;
  try {
    body = voteSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid vote decision.' }, { status: 400 });
  }

  const db = getDb();
  let result:
    | { listing: typeof schema.listings.$inferSelect; vote: typeof schema.votes.$inferSelect }
    | null = null;

  await db.transaction(async (tx) => {
    const [listingRow] = await tx
      .select({ id: schema.listings.id })
      .from(schema.listings)
      .where(and(eq(schema.listings.id, listingId), eq(schema.listings.groupId, id)))
      .limit(1);

    if (!listingRow) return;

    const [prevVote] = await tx
      .select()
      .from(schema.votes)
      .where(and(eq(schema.votes.listingId, listingId), eq(schema.votes.userId, authResult.user.id)))
      .limit(1);

    const delta = computeVoteDelta(body.decision, prevVote?.decision);

    const [savedVote] = await tx
      .insert(schema.votes)
      .values({
        listingId,
        userId: authResult.user.id,
        groupId: id,
        decision: body.decision,
        weight: delta.newWeight,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [schema.votes.listingId, schema.votes.userId],
        set: {
          decision: body.decision,
          weight: delta.newWeight,
          updatedAt: new Date(),
        },
      })
      .returning();

    const [updatedListing] = await tx
      .update(schema.listings)
      .set({
        voteScore: sql`GREATEST(0, ${schema.listings.voteScore} + ${delta.deltaScore})`,
        wantCount: sql`GREATEST(0, ${schema.listings.wantCount} + ${delta.deltaWant})`,
        likeCount: sql`GREATEST(0, ${schema.listings.likeCount} + ${delta.deltaLike})`,
        passCount: sql`GREATEST(0, ${schema.listings.passCount} + ${delta.deltaPass})`,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.listings.id, listingId), eq(schema.listings.groupId, id)))
      .returning();

    if (savedVote && updatedListing) {
      result = { listing: updatedListing, vote: savedVote };
      await emitGroupEvent(
        {
          groupId: id,
          type: 'vote:updated',
          entityId: listingId,
          actorId: authResult.user.id,
        },
        tx
      );
    }
  });

  if (!result) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  return NextResponse.json({
    listing: mapListingRow(result.listing),
    vote: mapVoteRow(result.vote),
  });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; listingId: string }> }
) {
  const { id, listingId } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  const db = getDb();
  let updatedListing: typeof schema.listings.$inferSelect | null = null;

  await db.transaction(async (tx) => {
    const [prevVote] = await tx
      .delete(schema.votes)
      .where(
        and(
          eq(schema.votes.listingId, listingId),
          eq(schema.votes.userId, authResult.user.id),
          eq(schema.votes.groupId, id)
        )
      )
      .returning();

    if (!prevVote) return;

    const delta = computeUndoVoteDelta(prevVote.decision);
    const [row] = await tx
      .update(schema.listings)
      .set({
        voteScore: sql`GREATEST(0, ${schema.listings.voteScore} + ${delta.deltaScore})`,
        wantCount: sql`GREATEST(0, ${schema.listings.wantCount} + ${delta.deltaWant})`,
        likeCount: sql`GREATEST(0, ${schema.listings.likeCount} + ${delta.deltaLike})`,
        passCount: sql`GREATEST(0, ${schema.listings.passCount} + ${delta.deltaPass})`,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.listings.id, listingId), eq(schema.listings.groupId, id)))
      .returning();

    if (row) {
      updatedListing = row;
      await emitGroupEvent(
        {
          groupId: id,
          type: 'vote:updated',
          entityId: listingId,
          actorId: authResult.user.id,
        },
        tx
      );
    }
  });

  if (!updatedListing) {
    return NextResponse.json({ ok: true, listing: null });
  }

  return NextResponse.json({ ok: true, listing: mapListingRow(updatedListing) });
}
