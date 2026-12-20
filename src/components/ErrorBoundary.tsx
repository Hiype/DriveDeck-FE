'use client';

import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';
import { getStandaloneTranslations } from '../i18n';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || getStandaloneTranslations().unexpectedError,
    };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('DriveDeck ErrorBoundary caught error:', error, info);
  }

  override render() {
    if (this.state.hasError) {
      const tr = getStandaloneTranslations();
      let friendly = this.state.message;
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; operationType?: string };
        if (parsed.error) {
          friendly = parsed.error.includes('Quota exceeded')
            ? tr.quotaReached
            : parsed.error;
        }
      } catch {
        // Keep raw message
      }

      return (
        <div className="min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl bg-[#14171D] border border-white/[0.08] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3 text-amber-400">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h2 className="text-lg font-semibold text-[#F4F5F7]">{tr.somethingPaused}</h2>
            </div>
            <p className="text-sm text-[#A1A8B3] leading-relaxed break-words">{friendly}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              {tr.reloadApp}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
