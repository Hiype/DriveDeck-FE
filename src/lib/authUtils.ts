import type { TranslationKey } from '../i18n/locales/en';

export type AuthActionMode = 'verifyEmail' | 'resetPassword' | 'recoverEmail';

export interface ParsedAuthAction {
  mode: AuthActionMode;
  token: string;
}

export function isValidEmail(raw: string): boolean {
  const email = raw.trim();
  if (email.length < 3 || email.length > 320) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

export function validatePassword(password: string): 'too_short' | 'ok' {
  if (password.length < 6) return 'too_short';
  return 'ok';
}

export function validateSignUpFields(input: {
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): TranslationKey | null {
  if (!input.displayName.trim()) return 'errAuthNameRequired';
  if (!isValidEmail(input.email)) return 'errAuthInvalidEmail';
  if (validatePassword(input.password) !== 'ok') return 'errAuthWeakPassword';
  if (input.password !== input.confirmPassword) return 'errAuthPasswordMismatch';
  return null;
}

export function parseAuthActionParams(search: string): ParsedAuthAction | null {
  try {
    const params = new URLSearchParams(search);
    const mode = params.get('mode');
    const token = (params.get('token') || params.get('oobCode') || '').trim();
    if (!token) return null;
    if (mode === 'verifyEmail' || mode === 'resetPassword' || mode === 'recoverEmail') {
      return { mode, token };
    }
    return null;
  } catch {
    return null;
  }
}

export function mapAuthErrorKey(err: unknown): TranslationKey {
  const rec = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : null;
  const code = rec && typeof rec.code === 'string' ? rec.code.toUpperCase() : '';
  const status = rec && typeof rec.status === 'number' ? rec.status : 0;
  const msg =
    err instanceof Error
      ? err.message.toLowerCase()
      : rec && typeof rec.message === 'string'
        ? rec.message.toLowerCase()
        : '';

  if (status === 429 || code.includes('TOO_MANY_REQUESTS') || msg.includes('too many requests')) {
    return 'errAuthTooManyRequests';
  }
  if (
    code === 'INVALID_EMAIL_OR_PASSWORD' ||
    code === 'INVALID_PASSWORD' ||
    code === 'USER_NOT_FOUND' ||
    msg.includes('invalid email or password')
  ) {
    return 'errAuthInvalidCredentials';
  }
  if (
    code === 'USER_ALREADY_EXISTS' ||
    code === 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL' ||
    msg.includes('already exists')
  ) {
    return 'errAuthEmailInUse';
  }
  if (code === 'INVALID_EMAIL' || msg.includes('invalid email')) {
    return 'errAuthInvalidEmail';
  }
  if (code === 'PASSWORD_TOO_SHORT' || msg.includes('password is too short')) {
    return 'errAuthWeakPassword';
  }
  if (
    code === 'INVALID_TOKEN' ||
    code === 'TOKEN_EXPIRED' ||
    msg.includes('invalid token') ||
    msg.includes('expired')
  ) {
    return 'errAuthInvalidActionCode';
  }
  if (code === 'EMAIL_NOT_VERIFIED' || msg.includes('not verified')) {
    return 'emailNotVerifiedYet';
  }
  if (code === 'AUTH_CANCELLED' || code === 'NOTALLOWEDERROR' || msg.includes('cancel')) {
    return 'signInCancelled';
  }
  if (code === 'PROVIDER_NOT_FOUND' || msg.includes('provider not found')) {
    return 'errAuthProviderDisabled';
  }
  if (code === 'ACCOUNT_ALREADY_LINKED_TO_DIFFERENT_USER') {
    return 'errAuthAccountExistsDiffCred';
  }
  return 'errAuthGeneric';
}

export function suggestPasskeyLabel(userAgent = ''): string {
  const ua = userAgent.toLowerCase();
  if (ua.includes('iphone')) return 'iPhone Passkey';
  if (ua.includes('ipad')) return 'iPad Passkey';
  if (ua.includes('mac os') || ua.includes('macintosh')) return 'Mac Touch ID Passkey';
  if (ua.includes('windows')) return 'Windows Hello Passkey';
  if (ua.includes('android')) return 'Android Passkey';
  if (ua.includes('linux')) return 'Linux Passkey';
  return 'Device Passkey';
}

export function getConnectedProviderIds(providerIds?: ReadonlyArray<string>): string[] {
  if (!providerIds) return [];
  return Array.from(new Set(providerIds.filter(Boolean)));
}
