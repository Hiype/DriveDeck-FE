import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, schema } from '@/src/db';
import type {
  PlanTier,
  SubscriptionStatus,
  SubscriptionSummary,
  UserRole,
} from '@/src/types';
import { requireSession, type AuthenticatedUser } from './sessionGuard';

export const PLUS_PRICE_EUR = 5;
export const ULTIMATE_PRICE_EUR = 12;

export function isPaywallEnabled(): boolean {
  return process.env.PAYWALL_ENABLED?.trim().toLowerCase() === 'true';
}

export function isPolarConfigured(): boolean {
  if (!isPaywallEnabled()) return false;
  return Boolean(
    process.env.POLAR_ACCESS_TOKEN?.trim() &&
      process.env.POLAR_PRODUCT_ID_PLUS?.trim() &&
      process.env.POLAR_PRODUCT_ID_ULTIMATE?.trim()
  );
}

export function getPolarProductTierMap(): {
  plusProductId: string;
  ultimateProductId: string;
} {
  return {
    plusProductId: process.env.POLAR_PRODUCT_ID_PLUS?.trim() || '',
    ultimateProductId: process.env.POLAR_PRODUCT_ID_ULTIMATE?.trim() || '',
  };
}

export function mapProductIdToTier(productId?: string | null): PlanTier {
  if (!productId) return 'free';
  const { plusProductId, ultimateProductId } = getPolarProductTierMap();
  if (ultimateProductId && productId === ultimateProductId) return 'ultimate';
  if (plusProductId && productId === plusProductId) return 'plus';
  return 'free';
}

export function parseAdminEmailSet(): Set<string> {
  const raw = process.env.ADMIN_EMAILS?.trim();
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

export function isAdminEmail(email?: string | null): boolean {
  if (!email) return false;
  return parseAdminEmailSet().has(email.trim().toLowerCase());
}

export function resolveEffectiveTier(params: {
  tier: PlanTier;
  status: SubscriptionStatus;
  currentPeriodEnd?: Date | null;
  adminOverrideTier?: PlanTier | null;
}): PlanTier {
  if (params.adminOverrideTier) {
    return params.adminOverrideTier;
  }
  const activeStatuses: SubscriptionStatus[] = ['active', 'trialing', 'past_due'];
  if (activeStatuses.includes(params.status)) {
    return params.tier;
  }
  if (
    params.status === 'canceled' &&
    params.currentPeriodEnd &&
    params.currentPeriodEnd.getTime() > Date.now()
  ) {
    return params.tier;
  }
  return 'free';
}

export function hasPlusAccess(tier: PlanTier): boolean {
  return tier === 'plus' || tier === 'ultimate';
}

export function hasUltimateAccess(tier: PlanTier): boolean {
  return tier === 'ultimate';
}

export function normalizePolarStatus(rawStatus?: string | null): SubscriptionStatus {
  switch ((rawStatus || '').toLowerCase()) {
    case 'active':
      return 'active';
    case 'trialing':
      return 'trialing';
    case 'past_due':
      return 'past_due';
    case 'canceled':
      return 'canceled';
    case 'revoked':
    case 'unpaid':
      return 'revoked';
    case 'incomplete':
    case 'incomplete_expired':
      return 'incomplete';
    default:
      return 'free';
  }
}

export function buildFreeSubscriptionSummary(): SubscriptionSummary {
  const paywallEnabled = isPaywallEnabled();
  return {
    tier: 'free',
    effectiveTier: paywallEnabled ? 'free' : 'ultimate',
    status: 'free',
    currentPeriodEnd: null,
    cancelAtPeriodEnd: false,
    adminOverrideTier: null,
    polarConfigured: isPolarConfigured(),
    plusPriceEur: PLUS_PRICE_EUR,
    ultimatePriceEur: ULTIMATE_PRICE_EUR,
    hasActivePortal: false,
    paywallEnabled,
  };
}

export async function getUserSubscriptionSummary(userId: string): Promise<SubscriptionSummary> {
  const paywallEnabled = isPaywallEnabled();
  const [row] = await getDb()
    .select()
    .from(schema.userSubscriptions)
    .where(eq(schema.userSubscriptions.userId, userId))
    .limit(1);

  if (!row) {
    return buildFreeSubscriptionSummary();
  }

  const effectiveTier = paywallEnabled
    ? resolveEffectiveTier({
        tier: row.tier,
        status: row.status,
        currentPeriodEnd: row.currentPeriodEnd,
        adminOverrideTier: row.adminOverrideTier,
      })
    : 'ultimate';

  return {
    tier: row.tier,
    effectiveTier,
    status: row.status,
    currentPeriodEnd: row.currentPeriodEnd ? row.currentPeriodEnd.toISOString() : null,
    cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
    adminOverrideTier: row.adminOverrideTier ?? null,
    polarConfigured: isPolarConfigured(),
    plusPriceEur: PLUS_PRICE_EUR,
    ultimatePriceEur: ULTIMATE_PRICE_EUR,
    hasActivePortal: paywallEnabled && Boolean(row.polarCustomerId && isPolarConfigured()),
    paywallEnabled,
  };
}

export async function syncAdminRoleIfConfigured(userId: string, email: string, currentRole: UserRole): Promise<UserRole> {
  if (currentRole === 'admin') return 'admin';
  if (!isAdminEmail(email)) return currentRole;

  await getDb()
    .update(schema.user)
    .set({ role: 'admin', updatedAt: new Date() })
    .where(eq(schema.user.id, userId));
  return 'admin';
}

export interface EntitlementGuardResult {
  ok: boolean;
  user?: AuthenticatedUser;
  subscription?: SubscriptionSummary;
  response?: NextResponse;
}

export async function requirePlusPlan(req: Request): Promise<EntitlementGuardResult> {
  const session = await requireSession(req, { requireVerifiedEmail: true });
  if (!session.ok || !session.user) {
    return { ok: false, response: session.response };
  }

  const subscription = await getUserSubscriptionSummary(session.user.id);
  if (!hasPlusAccess(subscription.effectiveTier)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'A Plus or Ultimate subscription is required to access All cars.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: session.user, subscription };
}

export async function requireUltimatePlan(req: Request): Promise<EntitlementGuardResult> {
  const session = await requireSession(req, { requireVerifiedEmail: true });
  if (!session.ok || !session.user) {
    return { ok: false, response: session.response };
  }

  const subscription = await getUserSubscriptionSummary(session.user.id);
  if (!hasUltimateAccess(subscription.effectiveTier)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'An Ultimate subscription is required to filter All cars by every metric.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: session.user, subscription };
}

export async function requireSiteAdmin(req: Request): Promise<EntitlementGuardResult> {
  const session = await requireSession(req, { requireVerifiedEmail: true });
  if (!session.ok || !session.user) {
    return { ok: false, response: session.response };
  }

  if (session.user.role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Administrator access required.' },
        { status: 403 }
      ),
    };
  }

  return { ok: true, user: session.user };
}
