import React, { useState } from 'react';
import { Fingerprint, Loader2, LogOut } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useI18n } from '../i18n';

interface PasskeyLockScreenProps {
  displayName: string;
  email: string;
  onUnlockWithPasskey: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

export const PasskeyLockScreen: React.FC<PasskeyLockScreenProps> = ({
  displayName,
  email,
  onUnlockWithPasskey,
  onSignOut,
}) => {
  const { t } = useI18n();
  const [unlocking, setUnlocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnlock = async () => {
    setUnlocking(true);
    setError(null);
    try {
      await onUnlockWithPasskey();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('passkeyVerifyFailed'));
    } finally {
      setUnlocking(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col pt-safe pb-safe">
      <header className="border-b border-white/[0.07] bg-[#0B0D11]/90">
        <div className="max-w-4xl mx-auto h-16 px-5 flex items-center justify-between gap-4">
          <BrandMark />
          <LanguageSwitcher variant="compact" align="right" />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-3xl bg-[#14171D] border border-white/[0.08] p-6 sm:p-7 space-y-6 shadow-2xl text-center">
          <div className="w-16 h-16 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <Fingerprint className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
              {t('passkeyLockedTitle')}
            </h1>
            <p className="text-sm text-[#A1A8B3]">
              {displayName || email}
            </p>
            <p className="text-xs text-[#707887]">{t('passkeyLockedDesc')}</p>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 text-left"
            >
              {error}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={unlocking}
              onClick={handleUnlock}
              className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {unlocking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Fingerprint className="w-4 h-4" />
              )}
              <span>{t('unlockWithPasskeyBtn')}</span>
            </button>

            <button
              type="button"
              onClick={onSignOut}
              className="w-full min-h-[42px] rounded-xl bg-transparent hover:bg-white/[0.04] text-xs font-medium text-[#A1A8B3] hover:text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t('useDifferentAccount')}</span>
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
