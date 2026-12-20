import { NextResponse } from 'next/server';
import { and, count, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requireGroupMember } from '@/src/lib/server/sessionGuard';
import { emitGroupEvent } from '@/src/lib/server/events';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const roleSchema = z.object({
  role: z.enum(['admin', 'member']),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string; uid: string }> }
) {
  const { id, uid } = await context.params;
  const authResult = await requireGroupMember(req, id, { requireAdmin: true });
  if (!authResult.ok) return authResult.response;

  let body: z.infer<typeof roleSchema>;
  try {
    body = roleSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Invalid role.' }, { status: 400 });
  }

  const db = getDb();

  // Prevent demoting the last remaining admin
  if (body.role === 'member') {
    const [admins] = await db
      .select({ total: count() })
      .from(schema.groupMembers)
      .where(and(eq(schema.groupMembers.groupId, id), eq(schema.groupMembers.role, 'admin')));
    const [target] = await db
      .select({ role: schema.groupMembers.role })
      .from(schema.groupMembers)
      .where(and(eq(schema.groupMembers.groupId, id), eq(schema.groupMembers.userId, uid)))
      .limit(1);
    if (!target) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }
    if (target.role === 'admin' && Number(admins?.total ?? 0) <= 1) {
      return NextResponse.json(
        { error: 'At least one group admin is required.' },
        { status: 409 }
      );
    }
  }

  let updatedCount = 0;
  await db.transaction(async (tx) => {
    const rows = await tx
      .update(schema.groupMembers)
      .set({ role: body.role, updatedAt: new Date() })
      .where(and(eq(schema.groupMembers.groupId, id), eq(schema.groupMembers.userId, uid)))
      .returning({ userId: schema.groupMembers.userId });
    updatedCount = rows.length;

    if (updatedCount > 0) {
      await emitGroupEvent(
        {
          groupId: id,
          type: 'member:updated',
          entityId: uid,
          actorId: authResult.user.id,
        },
        tx
      );
    }
  });

  if (updatedCount === 0) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, uid, role: body.role });
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string; uid: string }> }
) {
  const { id, uid } = await context.params;
  const authResult = await requireGroupMember(req, id);
  if (!authResult.ok) return authResult.response;

  const isSelf = authResult.user.id === uid;
  if (!isSelf && authResult.role !== 'admin') {
    return NextResponse.json({ error: 'Admin permission required.' }, { status: 403 });
  }

  const db = getDb();
  let deleted = false;

  await db.transaction(async (tx) => {
    const rows = await tx
      .delete(schema.groupMembers)
      .where(and(eq(schema.groupMembers.groupId, id), eq(schema.groupMembers.userId, uid)))
      .returning({ userId: schema.groupMembers.userId });
    deleted = rows.length > 0;

    if (deleted) {
      await emitGroupEvent(
        {
          groupId: id,
          type: 'member:removed',
          entityId: uid,
          actorId: authResult.user.id,
        },
        tx
      );
    }
  });

  if (!deleted) {
    return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
