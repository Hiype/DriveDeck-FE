import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';
import {
  mapGroupRow,
  mapListingRow,
  mapMemberRow,
  mapVoteRow,
} from '@/src/lib/server/groupMappers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const renameSchema = z.object({
  name: z.string().trim().min(1).max(80),
});

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  const db = getDb();
  const [groupRows, memberRows, listingRows, voteRows] = await Promise.all([
    db.select().from(schema.groups).where(eq(schema.groups.id, id)).limit(1),
    db
      .select({
        userId: schema.groupMembers.userId,
        name: schema.user.name,
        image: schema.user.image,
        role: schema.groupMembers.role,
        inviteCodeUsed: schema.groupMembers.inviteCodeUsed,
        joinedAt: schema.groupMembers.joinedAt,
        updatedAt: schema.groupMembers.updatedAt,
      })
      .from(schema.groupMembers)
      .innerJoin(schema.user, eq(schema.user.id, schema.groupMembers.userId))
      .where(eq(schema.groupMembers.groupId, id)),
    db
      .select()
      .from(schema.listings)
      .where(eq(schema.listings.groupId, id))
      .orderBy(desc(schema.listings.createdAt))
      .limit(200),
    db.select().from(schema.votes).where(eq(schema.votes.groupId, id)).limit(2000),
  ]);

  if (!groupRows[0]) {
    return NextResponse.json({ error: 'Group not found.' }, { status: 404 });
  }

  return NextResponse.json({
    group: mapGroupRow(groupRows[0]),
    members: memberRows.map(mapMemberRow),
    listings: listingRows.map(mapListingRow),
    votes: voteRows.map(mapVoteRow),
  });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const authResult = await requireGroupMember(req, id, { requireAdmin: true });
  if (!authResult.ok) return authResult.response;

  let body: z.infer<typeof renameSchema>;
  try {
    body = renameSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Group name cannot be empty.' }, { status: 400 });
  }

  const db = getDb();
  let updated: typeof schema.groups.$inferSelect | undefined;

  await db.transaction(async (tx) => {
    const [row] = await tx
      .update(schema.groups)
      .set({ name: body.name, updatedAt: new Date() })
      .where(eq(schema.groups.id, id))
      .returning();

    if (!row) return;
    updated = row;

    await tx
      .update(schema.invites)
      .set({ groupName: body.name })
      .where(eq(schema.invites.groupId, id));

    await emitGroupEvent(
      {
        groupId: id,
        type: 'group:updated',
        entityId: id,
        actorId: authResult.user.id,
      },
      tx
    );
  });

  if (!updated) {
    return NextResponse.json({ error: 'Group not found.' }, { status: 404 });
  }

  return NextResponse.json({ group: mapGroupRow(updated) });
}
