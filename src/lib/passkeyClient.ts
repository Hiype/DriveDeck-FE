'use client';

import type { UserPasskey } from '../types';
import { authClient } from './auth-client';
import { suggestPasskeyLabel } from './authUtils';

const PASSKEY_LOCK_STORAGE_KEY = 'drivedeck_passkey_lock';
const PASSKEY_PROMPT_DISMISSED_PREFIX = 'drivedeck_passkey_prompt_dismissed_';

export function isWebAuthnSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.PublicKeyCredential);
}

export async function isConditionalPasskeyAvailable(): Promise<boolean> {
  try {
    if (!isWebAuthnSupported()) return false;
    const pkc = window.PublicKeyCredential as {
      isConditionalMediationAvailable?: () => Promise<boolean>;
    };
    if (!pkc?.isConditionalMediationAvailable) return false;
    return await pkc.isConditionalMediationAvailable();
  } catch {
    return false;
  }
}

export function startConditionalPasskeyAutofill(
  onAuthenticated: () => void
): () => void {
  let cancelled = false;

  (async () => {
    try {
      const supported = await isConditionalPasskeyAvailable();
      if (!supported || cancelled) return;

      const result = await authClient.signIn.passkey({ autoFill: true });
      if (!cancelled && !result.error) {
        onAuthenticated();
      }
    } catch {
      // Silently ignore aborted/cancelled conditional ceremonies
    }
  })();

  return () => {
    cancelled = true;
  };
}

export function hasDismissedPasskeyPrompt(uid: string): boolean {
  if (!uid) return true;
  try {
    return localStorage.getItem(`${PASSKEY_PROMPT_DISMISSED_PREFIX}${uid}`) === '1';
  } catch {
    return false;
  }
}

export function markPasskeyPromptDismissed(uid: string): void {
  if (!uid) return;
  try {
    localStorage.setItem(`${PASSKEY_PROMPT_DISMISSED_PREFIX}${uid}`, '1');
  } catch {
    // Ignore storage errors
  }
}

export function isPasskeyLockActive(): boolean {
  try {
    return localStorage.getItem(PASSKEY_LOCK_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setPasskeyLockActive(locked: boolean): void {
  try {
    if (locked) {
      localStorage.setItem(PASSKEY_LOCK_STORAGE_KEY, '1');
    } else {
      localStorage.removeItem(PASSKEY_LOCK_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export async function registerPasskeyWithBetterAuth(
  existingPasskeys: UserPasskey[]
): Promise<void> {
  if (existingPasskeys.length >= 1) {
    throw new Error('Only one passkey is allowed per account. Remove your existing passkey first.');
  }

  const label = suggestPasskeyLabel(typeof navigator !== 'undefined' ? navigator.userAgent : '');
  const result = await authClient.passkey.addPasskey({ name: label });

  if (result?.error) {
    throw new Error(result.error.message || 'Passkey registration failed.');
  }
}

export async function signInWithPasskeyBetterAuth(): Promise<void> {
  const result = await authClient.signIn.passkey();
  if (result?.error) {
    const err = new Error(result.error.message || 'Passkey sign-in failed.') as Error & {
      code?: string;
    };
    if ('code' in result.error && typeof result.error.code === 'string') {
      err.code = result.error.code;
    }
    throw err;
  }
}

export async function deletePasskeyWithBetterAuth(passkey: UserPasskey): Promise<void> {
  const id = passkey.id;
  if (!id) {
    throw new Error('Unable to delete passkey: missing passkey identifier.');
  }
  const result = await authClient.passkey.deletePasskey({ id });
  if (result?.error) {
    throw new Error(result.error.message || 'Failed to remove passkey.');
  }
}
