import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { getUserSubscriptionSummary } from '@/src/lib/server/entitlements';
import { requireSession } from '@/src/lib/server/sessionGuard';

export const dynamic = 'force-dynamic';

/**
 * GDPR Art. 15 (right of access) & Art. 20 (data portability) export endpoint.
 * Strictly returns only the authenticated user's own non-secret records.
 */
export async function GET(req: Request) {
  const session = await requireSession(req, { requireVerifiedEmail: false });
  if (!session.ok || !session.user) {
    return session.response!;
  }

  const userId = session.user.id;
  const db = getDb();

  try {
    const [
      userRows,
      accountRows,
      passkeyRows,
      membershipRows,
      groupVoteRows,
      marketVoteRows,
      presetRows,
      subscription,
    ] = await Promise.all([
      db
        .select({
          id: schema.user.id,
          name: schema.user.name,
          email: schema.user.email,
          emailVerified: schema.user.emailVerified,
          role: schema.user.role,
          createdAt: schema.user.createdAt,
          updatedAt: schema.user.updatedAt,
        })
        .from(schema.user)
        .where(eq(schema.user.id, userId))
        .limit(1),
      // Only provider identifier & timestamps — never expose password hashes or OAuth tokens
      db
        .select({
          providerId: schema.account.providerId,
          createdAt: schema.account.createdAt,
          updatedAt: schema.account.updatedAt,
        })
        .from(schema.account)
        .where(eq(schema.account.userId, userId)),
      // Only metadata — omit raw publicKey / credentialID blobs
      db
        .select({
          id: schema.passkey.id,
          name: schema.passkey.name,
          deviceType: schema.passkey.deviceType,
          backedUp: schema.passkey.backedUp,
          createdAt: schema.passkey.createdAt,
        })
        .from(schema.passkey)
        .where(eq(schema.passkey.userId, userId)),
      db
        .select({
          groupId: schema.groupMembers.groupId,
          groupName: schema.groups.name,
          role: schema.groupMembers.role,
          inviteCodeUsed: schema.groupMembers.inviteCodeUsed,
          joinedAt: schema.groupMembers.joinedAt,
        })
        .from(schema.groupMembers)
        .innerJoin(schema.groups, eq(schema.groupMembers.groupId, schema.groups.id))
        .where(eq(schema.groupMembers.userId, userId)),
      db
        .select({
          listingId: schema.votes.listingId,
          groupId: schema.votes.groupId,
          decision: schema.votes.decision,
          weight: schema.votes.weight,
          updatedAt: schema.votes.updatedAt,
        })
        .from(schema.votes)
        .where(eq(schema.votes.userId, userId)),
      db
        .select({
          marketListingId: schema.marketVotes.marketListingId,
          decision: schema.marketVotes.decision,
          weight: schema.marketVotes.weight,
          updatedAt: schema.marketVotes.updatedAt,
        })
        .from(schema.marketVotes)
        .where(eq(schema.marketVotes.userId, userId)),
      db
        .select({
          id: schema.marketFilterPresets.id,
          name: schema.marketFilterPresets.name,
          filters: schema.marketFilterPresets.filters,
          createdAt: schema.marketFilterPresets.createdAt,
          updatedAt: schema.marketFilterPresets.updatedAt,
        })
        .from(schema.marketFilterPresets)
        .where(eq(schema.marketFilterPresets.userId, userId)),
      getUserSubscriptionSummary(userId),
    ]);

    const payload = {
      exportedAt: new Date().toISOString(),
      controller: {
        name: 'Kristiāns Mūrmanis',
        status: 'Private individual (not a registered company)',
        address: 'Dižozolu iela 9, Rīga, Latvija',
        email: 'kristians.murmanis.km7@gmail.com',
      },
      profile: userRows[0] ?? null,
      linkedSignInMethods: accountRows,
      passkeys: passkeyRows,
      groupMemberships: membershipRows,
      groupVotes: groupVoteRows,
      allCarsVotes: marketVoteRows,
      savedFilterPresets: presetRows,
      subscription: {
        tier: subscription.tier,
        effectiveTier: subscription.effectiveTier,
        status: subscription.status,
        currentPeriodEnd: subscription.currentPeriodEnd,
        cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
      },
    };

    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': 'attachment; filename="drivedeck-my-data.json"',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (err) {
    console.error('[api/account/export] Failed to export user data:', err);
    return NextResponse.json(
      { error: 'Unable to prepare your data export right now.' },
      { status: 500 }
    );
  }
}
