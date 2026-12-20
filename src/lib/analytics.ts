export type AnalyticsConsentState = 'granted' | 'denied' | 'unset';

export const ANALYTICS_CONSENT_KEY = 'drivedeck_analytics_consent';
const GA_ID_PATTERN = /^G-[A-Z0-9]{4,20}$/i;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export function isValidGaMeasurementId(value?: string | null): value is string {
  if (!value || typeof value !== 'string') return false;
  return GA_ID_PATTERN.test(value.trim());
}

export function normalizeGaMeasurementId(value?: string | null): string | null {
  if (!isValidGaMeasurementId(value)) return null;
  return value.trim().toUpperCase();
}

export function parseConsentState(raw?: string | null): AnalyticsConsentState {
  if (raw === 'granted') return 'granted';
  if (raw === 'denied') return 'denied';
  return 'unset';
}

export function getStoredAnalyticsConsent(): AnalyticsConsentState {
  if (typeof window === 'undefined') return 'unset';
  try {
    return parseConsentState(window.localStorage.getItem(ANALYTICS_CONSENT_KEY));
  } catch {
    return 'unset';
  }
}

export function setStoredAnalyticsConsent(state: 'granted' | 'denied'): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ANALYTICS_CONSENT_KEY, state);
  } catch {
    // Ignore storage quota/privacy mode failures
  }
}

function ensureGtagFunction(): ((...args: unknown[]) => void) | null {
  if (typeof window === 'undefined') return null;
  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      window.dataLayer!.push(arguments);
    };
  }
  return window.gtag;
}

export function initGtagWithConsent(
  measurementId: string,
  consent: AnalyticsConsentState
): boolean {
  const cleanId = normalizeGaMeasurementId(measurementId);
  if (!cleanId) return false;
  const gtag = ensureGtagFunction();
  if (!gtag) return false;

  const analyticsStorage = consent === 'granted' ? 'granted' : 'denied';
  gtag('consent', 'default', {
    analytics_storage: analyticsStorage,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500,
  });
  gtag('js', new Date());
  gtag('config', cleanId, {
    send_page_view: false,
    anonymize_ip: true,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  return true;
}

export function updateGtagConsent(state: 'granted' | 'denied'): void {
  const gtag = ensureGtagFunction();
  if (!gtag) return;
  gtag('consent', 'update', {
    analytics_storage: state,
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });
}

export function trackPageView(pagePath: string, pageTitle?: string): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  if (getStoredAnalyticsConsent() !== 'granted') return;

  const safePath = pagePath.startsWith('/') ? pagePath : `/${pagePath}`;
  window.gtag('event', 'page_view', {
    page_path: safePath,
    page_title: pageTitle || document.title || 'DriveDeck',
  });
}

export function trackEvent(
  eventName: string,
  params?: Record<string, string | number | boolean>
): void {
  if (typeof window === 'undefined' || typeof window.gtag !== 'function') return;
  if (getStoredAnalyticsConsent() !== 'granted') return;

  const cleanName = eventName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_').slice(0, 40);
  if (!cleanName) return;
  window.gtag('event', cleanName, params ?? {});
}
