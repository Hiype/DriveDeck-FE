import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { clampListingPayload } from '@/src/lib/listingUtils';
import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';
import { mapListingRow } from '@/src/lib/server/groupMappers';
import type { ScrapedListingDraft } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; listingId: string }> }
) {
  const { id, listingId } = await context.params;
  const authResult = await requireGroupMember(req, id, { requireAdmin: true });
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
  const db = getDb();
  let updated: typeof schema.listings.$inferSelect | undefined;

  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(schema.listings)
      .set({
        ...clamped,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.listings.id, listingId), eq(schema.listings.groupId, id)))
      .returning();
    updated = row;

    if (row) {
      await emitGroupEvent(
        {
          groupId: id,
          type: 'listing:updated',
          entityId: listingId,
          actorId: authResult.user.id,
        },
        tx
      );
    }
  });

  if (!updated) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  return NextResponse.json({ listing: mapListingRow(updated) });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; listingId: string }> }
) {
  const { id, listingId } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  const db = getDb();
  const [existing] = await db
    .select({ id: schema.listings.id, addedBy: schema.listings.addedBy })
    .from(schema.listings)
    .where(and(eq(schema.listings.id, listingId), eq(schema.listings.groupId, id)))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: 'Listing not found.' }, { status: 404 });
  }

  if (authResult.role !== 'admin' && existing.addedBy !== authResult.user.id) {
    return NextResponse.json(
      { error: 'Only admins or the listing author can delete this listing.' },
      { status: 403 }
    );
  }

  await db.transaction(async (tx) => {
    await tx
      .delete(schema.listings)
      .where(and(eq(schema.listings.id, listingId), eq(schema.listings.groupId, id)));

    await emitGroupEvent(
      {
        groupId: id,
        type: 'listing:deleted',
        entityId: listingId,
        actorId: authResult.user.id,
      },
      tx
    );
  });

  return NextResponse.json({ ok: true });
}
