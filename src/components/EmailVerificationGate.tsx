import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, LogOut, MailCheck, RefreshCw, Send } from 'lucide-react';
import { BrandMark } from './BrandMark';
import { LanguageSwitcher } from './LanguageSwitcher';
import { useI18n } from '../i18n';

interface EmailVerificationGateProps {
  email: string;
  onResendEmail: () => Promise<void>;
  onCheckVerified: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
}

export const EmailVerificationGate: React.FC<EmailVerificationGateProps> = ({
  email,
  onResendEmail,
  onCheckVerified,
  onSignOut,
}) => {
  const { t } = useI18n();
  const [sending, setSending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [cooldownSec, setCooldownSec] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSec((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSec]);

  useEffect(() => {
    const checkOnReturn = () => {
      if (document.visibilityState === 'visible') {
        onCheckVerified().catch(() => {});
      }
    };
    window.addEventListener('focus', checkOnReturn);
    document.addEventListener('visibilitychange', checkOnReturn);
    return () => {
      window.removeEventListener('focus', checkOnReturn);
      document.removeEventListener('visibilitychange', checkOnReturn);
    };
  }, [onCheckVerified]);

  const handleResend = async () => {
    setSending(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await onResendEmail();
      setCooldownSec(60);
      setStatusMessage(t('verificationEmailSent', { email }));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('errAuthGeneric'));
    } finally {
      setSending(false);
    }
  };

  const handleCheck = async () => {
    setChecking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const verified = await onCheckVerified();
      if (!verified) {
        setErrorMessage(t('emailNotVerifiedYet'));
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : t('errAuthGeneric'));
    } finally {
      setChecking(false);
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
        <div className="w-full max-w-md rounded-3xl bg-[#14171D] border border-white/[0.08] p-6 sm:p-7 space-y-6 shadow-2xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mx-auto">
            <MailCheck className="w-7 h-7" />
          </div>

          <div className="text-center space-y-2">
            <h1 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
              {t('verifyEmailTitle')}
            </h1>
            <p className="text-sm text-[#A1A8B3] leading-relaxed">
              {t('verifyEmailDesc', { email })}
            </p>
          </div>

          {statusMessage && (
            <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/30 px-3.5 py-2.5 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              disabled={checking}
              onClick={handleCheck}
              className="w-full min-h-[48px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {checking ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>{t('iveVerifiedContinue')}</span>
            </button>

            <button
              type="button"
              disabled={sending || cooldownSec > 0}
              onClick={handleResend}
              className="w-full min-h-[46px] rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-amber-400" />}
              <span>
                {cooldownSec > 0
                  ? t('resendCooldown', { seconds: cooldownSec })
                  : t('resendVerificationBtn')}
              </span>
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
