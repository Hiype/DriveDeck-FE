import type { User } from 'firebase/auth';
import {
  browserSupportsWebAuthn,
  platformAuthenticatorIsAvailable,
  startAuthentication,
  startRegistration,
  WebAuthnAbortService,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/browser';
import type { UserPasskey } from '../types';
import { listUserPasskeys, saveUserPasskey, updatePasskeyUsage } from './firestoreService';
import { suggestPasskeyLabel } from './authUtils';

const PASSKEY_HINT_STORAGE_KEY = 'drivedeck_passkey_hint';
const PASSKEY_LOCK_STORAGE_KEY = 'drivedeck_passkey_lock';
const PASSKEY_PROMPT_DISMISSED_PREFIX = 'drivedeck_passkey_prompt_dismissed_';

export interface LocalPasskeyHint {
  uid: string;
  email: string;
  displayName: string;
  credentialIds: string[];
}

export function isWebAuthnSupported(): boolean {
  try {
    return browserSupportsWebAuthn();
  } catch {
    return false;
  }
}

export async function isPlatformAuthenticatorReady(): Promise<boolean> {
  try {
    if (!browserSupportsWebAuthn()) return false;
    return await platformAuthenticatorIsAvailable();
  } catch {
    return false;
  }
}

export async function isConditionalPasskeyAvailable(): Promise<boolean> {
  try {
    if (!browserSupportsWebAuthn()) return false;
    const pkc = (window as unknown as {
      PublicKeyCredential?: { isConditionalMediationAvailable?: () => Promise<boolean> };
    }).PublicKeyCredential;
    if (!pkc?.isConditionalMediationAvailable) return false;
    return await pkc.isConditionalMediationAvailable();
  } catch {
    return false;
  }
}

export function startConditionalPasskeyAutofill(
  onAssertion: (response: AuthenticationResponseJSON) => void
): () => void {
  let cancelled = false;

  (async () => {
    try {
      const supported = await isConditionalPasskeyAvailable();
      if (!supported || cancelled) return;

      const optsRes = await fetch('/api/passkeys/auth/options', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      if (!optsRes.ok || cancelled) return;
      const optsData = await optsRes.json();
      if (!optsData?.options || cancelled) return;

      const assertion = await startAuthentication({
        optionsJSON: optsData.options,
        useBrowserAutofill: true,
      });
      if (!cancelled) {
        onAssertion(assertion);
      }
    } catch {
      // Aborted or cancelled silently when modal closes or changes step
    }
  })();

  return () => {
    cancelled = true;
    try {
      WebAuthnAbortService.cancelCeremony();
    } catch {
      // Ignore abort errors
    }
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

export function readPasskeyHint(): LocalPasskeyHint | null {
  try {
    const raw = localStorage.getItem(PASSKEY_HINT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalPasskeyHint>;
    if (!parsed.uid || !Array.isArray(parsed.credentialIds)) return null;
    return {
      uid: String(parsed.uid),
      email: String(parsed.email || ''),
      displayName: String(parsed.displayName || 'Driver'),
      credentialIds: parsed.credentialIds.filter((x): x is string => typeof x === 'string'),
    };
  } catch {
    return null;
  }
}

export function savePasskeyHint(hint: LocalPasskeyHint | null): void {
  try {
    if (!hint || hint.credentialIds.length === 0) {
      localStorage.removeItem(PASSKEY_HINT_STORAGE_KEY);
      localStorage.removeItem(PASSKEY_LOCK_STORAGE_KEY);
      return;
    }
    localStorage.setItem(PASSKEY_HINT_STORAGE_KEY, JSON.stringify(hint));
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

export async function registerPasskeyForUser(
  user: User,
  existingPasskeys: UserPasskey[]
): Promise<UserPasskey> {
  const currentPasskeys = existingPasskeys.length > 0 ? existingPasskeys : await listUserPasskeys(user.uid);
  if (currentPasskeys.length >= 1) {
    throw new Error('Only one passkey is allowed per account. Remove your existing passkey first.');
  }

  const idToken = await user.getIdToken();
  const label = suggestPasskeyLabel(typeof navigator !== 'undefined' ? navigator.userAgent : '');

  const optsRes = await fetch('/api/passkeys/register/options', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      displayName: user.displayName || user.email || 'DriveDeck Driver',
      excludeCredentialIds: currentPasskeys.map((p) => p.credentialId),
    }),
  });

  const optsData = await optsRes.json();
  if (!optsRes.ok || !optsData.options || !optsData.challengeId) {
    throw new Error(optsData.error || 'Failed to prepare passkey registration.');
  }

  const registrationResponse = await startRegistration({ optionsJSON: optsData.options });

  const verifyRes = await fetch('/api/passkeys/register/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      challengeId: optsData.challengeId,
      response: registrationResponse,
    }),
  });

  const verifyData = await verifyRes.json();
  if (!verifyRes.ok || !verifyData.ok || !verifyData.passkey) {
    throw new Error(verifyData.error || 'Passkey verification failed.');
  }

  const created: UserPasskey = {
    credentialId: verifyData.passkey.credentialId,
    uid: user.uid,
    label,
    publicKey: verifyData.passkey.publicKey,
    counter: verifyData.passkey.counter,
    deviceType: verifyData.passkey.deviceType === 'singleDevice' ? 'singleDevice' : 'multiDevice',
    backedUp: Boolean(verifyData.passkey.backedUp),
    transports: Array.isArray(verifyData.passkey.transports) ? verifyData.passkey.transports : [],
  };

  await saveUserPasskey(user.uid, created);

  savePasskeyHint({
    uid: user.uid,
    email: user.email || '',
    displayName: user.displayName || user.email?.split('@')[0] || 'Driver',
    credentialIds: [created.credentialId],
  });

  return created;
}

export async function verifyPasskeyForUser(
  user: User,
  passkeys: UserPasskey[]
): Promise<{ credentialId: string; newCounter: number; backedUp: boolean }> {
  if (passkeys.length === 0) {
    throw new Error('No passkeys registered for this account.');
  }
  const idToken = await user.getIdToken();

  const optsRes = await fetch('/api/passkeys/auth/options', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      allowCredentialIds: passkeys.map((p) => p.credentialId),
    }),
  });

  const optsData = await optsRes.json();
  if (!optsRes.ok || !optsData.options || !optsData.challengeId) {
    throw new Error(optsData.error || 'Failed to prepare passkey verification.');
  }

  const assertionResponse = await startAuthentication({ optionsJSON: optsData.options });
  const matched = passkeys.find((p) => p.credentialId === assertionResponse.id);
  if (!matched) {
    throw new Error('Selected passkey is not registered to this account.');
  }

  const verifyRes = await fetch('/api/passkeys/auth/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      challengeId: optsData.challengeId,
      response: assertionResponse,
      credential: {
        id: matched.credentialId,
        publicKey: matched.publicKey,
        counter: matched.counter,
        transports: matched.transports,
      },
    }),
  });

  const verifyData = await verifyRes.json();
  if (!verifyRes.ok || !verifyData.ok || !verifyData.authenticationInfo) {
    throw new Error(verifyData.error || 'Passkey verification failed.');
  }

  await updatePasskeyUsage(
    user.uid,
    matched.credentialId,
    verifyData.authenticationInfo.newCounter,
    Boolean(verifyData.authenticationInfo.backedUp)
  );

  return verifyData.authenticationInfo;
}
