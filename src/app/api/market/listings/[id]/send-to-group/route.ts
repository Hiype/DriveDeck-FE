import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requirePlusPlan } from '@/src/lib/server/entitlements';
import { emitGroupEvent } from '@/src/lib/server/events';
import { getGroupMembershipRole } from '@/src/lib/server/sessionGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const sendSchema = z.object({
  groupId: z.string().min(1).max(80),
});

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
  const parsed = sendSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please select a valid group.' }, { status: 400 });
  }

  const groupId = parsed.data.groupId.trim();
  const role = await getGroupMembershipRole(groupId, guard.user.id);
  if (!role) {
    return NextResponse.json({ error: 'You are not a member of that group.' }, { status: 403 });
  }

  const db = getDb();
  const [marketRow] = await db
    .select()
    .from(schema.marketListings)
    .where(eq(schema.marketListings.id, cleanId))
    .limit(1);

  if (!marketRow) {
    return NextResponse.json({ error: 'Car listing not found.' }, { status: 404 });
  }

  if (!marketRow.isActive) {
    return NextResponse.json(
      {
        error: 'This listing is sold or removed and can no longer be sent to a group.',
      },
      { status: 409 }
    );
  }

  const newListingId = `car_${crypto.randomBytes(8).toString('hex')}`;
  const now = new Date();

  await db.insert(schema.listings).values({
    id: newListingId,
    groupId,
    title: marketRow.title,
    make: marketRow.make,
    model: marketRow.model,
    year: marketRow.year || 2022,
    price: marketRow.priceEur,
    currency: 'EUR',
    engineType: marketRow.engineType,
    transmission: marketRow.transmission,
    mileageKm: marketRow.mileageKm,
    color: marketRow.color,
    fuelConsumption: marketRow.fuelConsumption,
    description: marketRow.description,
    images: marketRow.images,
    categorizedFeatures: marketRow.categorizedFeatures,
    sourceUrl: marketRow.sourceUrl,
    sourceMarketListingId: marketRow.id,
    isActive: true,
    removedAt: null,
    addedBy: guard.user.id,
    addedByName: guard.user.name,
    voteScore: 0,
    wantCount: 0,
    likeCount: 0,
    passCount: 0,
    createdAt: now,
    updatedAt: now,
  });

  await emitGroupEvent({
    groupId,
    type: 'listing:created',
    entityId: newListingId,
    actorId: guard.user.id,
  });

  return NextResponse.json({ ok: true, listingId: newListingId, groupId });
}
