import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { getUserSubscriptionSummary } from '@/src/lib/server/entitlements';
import { requireSession } from '@/src/lib/server/sessionGuard';

export const dynamic = 'force-dynamic';

const deleteAccountSchema = z.object({
  confirm: z.literal('DELETE'),
});

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host.toLowerCase() === host.split(',')[0].trim().toLowerCase();
  } catch {
    return false;
  }
}

/**
 * GDPR Art. 17 (right to erasure) permanent account deletion endpoint.
 * Foreign-key cascades erase sessions, linked sign-in accounts, passkeys,
 * memberships, votes, saved filters, and subscription records.
 */
export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  const session = await requireSession(req, { requireVerifiedEmail: false });
  if (!session.ok || !session.user) {
    return session.response!;
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: 'Please send a JSON body with confirm set to DELETE.' },
      { status: 400 }
    );
  }

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Confirmation required. Please type DELETE to permanently erase your account.' },
      { status: 400 }
    );
  }

  const userId = session.user.id;
  const db = getDb();

  try {
    const subscription = await getUserSubscriptionSummary(userId);
    const hadActiveSubscription =
      ['active', 'trialing', 'past_due'].includes(subscription.status) &&
      subscription.tier !== 'free' &&
      !subscription.cancelAtPeriodEnd;

    const deleted = await db
      .delete(schema.user)
      .where(eq(schema.user.id, userId))
      .returning({ id: schema.user.id });

    if (deleted.length === 0) {
      return NextResponse.json({ error: 'Account not found.' }, { status: 404 });
    }

    const res = NextResponse.json(
      {
        ok: true,
        hadActiveSubscription,
        message: hadActiveSubscription
          ? 'Your account and personal data have been deleted. If you have an active paid subscription billed via Polar, please also verify cancellation from your Polar receipt email or contact kristians.murmanis.km7@gmail.com.'
          : 'Your account and personal data have been permanently deleted.',
      },
      {
        status: 200,
        headers: { 'Cache-Control': 'no-store' },
      }
    );

    // Clear Better Auth session cookies on best-effort basis
    const isHttps =
      req.headers.get('x-forwarded-proto') === 'https' ||
      req.url.startsWith('https://') ||
      (process.env.BETTER_AUTH_URL ?? process.env.APP_URL ?? '').startsWith('https://');
    for (const cookieName of [
      'better-auth.session_token',
      '__Secure-better-auth.session_token',
    ]) {
      res.cookies.set(cookieName, '', {
        path: '/',
        maxAge: 0,
        httpOnly: true,
        ...(isHttps
          ? { secure: true, sameSite: 'none' as const, partitioned: true }
          : { sameSite: 'lax' as const }),
      });
    }

    return res;
  } catch (err) {
    console.error('[api/account] Failed to delete account:', err);
    return NextResponse.json(
      { error: 'Unable to delete your account right now. Please contact kristians.murmanis.km7@gmail.com.' },
      { status: 500 }
    );
  }
}
