import React, { useEffect, useState } from 'react';
import { Fingerprint, Loader2, ShieldCheck, X } from 'lucide-react';
import { useI18n } from '../i18n';

interface PasskeySetupPromptModalProps {
  open: boolean;
  onAddPasskey: () => Promise<void>;
  onDismiss: () => void;
}

export const PasskeySetupPromptModal: React.FC<PasskeySetupPromptModalProps> = ({
  open,
  onAddPasskey,
  onDismiss,
}) => {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
  }, [open]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await onAddPasskey();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('passkeyRegisterFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="passkey-setup-prompt-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-[#14171D] border border-white/[0.08] shadow-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-white/[0.07] flex items-start justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="passkey-setup-prompt-title"
                className="font-[var(--font-display)] text-lg font-bold text-[#F4F5F7]"
              >
                {t('passkeyPromptTitle')}
              </h2>
              <p className="text-xs text-[#A1A8B3] mt-1 leading-relaxed">
                {t('passkeyPromptDesc')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('closeModal')}
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#F4F5F7] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
            >
              {error}
            </div>
          )}

          <div className="rounded-xl bg-[#0B0D11] border border-white/[0.06] px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-[#A1A8B3]">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{t('passkeyPromptProvidersNote')}</span>
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onDismiss}
              className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#A1A8B3] hover:text-[#F4F5F7] transition-colors disabled:opacity-50"
            >
              {t('passkeyPromptSkip')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[44px] px-5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Fingerprint className="w-4 h-4" />
              )}
              <span>{t('passkeyPromptAdd')}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
