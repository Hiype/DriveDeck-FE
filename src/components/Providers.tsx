'use client';

import React, { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { GoogleAnalytics } from '@/src/components/GoogleAnalytics';
import { normalizeGaMeasurementId } from '@/src/lib/analytics';
import { I18nProvider } from '@/src/i18n';

const BUILD_TIME_GA_ID = normalizeGaMeasurementId(
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID
);

export function Providers({ children }: { children: React.ReactNode }) {
  const [gaMeasurementId, setGaMeasurementId] = useState<string | null>(
    BUILD_TIME_GA_ID
  );

  useEffect(() => {
    if (
      process.env.NODE_ENV === 'production' &&
      typeof window !== 'undefined' &&
      'serviceWorker' in navigator
    ) {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    if (BUILD_TIME_GA_ID) return;
    let active = true;
    fetch('/api/analytics/config', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { measurementId?: string | null } | null) => {
        if (!active || !data?.measurementId) return;
        const normalized = normalizeGaMeasurementId(data.measurementId);
        if (normalized) setGaMeasurementId(normalized);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <ErrorBoundary>{children}</ErrorBoundary>
        <GoogleAnalytics measurementId={gaMeasurementId} />
      </I18nProvider>
    </MotionConfig>
  );
}
