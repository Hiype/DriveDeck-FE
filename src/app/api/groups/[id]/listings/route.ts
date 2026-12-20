import { NextResponse } from 'next/server';
import { getDb, schema } from '@/src/db';
import { clampListingPayload } from '@/src/lib/listingUtils';
import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';
import { generateSafeId, mapListingRow } from '@/src/lib/server/groupMappers';
import type { ScrapedListingDraft } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  let rawDraft: ScrapedListingDraft;
  try {
    rawDraft = (await req.json()) as ScrapedListingDraft;
    if (!rawDraft || typeof rawDraft !== 'object') {
      throw new Error('Invalid draft');
    }
  } catch {
    return NextResponse.json({ error: 'Invalid listing payload.' }, { status: 400 });
  }

  const clamped = clampListingPayload(rawDraft);
  if (!clamped.title.trim()) {
    return NextResponse.json({ error: 'Listing title is required.' }, { status: 400 });
  }

  const listingId = generateSafeId('lst_');
  const db = getDb();
  let created: typeof schema.listings.$inferSelect | undefined;

  await db.transaction(async (tx) => {
    const [row] = await tx
      .insert(schema.listings)
      .values({
        id: listingId,
        groupId: id,
        ...clamped,
        sourceMarketListingId: null,
        isActive: true,
        removedAt: null,
        addedBy: authResult.user.id,
        addedByName: authResult.user.name.slice(0, 120),
        voteScore: 0,
        wantCount: 0,
        likeCount: 0,
        passCount: 0,
      })
      .returning();
    created = row;

    await emitGroupEvent(
      {
        groupId: id,
        type: 'listing:created',
        entityId: listingId,
        actorId: authResult.user.id,
      },
      tx
    );
  });

  if (!created) {
    return NextResponse.json({ error: 'Failed to save listing.' }, { status: 500 });
  }

  return NextResponse.json({ listing: mapListingRow(created) }, { status: 201 });
}
