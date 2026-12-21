import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  CheckCircle2,
  CreditCard,
  Download,
  FileText,
  Fingerprint,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Monitor,
  Moon,
  Palette,
  Plus,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import type { GroupMembership, SubscriptionSummary, UserPasskey } from '../types';
import {
  getStoredAnalyticsConsent,
  type AnalyticsConsentState,
} from '../lib/analytics';
import { dispatchAnalyticsConsentChange } from './GoogleAnalytics';
import { openPolarCustomerPortal, startPolarCheckout } from '../lib/marketApi';
import { isWebAuthnSupported } from '../lib/passkeyClient';
import { PWAInstallButton } from './PWAInstallButton';
import { useI18n } from '../i18n';
import {
  COUNTRY_OPTIONS,
  type AppPreferences,
  type ThemeMode,
} from '../lib/appPreferences';

interface ProfileViewProps {
  displayName: string;
  email: string;
  photoURL?: string | null;
  emailVerified?: boolean;
  providerIds?: string[];
  passkeys?: UserPasskey[];
  memberships: GroupMembership[];
  subscription?: SubscriptionSummary | null;
  isSiteAdmin?: boolean;
  appPreferences: AppPreferences;
  onUpdateAppPreferences: (changes: Partial<AppPreferences>) => void;
  onResetAppPreferences: () => void;
  onOpenAllCars?: () => void;
  onOpenAdmin?: () => void;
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
  subscription = null,
  isSiteAdmin = false,
  appPreferences,
  onUpdateAppPreferences,
  onResetAppPreferences,
  onOpenAllCars,
  onOpenAdmin,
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
  const [billingBusy, setBillingBusy] = useState<string | null>(null);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [securityMessage, setSecurityMessage] = useState<string | null>(null);
  const [securityError, setSecurityError] = useState<string | null>(null);
  const [analyticsConsent, setAnalyticsConsent] = useState<AnalyticsConsentState>('unset');
  const [gaConfigured, setGaConfigured] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [privacyMessage, setPrivacyMessage] = useState<string | null>(null);
  const [privacyError, setPrivacyError] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [showPreferencesResetConfirm, setShowPreferencesResetConfirm] = useState(false);
  const [preferencesResetConfirmText, setPreferencesResetConfirmText] = useState('');

  useEffect(() => {
    setAnalyticsConsent(getStoredAnalyticsConsent());
    if (process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID) {
      setGaConfigured(true);
      return;
    }
    fetch('/api/analytics/config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { measurementId?: string | null } | null) => {
        if (data?.measurementId) setGaConfigured(true);
      })
      .catch(() => undefined);
  }, []);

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

  const handleDownloadData = async () => {
    setExportingData(true);
    setPrivacyMessage(null);
    setPrivacyError(null);
    try {
      const res = await fetch('/api/account/export', { method: 'GET', cache: 'no-store' });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(data?.error || 'Could not download your data right now.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'drivedeck-my-data.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setPrivacyMessage('Your data export (drivedeck-my-data.json) has been downloaded.');
    } catch (err) {
      setPrivacyError(err instanceof Error ? err.message : 'Could not download your data right now.');
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== 'DELETE') {
      setPrivacyError('Please type DELETE to confirm permanent account deletion.');
      return;
    }
    setDeletingAccount(true);
    setPrivacyMessage(null);
    setPrivacyError(null);
    try {
      const res = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        message?: string;
        hadActiveSubscription?: boolean;
      } | null;
      if (!res.ok) {
        throw new Error(data?.error || 'Could not delete your account right now.');
      }
      if (data?.hadActiveSubscription && data.message) {
        setPrivacyMessage(data.message);
        await new Promise((resolve) => setTimeout(resolve, 2500));
      }
      await onLogout().catch(() => undefined);
      window.location.assign('/');
    } catch (err) {
      setPrivacyError(
        err instanceof Error
          ? err.message
          : 'Could not delete your account right now. Please contact kristians.murmanis.km7@gmail.com.'
      );
      setDeletingAccount(false);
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

      <section className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-5">
        <div className="flex items-start gap-3">
          <Palette className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-[#F4F5F7]">Appearance and region</h2>
            <p className="text-xs text-[#A1A8B3] mt-0.5">Customize the app for your device and country.</p>
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#A1A8B3]">Theme</p>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Theme mode">
            {([
              ['system', 'System', <Monitor key="system" className="w-4 h-4" />],
              ['light', 'Light', <Sun key="light" className="w-4 h-4" />],
              ['dark', 'Dark', <Moon key="dark" className="w-4 h-4" />],
            ] as Array<[ThemeMode, string, React.ReactNode]>).map(([mode, label, icon]) => {
              const selected = appPreferences.themeMode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateAppPreferences({ themeMode: mode })}
                  aria-pressed={selected}
                  className={`min-h-[44px] rounded-xl border flex items-center justify-center gap-2 text-sm font-medium transition-colors ${
                    selected
                      ? 'bg-amber-500/15 border-amber-400/60 text-[#F4F5F7]'
                      : 'bg-[#0B0D11] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                  }`}
                >
                  {icon}
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-[#A1A8B3]">Country / region</span>
            <select
              value={appPreferences.countryCode}
              onChange={(event) =>
                onUpdateAppPreferences({ countryCode: event.target.value as AppPreferences['countryCode'] })
              }
              className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3 text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
            >
              {COUNTRY_OPTIONS.map((country) => (
                <option key={country.code} value={country.code}>
                  {country.flag} {country.name} ({country.nativeName})
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1.5">
            <span className="block text-xs font-medium text-[#A1A8B3]">Light theme accent</span>
            <span className="flex min-h-[44px] items-center gap-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3">
              <input
                type="color"
                value={appPreferences.lightAccentHex}
                onChange={(event) => onUpdateAppPreferences({ lightAccentHex: event.target.value.toUpperCase() })}
                aria-label="Light theme accent color"
                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="text-sm font-mono text-[#F4F5F7]">{appPreferences.lightAccentHex}</span>
            </span>
          </label>
          <label className="space-y-1.5 sm:col-start-2">
            <span className="block text-xs font-medium text-[#A1A8B3]">Dark theme accent</span>
            <span className="flex min-h-[44px] items-center gap-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3">
              <input
                type="color"
                value={appPreferences.darkAccentHex}
                onChange={(event) => onUpdateAppPreferences({ darkAccentHex: event.target.value.toUpperCase() })}
                aria-label="Dark theme accent color"
                className="h-7 w-9 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span className="text-sm font-mono text-[#F4F5F7]">{appPreferences.darkAccentHex}</span>
            </span>
          </label>
        </div>
      </section>

      <section className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#F4F5F7]">Device preferences</h2>
            <p className="text-xs text-[#A1A8B3] mt-0.5">
              Reset appearance, region, language, app lock, and the saved destination. Your account and shared data stay intact.
            </p>
          </div>
          {!showPreferencesResetConfirm && (
            <button
              type="button"
              onClick={() => {
                setPreferencesResetConfirmText('');
                setShowPreferencesResetConfirm(true);
              }}
              className="min-h-[40px] px-3 rounded-xl border border-white/[0.1] bg-[#0B0D11] text-xs font-semibold text-[#F4F5F7] hover:bg-[#1B1F27] shrink-0"
            >
              Reset
            </button>
          )}
        </div>

        {showPreferencesResetConfirm && (
          <div className="rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-4 space-y-3">
            <p className="text-xs text-[#A1A8B3]">
              This only resets preferences stored on this device. Type CLEAR to confirm.
            </p>
            <input
              type="text"
              value={preferencesResetConfirmText}
              onChange={(event) => setPreferencesResetConfirmText(event.target.value)}
              placeholder="CLEAR"
              aria-label="Type CLEAR to reset device preferences"
              autoComplete="off"
              className="w-full min-h-[40px] rounded-lg bg-[#0B0D11] border border-white/[0.12] px-3 text-sm text-[#F4F5F7] placeholder:text-[#555C69] focus:outline-none focus:border-amber-400"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={preferencesResetConfirmText.trim() !== 'CLEAR'}
                onClick={() => {
                  onResetAppPreferences();
                  setShowPreferencesResetConfirm(false);
                  setPreferencesResetConfirmText('');
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 text-[#0B0D11] text-xs font-bold disabled:opacity-50"
              >
                Reset preferences
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPreferencesResetConfirm(false);
                  setPreferencesResetConfirmText('');
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0B0D11] border border-white/[0.1] text-xs font-semibold text-[#A1A8B3]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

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

          <div className="rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3.5 py-3 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#F4F5F7]">Require passkey when reopening</p>
              <p className="text-[11px] text-[#707887] mt-0.5">
                {passkeys.length > 0
                  ? 'Ask for this passkey when the app is reopened.'
                  : 'Add a passkey to enable app lock.'}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-label="Require passkey when reopening the app"
              aria-checked={appPreferences.appLockEnabled}
              disabled={passkeys.length === 0}
              onClick={() =>
                onUpdateAppPreferences({ appLockEnabled: !appPreferences.appLockEnabled })
              }
              className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                appPreferences.appLockEnabled ? 'bg-amber-500' : 'bg-[#30343C]'
              }`}
            >
              <span
                className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${
                  appPreferences.appLockEnabled ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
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

      {/* Subscription & Plan */}
      <div className="rounded-2xl bg-[#14171D] border border-sky-400/20 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <CreditCard className="w-5 h-5 text-sky-300 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-[#F4F5F7]">Plan &amp; billing</h2>
              <p className="text-xs text-[#A1A8B3] mt-0.5">
                {subscription?.paywallEnabled ? (
                  <>
                    Current plan:{' '}
                    <strong className="text-sky-200 capitalize">
                      {subscription.effectiveTier}
                    </strong>
                    {subscription.effectiveTier === 'plus'
                      ? ' (€5/month)'
                      : subscription.effectiveTier === 'ultimate'
                        ? ' (€12/month)'
                        : ' (€0/month)'}
                  </>
                ) : (
                  'All cars and full filters are currently free for everyone — no subscription needed.'
                )}
              </p>
              {subscription?.paywallEnabled &&
                subscription.cancelAtPeriodEnd &&
                subscription.currentPeriodEnd && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    Cancels on {new Date(subscription.currentPeriodEnd).toLocaleDateString()}
                  </p>
                )}
            </div>
          </div>

          {onOpenAllCars && (
            <button
              type="button"
              onClick={onOpenAllCars}
              className="text-xs font-medium text-sky-300 hover:text-sky-200 inline-flex items-center gap-1 shrink-0"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>All cars</span>
            </button>
          )}
        </div>

        {billingError && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200">
            {billingError}
          </div>
        )}

        {subscription?.paywallEnabled && (
        <div className="flex flex-wrap gap-2">
          {(subscription?.effectiveTier ?? 'free') === 'free' && (
            <>
              <button
                type="button"
                disabled={billingBusy !== null}
                onClick={async () => {
                  setBillingError(null);
                  setBillingBusy('plus');
                  try {
                    await startPolarCheckout('plus');
                  } catch (err) {
                    setBillingError(err instanceof Error ? err.message : 'Checkout unavailable.');
                  } finally {
                    setBillingBusy(null);
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#07131D] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {billingBusy === 'plus' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Get Plus · €5/mo</span>
              </button>
              <button
                type="button"
                disabled={billingBusy !== null}
                onClick={async () => {
                  setBillingError(null);
                  setBillingBusy('ultimate');
                  try {
                    await startPolarCheckout('ultimate');
                  } catch (err) {
                    setBillingError(err instanceof Error ? err.message : 'Checkout unavailable.');
                  } finally {
                    setBillingBusy(null);
                  }
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0D11] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {billingBusy === 'ultimate' ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>Get Ultimate · €12/mo</span>
              </button>
            </>
          )}

          {subscription?.effectiveTier === 'plus' && (
            <button
              type="button"
              disabled={billingBusy !== null}
              onClick={async () => {
                setBillingError(null);
                setBillingBusy('ultimate');
                try {
                  await startPolarCheckout('ultimate');
                } catch (err) {
                  setBillingError(err instanceof Error ? err.message : 'Checkout unavailable.');
                } finally {
                  setBillingBusy(null);
                }
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0D11] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Upgrade to Ultimate · €12/mo</span>
            </button>
          )}

          {subscription?.hasActivePortal && (
            <button
              type="button"
              disabled={billingBusy !== null}
              onClick={async () => {
                setBillingError(null);
                setBillingBusy('portal');
                try {
                  await openPolarCustomerPortal();
                } catch (err) {
                  setBillingError(err instanceof Error ? err.message : 'Portal unavailable.');
                } finally {
                  setBillingBusy(null);
                }
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.1] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {billingBusy === 'portal' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Manage subscription</span>
            </button>
          )}
        </div>
        )}
      </div>

      {isSiteAdmin && onOpenAdmin && (
        <button
          type="button"
          onClick={onOpenAdmin}
          className="w-full min-h-[46px] rounded-2xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-amber-300 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
        >
          <Shield className="w-4 h-4" />
          <span>Open Admin Panel</span>
        </button>
      )}

      {gaConfigured && (
        <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <BarChart3 className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[#F4F5F7]">Usage analytics</h2>
              <p className="text-xs text-[#A1A8B3] mt-0.5">
                {analyticsConsent === 'granted'
                  ? 'Enabled — anonymous feature usage helps improve DriveDeck.'
                  : 'Disabled — no analytics events are sent from this browser.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = analyticsConsent === 'granted' ? 'denied' : 'granted';
              dispatchAnalyticsConsentChange(next);
              setAnalyticsConsent(next);
            }}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
              analyticsConsent === 'granted'
                ? 'bg-[#0B0D11] border border-white/[0.1] text-[#F4F5F7] hover:bg-[#1B1F27]'
                : 'bg-[#F4F5F7] text-[#0B0D11] hover:bg-white'
            }`}
          >
            {analyticsConsent === 'granted' ? 'Disable' : 'Enable'}
          </button>
        </div>
      )}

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

      {/* Privacy, GDPR Data Controls & Legal */}
      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <FileText className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-[#F4F5F7]">Privacy, data &amp; legal</h2>
              <p className="text-xs text-[#A1A8B3] mt-0.5">
                Download a copy of your personal data, review legal terms, or permanently delete your account.
              </p>
            </div>
          </div>
          <Link
            href="/legal"
            className="text-xs font-medium text-sky-300 hover:text-sky-200 underline underline-offset-4 shrink-0"
          >
            Legal &amp; Privacy
          </Link>
        </div>

        {privacyMessage && (
          <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{privacyMessage}</span>
          </div>
        )}

        {privacyError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200"
          >
            {privacyError}
          </div>
        )}

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={exportingData}
            onClick={() => void handleDownloadData()}
            className="min-h-[38px] px-3.5 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.1] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {exportingData ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5 text-sky-300" />
            )}
            <span>Download my data (JSON)</span>
          </button>

          {!showDeleteConfirm && (
            <button
              type="button"
              onClick={() => {
                setPrivacyError(null);
                setPrivacyMessage(null);
                setDeleteConfirmText('');
                setShowDeleteConfirm(true);
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-white/[0.04] hover:bg-rose-950/60 border border-white/[0.08] hover:border-rose-500/30 text-xs font-semibold text-rose-300 inline-flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete my account</span>
            </button>
          )}
        </div>

        {showDeleteConfirm && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-4 space-y-3">
            <p className="text-xs text-rose-100 leading-relaxed">
              This permanently erases your account, group memberships, votes, and saved searches.
              If you have an active Plus or Ultimate plan, please cancel it via{' '}
              <strong className="text-white">Manage subscription</strong> first so future billing
              stops.
            </p>
            <div className="space-y-1.5">
              <label
                htmlFor="delete-account-confirm"
                className="block text-[11px] font-medium text-rose-200"
              >
                Type <span className="font-mono font-bold text-white">DELETE</span> to confirm
              </label>
              <input
                id="delete-account-confirm"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                autoComplete="off"
                className="w-full min-h-[40px] rounded-lg bg-[#0B0D11] border border-white/[0.12] px-3 text-sm text-[#F4F5F7] placeholder:text-[#555C69] focus:outline-none focus:border-rose-400"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={deletingAccount || deleteConfirmText.trim() !== 'DELETE'}
                onClick={() => void handleDeleteAccount()}
                className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                {deletingAccount ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Permanently delete</span>
              </button>
              <button
                type="button"
                disabled={deletingAccount}
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setDeleteConfirmText('');
                  setPrivacyError(null);
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.1] text-xs font-semibold text-[#A1A8B3] hover:text-[#F4F5F7] transition-colors"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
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
