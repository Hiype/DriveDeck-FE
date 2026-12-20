import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import { getAuthProviderFlags } from '@/src/lib/auth';
import {
  buildFreeSubscriptionSummary,
  getUserSubscriptionSummary,
} from '@/src/lib/server/entitlements';
import { requireSession } from '@/src/lib/server/sessionGuard';
import { mapMembershipRow, normalizeProviderId } from '@/src/lib/server/groupMappers';
import type { UserPasskey } from '@/src/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const cookieHeader = req.headers.get('cookie') || '';
  if (!cookieHeader.includes('session_token=')) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      providerIds: [],
      passkeys: [],
      memberships: [],
      subscription: buildFreeSubscriptionSummary(),
      authConfig: getAuthProviderFlags(),
    });
  }

  const authResult = await requireSession(req, { requireVerifiedEmail: false });
  if (!authResult.ok || !authResult.user) return authResult.response;

  const { user } = authResult;
  const db = getDb();

  const [accountRows, passkeyRows, membershipRows, subscription] = await Promise.all([
    db
      .select({ providerId: schema.account.providerId })
      .from(schema.account)
      .where(eq(schema.account.userId, user.id)),
    db
      .select({
        id: schema.passkey.id,
        credentialID: schema.passkey.credentialID,
        userId: schema.passkey.userId,
        name: schema.passkey.name,
        counter: schema.passkey.counter,
        deviceType: schema.passkey.deviceType,
        backedUp: schema.passkey.backedUp,
        transports: schema.passkey.transports,
        createdAt: schema.passkey.createdAt,
      })
      .from(schema.passkey)
      .where(eq(schema.passkey.userId, user.id))
      .limit(1),
    user.emailVerified
      ? db
          .select({
            groupId: schema.groupMembers.groupId,
            groupName: schema.groups.name,
            role: schema.groupMembers.role,
            joinedAt: schema.groupMembers.joinedAt,
            updatedAt: schema.groupMembers.updatedAt,
          })
          .from(schema.groupMembers)
          .innerJoin(schema.groups, eq(schema.groups.id, schema.groupMembers.groupId))
          .where(eq(schema.groupMembers.userId, user.id))
          .orderBy(desc(schema.groupMembers.joinedAt))
      : Promise.resolve([]),
    getUserSubscriptionSummary(user.id).catch(() => buildFreeSubscriptionSummary()),
  ]);

  const providerIds = Array.from(
    new Set(accountRows.map((r) => normalizeProviderId(r.providerId)))
  );

  const passkeys: UserPasskey[] = passkeyRows.map((row) => ({
    id: row.id,
    credentialId: row.credentialID,
    uid: row.userId,
    label: row.name || 'Account Passkey',
    publicKey: '',
    counter: row.counter,
    deviceType: row.deviceType === 'singleDevice' ? 'singleDevice' : 'multiDevice',
    backedUp: row.backedUp,
    transports: row.transports ? row.transports.split(',').filter(Boolean) : [],
    createdAt: row.createdAt?.toISOString?.() ?? null,
  }));

  return NextResponse.json({
    authenticated: true,
    user,
    providerIds,
    passkeys,
    memberships: membershipRows.map(mapMembershipRow),
    subscription,
    authConfig: getAuthProviderFlags(),
  });
}
