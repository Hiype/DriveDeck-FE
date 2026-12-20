'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Script from 'next/script';
import { BarChart3 } from 'lucide-react';
import {
  type AnalyticsConsentState,
  getStoredAnalyticsConsent,
  initGtagWithConsent,
  normalizeGaMeasurementId,
  setStoredAnalyticsConsent,
  trackPageView,
  updateGtagConsent,
} from '../lib/analytics';

interface GoogleAnalyticsProps {
  measurementId?: string | null;
}

export const ANALYTICS_CONSENT_EVENT = 'drivedeck:analytics-consent-changed';

export function dispatchAnalyticsConsentChange(next: 'granted' | 'denied'): void {
  if (typeof window === 'undefined') return;
  setStoredAnalyticsConsent(next);
  updateGtagConsent(next);
  window.dispatchEvent(new CustomEvent(ANALYTICS_CONSENT_EVENT, { detail: next }));
}

export const GoogleAnalytics: React.FC<GoogleAnalyticsProps> = ({ measurementId }) => {
  const cleanId = normalizeGaMeasurementId(measurementId);
  const [consent, setConsent] = useState<AnalyticsConsentState>('unset');
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!cleanId) return;
    const stored = getStoredAnalyticsConsent();
    setConsent(stored);
    const ok = initGtagWithConsent(cleanId, stored);
    setInitialized(ok);

    if (stored === 'granted') {
      trackPageView(window.location.pathname || '/', document.title);
    }

    const handleConsentEvent = (event: Event) => {
      const detail = (event as CustomEvent<AnalyticsConsentState>).detail;
      if (detail === 'granted' || detail === 'denied') {
        setConsent(detail);
        if (detail === 'granted') {
          trackPageView(window.location.pathname || '/', document.title);
        }
      }
    };

    window.addEventListener(ANALYTICS_CONSENT_EVENT, handleConsentEvent);
    return () => window.removeEventListener(ANALYTICS_CONSENT_EVENT, handleConsentEvent);
  }, [cleanId]);

  const handleAccept = useCallback(() => {
    dispatchAnalyticsConsentChange('granted');
  }, []);

  const handleDecline = useCallback(() => {
    dispatchAnalyticsConsentChange('denied');
  }, []);

  if (!cleanId) return null;

  return (
    <>
      {initialized && (
        <Script
          id="drivedeck-ga4-src"
          src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cleanId)}`}
          strategy="afterInteractive"
        />
      )}

      {consent === 'unset' && initialized && (
        <aside
          aria-label="Analytics preferences"
          className="fixed bottom-4 inset-x-4 sm:left-auto sm:right-5 sm:max-w-sm z-40 rounded-2xl bg-[#14171D]/95 backdrop-blur-md border border-white/[0.1] p-4 shadow-2xl shadow-black/70 mb-safe"
        >
          <div className="flex items-start gap-3">
            <BarChart3 className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-3 min-w-0">
              <p className="text-xs text-[#C7CDD8] leading-relaxed">
                Help us improve DriveDeck with privacy-friendly usage analytics. No personal details
                or private car links are shared.
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAccept}
                  className="min-h-[34px] px-3.5 rounded-lg bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs font-semibold transition-colors"
                >
                  Allow analytics
                </button>
                <button
                  type="button"
                  onClick={handleDecline}
                  className="min-h-[34px] px-3 rounded-lg bg-[#1B1F27] hover:bg-[#232833] border border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7] text-xs font-medium transition-colors"
                >
                  Decline
                </button>
              </div>
            </div>
          </div>
        </aside>
      )}
    </>
  );
};
