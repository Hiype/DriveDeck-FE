import type { TranslationKey } from '../i18n/locales/en';

export type AuthActionMode = 'verifyEmail' | 'resetPassword' | 'recoverEmail';

export interface ParsedAuthAction {
  mode: AuthActionMode;
  oobCode: string;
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
    const oobCode = params.get('oobCode')?.trim() || '';
    if (!oobCode) return null;
    if (mode === 'verifyEmail' || mode === 'resetPassword' || mode === 'recoverEmail') {
      return { mode, oobCode };
    }
    return null;
  } catch {
    return null;
  }
}

export function mapFirebaseAuthErrorKey(err: unknown): TranslationKey {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';

  switch (code) {
    case 'auth/invalid-email':
      return 'errAuthInvalidEmail';
    case 'auth/user-disabled':
      return 'errAuthUserDisabled';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'errAuthInvalidCredentials';
    case 'auth/email-already-in-use':
      return 'errAuthEmailInUse';
    case 'auth/weak-password':
      return 'errAuthWeakPassword';
    case 'auth/too-many-requests':
      return 'errAuthTooManyRequests';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'signInCancelled';
    case 'auth/account-exists-with-different-credential':
      return 'errAuthAccountExistsDiffCred';
    case 'auth/operation-not-allowed':
      return 'errAuthProviderDisabled';
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return 'errAuthInvalidActionCode';
    case 'auth/requires-recent-login':
      return 'errAuthRequiresRecentLogin';
    default:
      return 'errAuthGeneric';
  }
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

export function getConnectedProviderIds(
  providerData?: ReadonlyArray<{ providerId?: string | null }>
): string[] {
  if (!providerData) return [];
  const unique = new Set<string>();
  for (const entry of providerData) {
    if (entry.providerId) unique.add(entry.providerId);
  }
  return Array.from(unique);
}
