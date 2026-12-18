import React, { useState } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Plus,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  Users,
} from 'lucide-react';
import type { GroupMembership, UserPasskey } from '../types';
import { isWebAuthnSupported } from '../lib/passkeyClient';
import { PWAInstallButton } from './PWAInstallButton';
import { useI18n } from '../i18n';

interface ProfileViewProps {
  displayName: string;
  email: string;
  photoURL?: string | null;
  emailVerified?: boolean;
  providerIds?: string[];
  passkeys?: UserPasskey[];
  memberships: GroupMembership[];
  onSendPasswordReset?: () => Promise<void>;
  onSendVerificationEmail?: () => Promise<void>;
  onRegisterPasskey?: () => Promise<void>;
  onVerifyPasskey?: () => Promise<void>;
  onDeletePasskey?: (credentialId: string) => Promise<void>;
  onLockWithPasskey?: () => void;
  onLogout: () => Promise<void>;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  displayName,
  email,
  photoURL,
  emailVerified = true,
  providerIds = [],
  passkeys = [],
  memberships,
  onSendPasswordReset,
  onSendVerificationEmail,
  onRegisterPasskey,
  onVerifyPasskey,
  onDeletePasskey,
  onLockWithPasskey,
  onLogout,
}) => {
  const { t } = useI18n();
  const [registeringPasskey, setRegisteringPasskey] = useState(false);
  const [verifyingPasskey, setVerifyingPasskey] = useState(false);
  const [removingPasskeyId, setRemovingPasskeyId] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);
  const [sendingVerify, setSendingVerify] = useState(false);
  const [securityMessage, setSecurityMessage] = useState<string | null>(null);
  const [securityError, setSecurityError] = useState<string | null>(null);

  const webAuthnSupported = isWebAuthnSupported();

  const formatProviderName = (providerId: string): string => {
    switch (providerId) {
      case 'google.com':
        return 'Google';
      case 'facebook.com':
        return 'Facebook';
      case 'password':
        return t('emailPasswordMethod');
      default:
        return providerId;
    }
  };

  const activePasskey = passkeys[0];

  const handleAddPasskey = async () => {
    if (!onRegisterPasskey || passkeys.length >= 1) return;
    setRegisteringPasskey(true);
    setSecurityMessage(null);
    setSecurityError(null);
    try {
      await onRegisterPasskey();
      setSecurityMessage(t('passkeyAddedSuccess'));
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : t('passkeyRegisterFailed'));
    } finally {
      setRegisteringPasskey(false);
    }
  };

  const handleVerifyPasskey = async () => {
    if (!onVerifyPasskey) return;
    setVerifyingPasskey(true);
    setSecurityMessage(null);
    setSecurityError(null);
    try {
      await onVerifyPasskey();
      setSecurityMessage(t('passkeyVerifiedSuccess'));
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : t('passkeyVerifyFailed'));
    } finally {
      setVerifyingPasskey(false);
    }
  };

  const handleRemovePasskey = async (credentialId: string) => {
    if (!onDeletePasskey) return;
    setRemovingPasskeyId(credentialId);
    setSecurityMessage(null);
    setSecurityError(null);
    try {
      await onDeletePasskey(credentialId);
      setSecurityMessage(t('passkeyRemovedSuccess'));
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : t('errAuthGeneric'));
    } finally {
      setRemovingPasskeyId(null);
    }
  };

  const handleSendReset = async () => {
    if (!onSendPasswordReset) return;
    setSendingReset(true);
    setSecurityMessage(null);
    setSecurityError(null);
    try {
      await onSendPasswordReset();
      setSecurityMessage(t('resetEmailSentDesc', { email }));
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : t('errAuthGeneric'));
    } finally {
      setSendingReset(false);
    }
  };

  const handleSendVerify = async () => {
    if (!onSendVerificationEmail) return;
    setSendingVerify(true);
    setSecurityMessage(null);
    setSecurityError(null);
    try {
      await onSendVerificationEmail();
      setSecurityMessage(t('verificationEmailSent', { email }));
    } catch (err) {
      setSecurityError(err instanceof Error ? err.message : t('errAuthGeneric'));
    } finally {
      setSendingVerify(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-6 flex flex-col sm:flex-row items-center gap-5">
        {photoURL ? (
          <img
            src={photoURL}
            alt={displayName || t('navProfile')}
            referrerPolicy="no-referrer"
            className="w-20 h-20 rounded-full object-cover shrink-0 border border-white/[0.1]"
          />
        ) : (
          <div className="w-20 h-20 rounded-full bg-[#1B1F27] border border-white/[0.1] flex items-center justify-center text-2xl font-bold text-[#F4F5F7] shrink-0">
            {(displayName || email || 'D')[0]?.toUpperCase()}
          </div>
        )}

        <div className="text-center sm:text-left min-w-0 flex-1 space-y-1.5">
          <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7] truncate">
            {displayName || 'DriveDeck'}
          </h1>
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <p className="text-sm text-[#A1A8B3] truncate">{email}</p>
            {emailVerified ? (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="w-3 h-3" />
                <span>{t('emailVerifiedBadge')}</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                <Mail className="w-3 h-3" />
                <span>{t('emailUnverifiedBadge')}</span>
              </span>
            )}
          </div>
          <p className="text-xs text-amber-400 pt-0.5 inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            <span>
              {memberships.length === 1
                ? t('profileMemberCountOne', { count: memberships.length })
                : t('profileMemberCountMany', { count: memberships.length })}
            </span>
          </p>
        </div>
      </div>

      {/* Security, Sign-In Methods & Passkeys */}
      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-[#F4F5F7]">{t('accountSecurityTitle')}</h2>
              <p className="text-xs text-[#A1A8B3] mt-0.5">{t('accountSecurityDesc')}</p>
            </div>
          </div>
        </div>

        {providerIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#707887]">{t('connectedMethodsLabel')}:</span>
            {providerIds.map((pid) => (
              <span
                key={pid}
                className="rounded-lg bg-[#0B0D11] border border-white/[0.08] px-2.5 py-1 font-medium text-[#F4F5F7]"
              >
                {formatProviderName(pid)}
              </span>
            ))}
          </div>
        )}

        {securityMessage && (
          <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{securityMessage}</span>
          </div>
        )}

        {securityError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {securityError}
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          {!emailVerified && onSendVerificationEmail && (
            <button
              type="button"
              disabled={sendingVerify}
              onClick={handleSendVerify}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {sendingVerify ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
              <span>{t('resendVerificationBtn')}</span>
            </button>
          )}

          {onSendPasswordReset && (
            <button
              type="button"
              disabled={sendingReset}
              onClick={handleSendReset}
              className="min-h-[40px] px-3.5 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
            >
              {sendingReset ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <KeyRound className="w-3.5 h-3.5 text-amber-400" />}
              <span>{t('sendResetEmailBtn')}</span>
            </button>
          )}
        </div>

        {/* Passkeys Section */}
        <div className="pt-4 border-t border-white/[0.07] space-y-3.5">
          <div className="flex items-start gap-2.5">
            <Fingerprint className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <h3 className="text-xs font-semibold text-[#F4F5F7] uppercase tracking-wider">
                {t('passkeysTitle')}
              </h3>
              <p className="text-xs text-[#A1A8B3] leading-relaxed">{t('passkeysDesc')}</p>
            </div>
          </div>

          {activePasskey ? (
            <div className="rounded-xl bg-[#0B0D11] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#F4F5F7] truncate">{t('passkeyShort')}</p>
                <p className="text-[11px] text-[#707887]">
                  {activePasskey.backedUp ? t('passkeySyncedLabel') : t('passkeyDeviceBoundLabel')}
                </p>
              </div>
              {onDeletePasskey && (
                <button
                  type="button"
                  disabled={removingPasskeyId === activePasskey.credentialId}
                  onClick={() => handleRemovePasskey(activePasskey.credentialId)}
                  aria-label={t('removePasskeyBtn')}
                  className="min-h-[34px] px-2.5 rounded-lg bg-white/[0.04] hover:bg-rose-950/60 border border-white/[0.08] hover:border-rose-500/30 text-rose-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0 disabled:opacity-50"
                >
                  {removingPasskeyId === activePasskey.credentialId ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{t('removePasskeyBtn')}</span>
                </button>
              )}
            </div>
          ) : (
            onRegisterPasskey && (
              <div>
                <button
                  type="button"
                  onClick={handleAddPasskey}
                  disabled={registeringPasskey || !webAuthnSupported}
                  className="min-h-[42px] px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
                >
                  {registeringPasskey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5" />
                  )}
                  <span>{t('addPasskeyBtn')}</span>
                </button>
              </div>
            )
          )}

          {!webAuthnSupported && (
            <p className="text-[11px] text-amber-300/90">{t('passkeyNotSupported')}</p>
          )}

          {passkeys.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {onVerifyPasskey && (
                <button
                  type="button"
                  disabled={verifyingPasskey}
                  onClick={handleVerifyPasskey}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  {verifyingPasskey ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Fingerprint className="w-3.5 h-3.5 text-amber-400" />
                  )}
                  <span>{t('verifyPasskeyBtn')}</span>
                </button>
              )}

              {onLockWithPasskey && (
                <button
                  type="button"
                  onClick={onLockWithPasskey}
                  className="min-h-[38px] px-3.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5 transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>{t('lockWithPasskeyBtn')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-3">
        <h2 className="text-sm font-semibold text-[#F4F5F7]">{t('yourGroupRoles')}</h2>
        {memberships.length === 0 ? (
          <p className="text-sm text-[#A1A8B3]">{t('noGroupsJoined')}</p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {memberships.map((m) => (
              <div key={m.groupId} className="py-2.5 flex items-center justify-between text-sm">
                <span className="text-[#F4F5F7] font-medium truncate pr-4">{m.groupName}</span>
                <span className="text-xs text-amber-400 flex items-center gap-1 shrink-0">
                  {m.role === 'admin' && <Shield className="w-3.5 h-3.5" />}
                  <span>{m.role === 'admin' ? t('roleAdmin') : t('roleMember')}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-start gap-3">
          <Smartphone className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="text-sm font-semibold text-[#F4F5F7]">{t('appInstallTitle')}</h2>
            <p className="text-xs text-[#A1A8B3] leading-relaxed">{t('appInstallDesc')}</p>
          </div>
        </div>
        <PWAInstallButton fullWidth />
      </div>

      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[48px] rounded-2xl bg-[#14171D] border border-white/[0.08] hover:bg-rose-950/50 hover:border-rose-500/30 text-rose-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
      >
        <LogOut className="w-4 h-4" />
        <span>{t('logOut')}</span>
      </button>
    </div>
  );
};
