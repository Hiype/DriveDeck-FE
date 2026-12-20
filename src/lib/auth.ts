import crypto from 'node:crypto';
import { betterAuth, type BetterAuthPlugin } from 'better-auth';
import { APIError, createAuthMiddleware, getSessionFromCtx } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { passkey } from '@better-auth/passkey';
import { checkout, polar, portal, webhooks } from '@polar-sh/better-auth';
import { createPolarCore } from '@polar-sh/sdk/2026-10';
import { count, eq } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import {
  isAdminEmail,
  isPaywallEnabled,
  mapProductIdToTier,
  normalizePolarStatus,
} from './server/entitlements';
import {
  isSmtpConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './server/mailer';

const globalForAuth = globalThis as typeof globalThis & {
  __drivedeckAuthSecret?: string;
  __drivedeckAuth?: ReturnType<typeof createAuthInstance>;
};

function resolveAuthSecret(): string {
  const configured = process.env.BETTER_AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) return configured;

  if (!globalForAuth.__drivedeckAuthSecret) {
    if (process.env.NODE_ENV === 'production' && !process.env.NEXT_PHASE) {
      console.warn(
        '[auth] BETTER_AUTH_SECRET is not set. Using an ephemeral runtime secret; set BETTER_AUTH_SECRET in .env.prod so sessions survive restarts.'
      );
    }
    globalForAuth.__drivedeckAuthSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForAuth.__drivedeckAuthSecret;
}

function resolveBaseUrl(): string {
  const candidate =
    process.env.BETTER_AUTH_URL?.trim() ||
    process.env.APP_URL?.trim() ||
    'http://localhost:3000';
  return candidate.replace(/\/+$/, '');
}

function resolveTrustedOrigins(baseUrl: string): string[] {
  const origins = new Set<string>([baseUrl]);
  const extraLists = [
    process.env.BETTER_AUTH_TRUSTED_ORIGINS,
    process.env.WEBAUTHN_ORIGINS,
  ];
  for (const list of extraLists) {
    if (!list) continue;
    for (const item of list.split(',')) {
      const trimmed = item.trim().replace(/\/+$/, '');
      if (trimmed) origins.add(trimmed);
    }
  }
  return Array.from(origins);
}

function resolvePasskeyConfig(baseUrl: string) {
  let hostname = 'localhost';
  try {
    hostname = new URL(baseUrl).hostname;
  } catch {
    hostname = 'localhost';
  }
  const rpID = process.env.WEBAUTHN_RP_ID?.trim() || hostname;
  const origins = resolveTrustedOrigins(baseUrl);
  return {
    rpID,
    rpName: 'DriveDeck',
    origin: origins.length === 1 ? origins[0] : origins,
  };
}

export function shouldAutoVerifyEmail(): boolean {
  if (process.env.AUTH_AUTO_VERIFY_EMAIL === 'true') return true;
  if (process.env.AUTH_AUTO_VERIFY_EMAIL === 'false') return false;
  // Local/dev auto-verifies when SMTP is omitted so developers aren't blocked.
  return process.env.NODE_ENV !== 'production' && !isSmtpConfigured();
}

export function getAuthProviderFlags() {
  return {
    googleEnabled: Boolean(
      process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
    ),
    facebookEnabled: Boolean(
      process.env.FACEBOOK_CLIENT_ID?.trim() && process.env.FACEBOOK_CLIENT_SECRET?.trim()
    ),
    smtpEnabled: isSmtpConfigured(),
    autoVerify: shouldAutoVerifyEmail(),
  };
}

function createAuthInstance() {
  const baseUrl = resolveBaseUrl();
  const trustedOrigins = resolveTrustedOrigins(baseUrl);
  const autoVerify = shouldAutoVerifyEmail();
  const passkeyConfig = resolvePasskeyConfig(baseUrl);
  const useSecureCookies =
    baseUrl.startsWith('https://') ||
    (process.env.NODE_ENV === 'production' && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(baseUrl));

  const socialProviders: Record<string, { clientId: string; clientSecret: string }> = {};
  if (process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()) {
    socialProviders.google = {
      clientId: process.env.GOOGLE_CLIENT_ID.trim(),
      clientSecret: process.env.GOOGLE_CLIENT_SECRET.trim(),
    };
  }
  if (process.env.FACEBOOK_CLIENT_ID?.trim() && process.env.FACEBOOK_CLIENT_SECRET?.trim()) {
    socialProviders.facebook = {
      clientId: process.env.FACEBOOK_CLIENT_ID.trim(),
      clientSecret: process.env.FACEBOOK_CLIENT_SECRET.trim(),
    };
  }

  const plusProductId = process.env.POLAR_PRODUCT_ID_PLUS?.trim() || '';
  const ultimateProductId = process.env.POLAR_PRODUCT_ID_ULTIMATE?.trim() || '';
  const polarToken = process.env.POLAR_ACCESS_TOKEN?.trim() || '';
  const polarWebhookSecret = process.env.POLAR_WEBHOOK_SECRET?.trim() || '';
  const polarEnvironment =
    process.env.POLAR_SERVER?.trim().toLowerCase() === 'sandbox'
      ? 'sandbox'
      : 'production';

  const polarProducts = [
    ...(plusProductId ? [{ productId: plusProductId, slug: 'plus' }] : []),
    ...(ultimateProductId ? [{ productId: ultimateProductId, slug: 'ultimate' }] : []),
  ];

  const plugins: BetterAuthPlugin[] = [
    passkey({
      rpID: passkeyConfig.rpID,
      rpName: passkeyConfig.rpName,
      origin: passkeyConfig.origin,
    }),
  ];

  if (isPaywallEnabled() && polarToken) {
    const polarClient = createPolarCore({
      accessToken: polarToken,
      environment: polarEnvironment,
    });

    const polarSubPlugins: Parameters<typeof polar>[0]['use'] = [
      checkout({
        products: polarProducts.length > 0 ? polarProducts : undefined,
        successUrl: `${baseUrl}/?view=all-cars&checkout=success`,
        returnUrl: `${baseUrl}/?view=all-cars`,
        authenticatedUsersOnly: true,
        theme: 'dark',
      }),
      portal({
        returnUrl: `${baseUrl}/?view=profile`,
        theme: 'dark',
      }),
    ];

    if (polarWebhookSecret) {
      polarSubPlugins.push(
        webhooks({
          secret: polarWebhookSecret,
          onPayload: async (payload) => {
            await handlePolarWebhookPayload(payload);
          },
        })
      );
    }

    plugins.push(
      polar({
        client: polarClient,
        createCustomerOnSignUp: false,
        use: polarSubPlugins,
      }) as unknown as BetterAuthPlugin
    );
  }

  plugins.push(nextCookies());

  return betterAuth({
    secret: resolveAuthSecret(),
    baseURL: baseUrl,
    trustedOrigins,
    database: drizzleAdapter(getDb(), {
      provider: 'pg',
      schema,
    }),
    user: {
      additionalFields: {
        role: {
          type: 'string',
          required: false,
          defaultValue: 'user',
          input: false,
        },
      },
    },
    socialProviders,
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 6,
      requireEmailVerification: !autoVerify,
      sendResetPassword: async ({ user: targetUser, url }) => {
        await sendPasswordResetEmail({
          to: targetUser.email,
          name: targetUser.name,
          url,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: !autoVerify,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user: targetUser, url }) => {
        await sendVerificationEmail({
          to: targetUser.email,
          name: targetUser.name,
          url,
        });
      },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (userData) => {
            const nextData: Record<string, unknown> = { ...userData };
            if (autoVerify) {
              nextData.emailVerified = true;
            }
            if (isAdminEmail(userData.email)) {
              nextData.role = 'admin';
            }
            return { data: nextData };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Enforce DriveDeck's strict max 1 passkey per account rule on the server
        if (
          ctx.path === '/passkey/generate-register-options' ||
          ctx.path === '/passkey/verify-registration'
        ) {
          const session = ctx.context.session ?? (await getSessionFromCtx(ctx));
          if (session?.user?.id) {
            const [row] = await getDb()
              .select({ total: count() })
              .from(schema.passkey)
              .where(eq(schema.passkey.userId, session.user.id));
            if (Number(row?.total ?? 0) >= 1) {
              throw new APIError('CONFLICT', {
                message:
                  'Only one passkey is allowed per account. Remove your existing passkey first.',
              });
            }
          }
        }
      }),
    },
    advanced: {
      useSecureCookies,
      trustedProxyHeaders: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30, // 30 days
      updateAge: 60 * 60 * 24, // rotate daily
    },
    plugins,
  });
}

async function handlePolarWebhookPayload(payload: unknown): Promise<void> {
  if (!payload || typeof payload !== 'object') return;
  const event = payload as {
    type?: string;
    data?: Record<string, unknown>;
  };

  const eventType = event.type || '';
  if (!eventType.startsWith('subscription.')) return;

  const data = event.data;
  if (!data) return;

  const customer =
    data.customer && typeof data.customer === 'object'
      ? (data.customer as Record<string, unknown>)
      : undefined;

  const externalCustomerId =
    typeof customer?.external_id === 'string' && customer.external_id.trim()
      ? customer.external_id.trim()
      : typeof customer?.externalId === 'string' && customer.externalId.trim()
        ? customer.externalId.trim()
        : null;

  const customerEmail =
    typeof customer?.email === 'string' && customer.email.trim()
      ? customer.email.trim().toLowerCase()
      : null;

  const polarCustomerId =
    typeof data.customer_id === 'string'
      ? data.customer_id
      : typeof data.customerId === 'string'
        ? data.customerId
        : typeof customer?.id === 'string'
          ? customer.id
          : null;

  const polarSubscriptionId = typeof data.id === 'string' ? data.id : null;
  const polarProductId =
    typeof data.product_id === 'string'
      ? data.product_id
      : typeof data.productId === 'string'
        ? data.productId
        : null;

  const db = getDb();
  let targetUserId = externalCustomerId;

  if (!targetUserId && customerEmail) {
    const [matchedUser] = await db
      .select({ id: schema.user.id })
      .from(schema.user)
      .where(eq(schema.user.email, customerEmail))
      .limit(1);
    targetUserId = matchedUser?.id ?? null;
  }

  if (!targetUserId) {
    console.warn('[polar-webhook] Unable to match subscription event to a local user:', eventType);
    return;
  }

  const rawStatus = typeof data.status === 'string' ? data.status : 'free';
  const status =
    eventType === 'subscription.revoked' ? 'revoked' : normalizePolarStatus(rawStatus);
  const tier = mapProductIdToTier(polarProductId);

  const rawPeriodEnd =
    typeof data.current_period_end === 'string'
      ? data.current_period_end
      : typeof data.currentPeriodEnd === 'string'
        ? data.currentPeriodEnd
        : null;
  const parsedPeriodEnd = rawPeriodEnd ? new Date(rawPeriodEnd) : null;
  const currentPeriodEnd =
    parsedPeriodEnd && !Number.isNaN(parsedPeriodEnd.getTime()) ? parsedPeriodEnd : null;

  const cancelAtPeriodEnd = Boolean(data.cancel_at_period_end ?? data.cancelAtPeriodEnd);
  const now = new Date();

  await db
    .insert(schema.userSubscriptions)
    .values({
      userId: targetUserId,
      polarCustomerId,
      polarSubscriptionId,
      polarProductId,
      tier,
      status,
      currentPeriodEnd,
      cancelAtPeriodEnd,
      lastSyncedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: schema.userSubscriptions.userId,
      set: {
        polarCustomerId,
        polarSubscriptionId,
        polarProductId,
        tier,
        status,
        currentPeriodEnd,
        cancelAtPeriodEnd,
        lastSyncedAt: now,
        updatedAt: now,
      },
    });
}

export function getAuth() {
  if (!globalForAuth.__drivedeckAuth) {
    globalForAuth.__drivedeckAuth = createAuthInstance();
  }
  return globalForAuth.__drivedeckAuth;
}
