import React, { useEffect, useState } from 'react';
import {
  applyActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, MailCheck, X } from 'lucide-react';
import { auth } from '../lib/firebase';
import type { ParsedAuthAction } from '../lib/authUtils';
import { mapFirebaseAuthErrorKey, validatePassword } from '../lib/authUtils';
import { useI18n } from '../i18n';

interface EmailActionModalProps {
  action: ParsedAuthAction | null;
  onClose: () => void;
  onVerifiedRefresh: () => Promise<void>;
  onResetComplete: () => void;
}

export const EmailActionModal: React.FC<EmailActionModalProps> = ({
  action,
  onClose,
  onVerifiedRefresh,
  onResetComplete,
}) => {
  const { t } = useI18n();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [targetEmail, setTargetEmail] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!action) return;
    let active = true;
    setLoading(true);
    setError(null);
    setDone(false);
    setTargetEmail(null);

    const run = async () => {
      try {
        if (action.mode === 'verifyEmail' || action.mode === 'recoverEmail') {
          await applyActionCode(auth, action.oobCode);
          await onVerifiedRefresh();
          if (active) setDone(true);
        } else if (action.mode === 'resetPassword') {
          const email = await verifyPasswordResetCode(auth, action.oobCode);
          if (active) setTargetEmail(email);
        }
      } catch (err) {
        if (active) {
          setError(t(mapFirebaseAuthErrorKey(err)));
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    run();
    return () => {
      active = false;
    };
  }, [action, onVerifiedRefresh, t]);

  if (!action) return null;

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (validatePassword(newPassword) !== 'ok') {
      setError(t('errAuthWeakPassword'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t('errAuthPasswordMismatch'));
      return;
    }

    setSubmitting(true);
    try {
      await confirmPasswordReset(auth, action.oobCode, newPassword);
      setDone(true);
    } catch (err) {
      setError(t(mapFirebaseAuthErrorKey(err)));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="email-action-title"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#14171D] border border-white/[0.08] p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              {action.mode === 'resetPassword' ? (
                <KeyRound className="w-5 h-5" />
              ) : (
                <MailCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 id="email-action-title" className="font-[var(--font-display)] text-lg font-bold text-[#F4F5F7]">
                {action.mode === 'resetPassword' ? t('chooseNewPasswordTitle') : t('emailVerificationActionTitle')}
              </h2>
              {targetEmail && <p className="text-xs text-[#A1A8B3]">{targetEmail}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeModal')}
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#F4F5F7]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {loading ? (
          <div className="py-10 flex flex-col items-center gap-3">
            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
            <p className="text-xs text-[#A1A8B3]">{t('processingEmailLink')}</p>
          </div>
        ) : error ? (
          <div className="space-y-4">
            <div role="alert" className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-xl bg-[#1B1F27] hover:bg-[#222732] text-sm font-semibold text-[#F4F5F7]"
            >
              {t('gotIt')}
            </button>
          </div>
        ) : done ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-950/50 border border-emerald-500/30 p-4 flex items-start gap-2.5 text-xs text-emerald-200">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {action.mode === 'resetPassword'
                  ? t('passwordUpdatedSuccess')
                  : t('emailVerifiedSuccess')}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                if (action.mode === 'resetPassword') onResetComplete();
              }}
              className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold"
            >
              {action.mode === 'resetPassword' ? t('signIn') : t('gotIt')}
            </button>
          </div>
        ) : (
          <form onSubmit={handleConfirmReset} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="action-new-password" className="text-xs font-medium text-[#A1A8B3]">
                {t('newPasswordLabel')}
              </label>
              <div className="relative">
                <input
                  id="action-new-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] pl-3.5 pr-10 text-sm text-[#F4F5F7]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#707887]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="action-confirm-password" className="text-xs font-medium text-[#A1A8B3]">
                {t('confirmPasswordLabel')}
              </label>
              <input
                id="action-confirm-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3.5 text-sm text-[#F4F5F7]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{t('saveNewPasswordBtn')}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
