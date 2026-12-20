import { NextResponse } from 'next/server';
import {
  buildFreeSubscriptionSummary,
  getUserSubscriptionSummary,
} from '@/src/lib/server/entitlements';
import { requireSession } from '@/src/lib/server/sessionGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const session = await requireSession(req, { requireVerifiedEmail: false });
  if (!session.ok || !session.user) return session.response;

  const subscription = await getUserSubscriptionSummary(session.user.id).catch(() =>
    buildFreeSubscriptionSummary()
  );

  return NextResponse.json({ subscription });
}
