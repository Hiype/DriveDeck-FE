import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Pencil,
  UserPlus,
  X,
} from 'lucide-react';
import { isValidEmail, validateSignUpFields } from '../lib/authUtils';
import { checkEmailHasPasskey } from '../lib/apiClient';
import { startConditionalPasskeyAutofill } from '../lib/passkeyClient';
import { useI18n } from '../i18n';

export type AuthModalMode = 'signin' | 'signup' | 'forgot';

interface AuthModalProps {
  open: boolean;
  initialMode?: AuthModalMode;
  signingIn: boolean;
  authError: string | null;
  googleEnabled?: boolean;
  facebookEnabled?: boolean;
  onClose: () => void;
  onClearError: () => void;
  onGoogleLogin: () => Promise<void>;
  onFacebookLogin: () => Promise<void>;
  onPasskeySignIn: () => Promise<boolean>;
  onPasskeyAutofillSuccess: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (username: string, email: string, password: string) => Promise<void>;
  onSendPasswordReset: (email: string) => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'signin',
  signingIn,
  authError,
  googleEnabled = false,
  facebookEnabled = false,
  onClose,
  onClearError,
  onGoogleLogin,
  onFacebookLogin,
  onPasskeySignIn,
  onPasskeyAutofillSuccess,
  onEmailSignIn,
  onEmailSignUp,
  onSendPasswordReset,
}) => {
  const { t } = useI18n();
  const [mode, setMode] = useState<AuthModalMode>(initialMode);
  const [signInStep, setSignInStep] = useState<'email' | 'password'>('email');
  const [checkingPasskey, setCheckingPasskey] = useState(false);
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [resetSentTo, setResetSentTo] = useState<string | null>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setSignInStep('email');
    setCheckingPasskey(false);
    setLocalError(null);
    setInfoNotice(null);
    setResetSentTo(null);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || mode !== 'signin' || signInStep !== 'email') return;
    return startConditionalPasskeyAutofill(() => {
      void onPasskeyAutofillSuccess();
    });
  }, [open, mode, signInStep, onPasskeyAutofillSuccess]);

  useEffect(() => {
    if (open && mode === 'signin' && signInStep === 'password') {
      const timer = window.setTimeout(() => passwordInputRef.current?.focus(), 40);
      return () => window.clearTimeout(timer);
    }
  }, [open, mode, signInStep]);

  if (!open) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    if (nextMode === 'signin') {
      setSignInStep('email');
    }
    setLocalError(null);
    setInfoNotice(null);
    setResetSentTo(null);
    onClearError();
  };

  const handleSignInEmailStep = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setInfoNotice(null);
    onClearError();
    if (!isValidEmail(email)) {
      setLocalError(t('errAuthInvalidEmail'));
      return;
    }

    setCheckingPasskey(true);
    try {
      const { hasPasskey } = await checkEmailHasPasskey(email.trim());
      if (hasPasskey) {
        const signedIn = await onPasskeySignIn();
        if (signedIn) return;
        setInfoNotice(t('completeSignInWithPassword'));
      }
    } catch {
      // Fallback cleanly to password input if lookup fails
    } finally {
      setCheckingPasskey(false);
    }

    setSignInStep('password');
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    if (!isValidEmail(email)) {
      setLocalError(t('errAuthInvalidEmail'));
      setSignInStep('email');
      return;
    }
    if (!password) {
      setLocalError(t('errAuthWeakPassword'));
      return;
    }
    await onEmailSignIn(email.trim(), password);
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    const errKey = validateSignUpFields({ username, email, password, confirmPassword });
    if (errKey) {
      setLocalError(t(errKey));
      return;
    }
    await onEmailSignUp(username.trim(), email.trim(), password);
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    onClearError();
    if (!isValidEmail(email)) {
      setLocalError(t('errAuthInvalidEmail'));
      return;
    }
    try {
      await onSendPasswordReset(email.trim());
      setResetSentTo(email.trim());
    } catch {
      // Error surfaced via authError
    }
  };

  const displayedError = localError || authError;

  const modalTitle =
    mode === 'signup'
      ? t('createAccountTitle')
      : mode === 'forgot'
      ? t('forgotPasswordTitle')
      : t('signInAccountTitle');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto"
    >
      <div className="relative w-full max-w-md rounded-3xl bg-[#14171D] border border-white/[0.08] shadow-2xl overflow-hidden my-auto">
        <div className="p-5 sm:p-6 border-b border-white/[0.07] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="auth-modal-title"
              className="font-[var(--font-display)] text-xl font-bold text-[#F4F5F7]"
            >
              {modalTitle}
            </h2>
            <p className="text-xs text-[#A1A8B3] mt-1">
              {mode === 'signup'
                ? t('createAccountSubtitle')
                : mode === 'forgot'
                ? t('forgotPasswordSubtitle')
                : t('signInAccountSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeModal')}
            className="w-9 h-9 rounded-full bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-[#F4F5F7] shrink-0 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5 max-h-[82dvh] overflow-y-auto overscroll-contain">
          {(mode === 'signin' || mode === 'signup') && (
            <div className="grid grid-cols-2 rounded-xl bg-[#0B0D11] p-1 border border-white/[0.06]">
              <button
                type="button"
                onClick={() => switchMode('signin')}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signin'
                    ? 'bg-[#1B1F27] text-[#F4F5F7]'
                    : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
                }`}
              >
                {t('signIn')}
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'signup'
                    ? 'bg-[#1B1F27] text-[#F4F5F7]'
                    : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
                }`}
              >
                {t('createAccountTab')}
              </button>
            </div>
          )}

          {displayedError && (
            <div
              role="alert"
              className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
            >
              {displayedError}
            </div>
          )}

          {infoNotice && !displayedError && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-3.5 py-2.5 text-xs text-amber-200 leading-relaxed">
              {infoNotice}
            </div>
          )}

          {mode === 'signin' && signInStep === 'email' && (
            <form onSubmit={handleSignInEmailStep} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="auth-signin-email" className="text-xs font-medium text-[#A1A8B3]">
                  {t('emailLabel')}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#707887] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-signin-email"
                    name="username"
                    type="email"
                    autoComplete="username webauthn"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="driver@example.com"
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] pl-10 pr-3.5 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={signingIn || checkingPasskey}
                className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {(signingIn || checkingPasskey) && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t('continueBtn')}</span>
              </button>
            </form>
          )}

          {mode === 'signin' && signInStep === 'password' && (
            <form onSubmit={handleSignInSubmit} className="space-y-3.5">
              <input
                type="email"
                name="username"
                autoComplete="username"
                value={email}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />

              <div className="rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="w-4 h-4 text-[#707887] shrink-0" />
                  <span className="text-xs font-medium text-[#F4F5F7] truncate">{email.trim()}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPassword('');
                    setLocalError(null);
                    setInfoNotice(null);
                    onClearError();
                    setSignInStep('email');
                  }}
                  aria-label={t('changeEmailBtn')}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 inline-flex items-center gap-1 shrink-0 transition-colors"
                >
                  <Pencil className="w-3 h-3" />
                  <span>{t('changeEmailBtn')}</span>
                </button>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="auth-signin-password" className="text-xs font-medium text-[#A1A8B3]">
                    {t('passwordLabel')}
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('forgot')}
                    className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors"
                  >
                    {t('forgotPasswordLink')}
                  </button>
                </div>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#707887] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={passwordInputRef}
                    id="auth-signin-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password webauthn"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] pl-10 pr-10 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#707887] hover:text-[#F4F5F7]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{t('signInWithEmailBtn')}</span>
              </button>
            </form>
          )}

          {mode === 'signup' && (
            <form onSubmit={handleSignUpSubmit} className="space-y-3.5">
              <div className="space-y-1.5">
                <label htmlFor="auth-signup-username" className="text-xs font-medium text-[#A1A8B3]">
                  {t('usernameLabel')}
                </label>
                <input
                  id="auth-signup-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  maxLength={120}
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder={t('usernamePlaceholder')}
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3.5 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="auth-signup-email" className="text-xs font-medium text-[#A1A8B3]">
                  {t('emailLabel')}
                </label>
                <input
                  id="auth-signup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver@example.com"
                  className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3.5 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="auth-signup-password" className="text-xs font-medium text-[#A1A8B3]">
                    {t('passwordLabel')}
                  </label>
                  <div className="relative">
                    <input
                      id="auth-signup-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] pl-3.5 pr-9 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? t('hidePassword') : t('showPassword')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#707887] hover:text-[#F4F5F7]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="auth-signup-confirm" className="text-xs font-medium text-[#A1A8B3]">
                    {t('confirmPasswordLabel')}
                  </label>
                  <input
                    id="auth-signup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••"
                    className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] px-3.5 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                  />
                </div>
              </div>

              <p className="text-[11px] text-[#707887]">{t('signupVerificationNote')}</p>

              <button
                type="submit"
                disabled={signingIn}
                className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {signingIn ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>{t('createAccountBtn')}</span>
              </button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              {resetSentTo ? (
                <div className="rounded-2xl bg-emerald-950/40 border border-emerald-500/30 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-300 text-sm font-semibold">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{t('resetEmailSentTitle')}</span>
                  </div>
                  <p className="text-xs text-emerald-200/80 leading-relaxed">
                    {t('resetEmailSentDesc', { email: resetSentTo })}
                  </p>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <label htmlFor="auth-reset-email" className="text-xs font-medium text-[#A1A8B3]">
                    {t('emailLabel')}
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-[#707887] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-reset-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="driver@example.com"
                      className="w-full min-h-[44px] rounded-xl bg-[#0B0D11] border border-white/[0.08] pl-10 pr-3.5 text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                    />
                  </div>
                </div>
              )}

              {!resetSentTo && (
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                >
                  {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{t('sendResetEmailBtn')}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => switchMode('signin')}
                className="w-full min-h-[42px] rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{t('backToSignIn')}</span>
              </button>
            </form>
          )}

          {(mode === 'signin' || mode === 'signup') && (googleEnabled || facebookEnabled) && (
            <>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[11px] uppercase tracking-wider text-[#707887] font-medium">
                  {t('orContinueWith')}
                </span>
                <div className="h-px flex-1 bg-white/[0.08]" />
              </div>

              <div
                className={`grid grid-cols-1 ${
                  googleEnabled && facebookEnabled ? 'sm:grid-cols-2' : ''
                } gap-2.5`}
              >
                {googleEnabled && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => {
                      setLocalError(null);
                      onClearError();
                      onGoogleLogin();
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.3 0 6.08-1.09 8.11-2.96l-3.88-3.05c-1.1.74-2.51 1.18-4.23 1.18-3.26 0-6.02-2.2-7-5.17H1.01v3.14C3.05 21.2 7.21 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5 14c-.25-.74-.39-1.53-.39-2.34s.14-1.6.39-2.34V6.18H1.01C.37 7.46 0 8.9 0 10.42v2.48c0 1.52.37 2.96 1.01 4.24L5 14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.8 0 3.41.62 4.68 1.84l3.51-3.51C18.07 1.19 15.3 0 12 0 7.21 0 3.05 2.8 1.01 6.86L5 10c.98-2.97 3.74-5.25 7-5.25Z"
                      />
                    </svg>
                    <span className="truncate">{t('googleBtn')}</span>
                  </button>
                )}

                {facebookEnabled && (
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => {
                      setLocalError(null);
                      onClearError();
                      onFacebookLogin();
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[#1877F2] hover:bg-[#166FE5] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <svg className="w-4 h-4 shrink-0 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M24 12.073C24 5.405 18.627 0 12 0S0 5.405 0 12.073C0 18.1 4.388 23.094 10.125 24v-8.437H7.078v-3.49h3.047V9.41c0-3.025 1.792-4.697 4.533-4.697 1.312 0 2.686.235 2.686.235v2.97h-1.513c-1.491 0-1.956.93-1.956 1.886v2.269h3.328l-.532 3.49h-2.796V24C19.612 23.094 24 18.1 24 12.073z" />
                    </svg>
                    <span className="truncate">{t('facebookBtn')}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
