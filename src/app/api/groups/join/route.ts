import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { extractInviteCode } from '@/src/lib/deckUtils';
import { requireSession } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const joinSchema = z.object({
  invite: z.string().trim().min(1).max(500),
});

export async function POST(req: Request) {
  const authResult = await requireSession(req, { requireVerifiedEmail: true });
  if (!authResult.ok) return authResult.response;

  let body: z.infer<typeof joinSchema>;
  try {
    body = joinSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid invite code or link.' }, { status: 400 });
  }

  const code = extractInviteCode(body.invite);
  if (!code || code.length < 6) {
    return NextResponse.json({ error: 'Invalid invite code or link.' }, { status: 400 });
  }

  const db = getDb();
  const [inviteRow] = await db
    .select({
      code: schema.invites.code,
      groupId: schema.invites.groupId,
      groupName: schema.groups.name,
      active: schema.invites.active,
    })
    .from(schema.invites)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.invites.groupId))
    .where(eq(schema.invites.code, code))
    .limit(1);

  if (!inviteRow) {
    return NextResponse.json(
      { error: 'Invite code not found. Ask the group admin for a fresh link or QR code.' },
      { status: 404 }
    );
  }

  if (!inviteRow.active) {
    return NextResponse.json(
      { error: 'This invite code has been deactivated by a group admin.' },
      { status: 410 }
    );
  }

  const [existing] = await db
    .select({ role: schema.groupMembers.role })
    .from(schema.groupMembers)
    .where(
      and(
        eq(schema.groupMembers.groupId, inviteRow.groupId),
        eq(schema.groupMembers.userId, authResult.user.id)
      )
    )
    .limit(1);

  if (!existing) {
    await db.transaction(async (tx) => {
      await tx
        .insert(schema.groupMembers)
        .values({
          groupId: inviteRow.groupId,
          userId: authResult.user.id,
          role: 'member',
          inviteCodeUsed: inviteRow.code,
        })
        .onConflictDoNothing();

      await emitGroupEvent(
        {
          groupId: inviteRow.groupId,
          type: 'member:updated',
          entityId: authResult.user.id,
          actorId: authResult.user.id,
        },
        tx
      );
    });
  }

  return NextResponse.json({
    groupId: inviteRow.groupId,
    groupName: inviteRow.groupName,
  });
}
