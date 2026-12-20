import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { SAMPLE_LISTINGS } from '@/src/lib/sampleData';
import { clampListingPayload } from '@/src/lib/listingUtils';
import { requireSession } from '@/src/lib/server/sessionGuard';
import {
  generateInviteCode,
  generateSafeId,
  mapMembershipRow,
} from '@/src/lib/server/groupMappers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createGroupSchema = z.object({
  name: z.string().trim().min(1).max(80),
  includeSamples: z.boolean().optional().default(false),
});

export async function GET(req: Request) {
  const authResult = await requireSession(req, { requireVerifiedEmail: true });
  if (!authResult.ok) return authResult.response;

  const rows = await getDb()
    .select({
      groupId: schema.groupMembers.groupId,
      groupName: schema.groups.name,
      role: schema.groupMembers.role,
      joinedAt: schema.groupMembers.joinedAt,
      updatedAt: schema.groupMembers.updatedAt,
    })
    .from(schema.groupMembers)
    .innerJoin(schema.groups, eq(schema.groups.id, schema.groupMembers.groupId))
    .where(eq(schema.groupMembers.userId, authResult.user.id))
    .orderBy(desc(schema.groupMembers.joinedAt));

  return NextResponse.json({ memberships: rows.map(mapMembershipRow) });
}

export async function POST(req: Request) {
  const authResult = await requireSession(req, { requireVerifiedEmail: true });
  if (!authResult.ok) return authResult.response;

  let body: z.infer<typeof createGroupSchema>;
  try {
    body = createGroupSchema.parse(await req.json());
  } catch {
    return NextResponse.json({ error: 'Group name is required.' }, { status: 400 });
  }

  const { user } = authResult;
  const groupId = generateSafeId('grp_');
  const inviteCode = generateInviteCode();
  const db = getDb();

  await db.transaction(async (tx) => {
    await tx.insert(schema.groups).values({
      id: groupId,
      name: body.name,
      inviteCode,
      createdBy: user.id,
    });

    await tx.insert(schema.invites).values({
      code: inviteCode,
      groupId,
      groupName: body.name,
      createdBy: user.id,
      active: true,
    });

    await tx.insert(schema.groupMembers).values({
      groupId,
      userId: user.id,
      role: 'admin',
    });

    if (body.includeSamples) {
      for (const sample of SAMPLE_LISTINGS) {
        const clamped = clampListingPayload(sample);
        await tx.insert(schema.listings).values({
          id: generateSafeId('lst_'),
          groupId,
          ...clamped,
          addedBy: user.id,
          addedByName: user.name.slice(0, 120),
          voteScore: 0,
          wantCount: 0,
          likeCount: 0,
          passCount: 0,
        });
      }
    }
  });

  return NextResponse.json(
    {
      groupId,
      groupName: body.name,
      inviteCode,
    },
    { status: 201 }
  );
}
