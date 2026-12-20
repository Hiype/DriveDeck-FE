import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';
import { generateInviteCode } from '@/src/lib/server/groupMappers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const authResult = await requireGroupMember(req, id, { requireAdmin: true });
  if (!authResult.ok) return authResult.response;

  const db = getDb();
  const newCode = generateInviteCode();
  let found = false;

  await db.transaction(async (tx) => {
    const [groupRow] = await tx
      .select()
      .from(schema.groups)
      .where(eq(schema.groups.id, id))
      .limit(1);

    if (!groupRow) return;
    found = true;

    await tx.insert(schema.invites).values({
      code: newCode,
      groupId: id,
      groupName: groupRow.name,
      createdBy: authResult.user.id,
      active: true,
    });

    await tx
      .update(schema.groups)
      .set({ inviteCode: newCode, updatedAt: new Date() })
      .where(eq(schema.groups.id, id));

    if (groupRow.inviteCode) {
      await tx
        .update(schema.invites)
        .set({ active: false })
        .where(eq(schema.invites.code, groupRow.inviteCode));
    }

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

  if (!found) {
    return NextResponse.json({ error: 'Group not found.' }, { status: 404 });
  }

  return NextResponse.json({ inviteCode: newCode });
}
