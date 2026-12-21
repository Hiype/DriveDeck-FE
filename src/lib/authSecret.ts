import crypto from 'node:crypto';

export function resolveAuthSecret(
  configuredSecret = process.env.BETTER_AUTH_SECRET,
  isProductionBuild = process.env.NEXT_PHASE === 'phase-production-build'
): string {
  const secret = configuredSecret?.trim();
  if (secret) {
    if (secret.length < 16) {
      throw new Error('BETTER_AUTH_SECRET must contain at least 16 characters.');
    }
    return secret;
  }

  if (isProductionBuild) return crypto.randomBytes(32).toString('hex');

  throw new Error(
    'BETTER_AUTH_SECRET must be configured with a stable value so authentication sessions survive application restarts.'
  );
}