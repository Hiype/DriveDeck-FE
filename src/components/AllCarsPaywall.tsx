'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Check, Globe, Heart, Loader2, SlidersHorizontal, Sparkles, Star } from 'lucide-react';
import type { MarketSummaryStats, SubscriptionSummary } from '../types';
import { startPolarCheckout } from '../lib/marketApi';

interface AllCarsPaywallProps {
  summary: MarketSummaryStats | null;
  subscription: SubscriptionSummary | null;
  loadingSummary: boolean;
}

/**
 * Free-tier paywall for the "All cars" market feed.
 * Uses strictly plain, consumer-friendly wording with zero technical jargon.
 */
export const AllCarsPaywall: React.FC<AllCarsPaywallProps> = ({
  summary,
  subscription,
  loadingSummary,
}) => {
  const [busyPlan, setBusyPlan] = useState<'plus' | 'ultimate' | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  const availableCars = summary?.availableCars ?? 0;
  const newLast24h = summary?.newLast24h ?? 0;
  const sourcesCount = summary?.sourcesCount ?? 8;
  const plusPrice = summary?.plusPriceEur ?? subscription?.plusPriceEur ?? 5;
  const ultimatePrice = summary?.ultimatePriceEur ?? subscription?.ultimatePriceEur ?? 12;
  const polarConfigured = Boolean(summary?.polarConfigured ?? subscription?.polarConfigured);

  const formattedCount = availableCars.toLocaleString('en-US');

  const handleSubscribe = async (plan: 'plus' | 'ultimate') => {
    setCheckoutError(null);
    if (!polarConfigured) {
      setCheckoutError(
        'Subscriptions are being finalized and will be ready to activate shortly.'
      );
      return;
    }
    setBusyPlan(plan);
    try {
      await startPolarCheckout(plan);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Could not open checkout right now.'
      );
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      {/* Subtle cool-cyan hero banner */}
      <section className="relative overflow-hidden rounded-3xl border border-sky-400/20 bg-gradient-to-b from-sky-500/[0.08] via-[#12161D] to-[#0E1117] px-6 py-10 sm:px-10 sm:py-14 text-center">
        {/* Decorative blurred card preview silhouette (no real car data leaked) */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-x-0 -bottom-14 mx-auto w-[280px] sm:w-[360px] h-36 rounded-t-3xl border border-white/[0.08] bg-gradient-to-t from-sky-400/15 to-white/[0.04] blur-xl opacity-60"
        />

        <div className="relative z-10 max-w-2xl mx-auto space-y-5">
          <div className="inline-flex items-center gap-2 text-xs font-medium tracking-wide uppercase text-sky-300">
            <Globe className="w-4 h-4" />
            <span>Latvia Market Feed · All cars</span>
          </div>

          <div className="space-y-2">
            {loadingSummary ? (
              <div className="h-14 sm:h-16 flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-sky-300 animate-spin" />
              </div>
            ) : (
              <h1 className="font-[var(--font-display)] text-4xl sm:text-6xl font-bold tracking-tight text-[#F4F5F7] tabular-nums">
                {availableCars > 0 ? formattedCount : 'Live'}
              </h1>
            )}
            <p className="text-lg sm:text-xl font-semibold text-sky-200">
              {availableCars > 0
                ? 'cars available to swipe right now'
                : 'cars across Latvia ready to swipe'}
            </p>
          </div>

          <p className="text-sm sm:text-base text-[#A1A8B3] leading-relaxed max-w-xl mx-auto">
            Browse cars from across Latvia in one clean swipe deck — refreshed every 12 hours from{' '}
            {sourcesCount} major car sites and dealers. Save your favorites, keep top picks at the
            top, and send winners straight to your shared group.
          </p>

          {newLast24h > 0 && (
            <p className="text-xs font-mono tabular-nums text-sky-300/90">
              +{newLast24h.toLocaleString('en-US')} added in the last 24 hours
            </p>
          )}
        </div>
      </section>

      {checkoutError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200 text-center"
        >
          {checkoutError}
        </div>
      )}

      {/* Two plan cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
        {/* Plus Plan — €5/month */}
        <article className="flex flex-col rounded-2xl border border-sky-400/25 bg-[#12161E] p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.07]">
            <div>
              <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
                Plus
              </h2>
              <p className="text-sm text-[#A1A8B3] mt-1">
                Swipe every car available across Latvia
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="font-[var(--font-display)] text-3xl font-bold text-[#F4F5F7] tabular-nums">
                €{plusPrice}
              </div>
              <div className="text-xs text-[#A1A8B3]">per month</div>
            </div>
          </div>

          <ul className="py-6 space-y-3.5 text-sm text-[#D6DAE2] flex-1">
            <li className="flex items-start gap-3">
              <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>
                Unlock the <strong className="text-[#F4F5F7]">All cars</strong> swipe deck across{' '}
                {sourcesCount} Latvian car sites and dealers
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>Fresh cars added automatically every 12 hours</span>
            </li>
            <li className="flex items-start gap-3">
              <Heart className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>
                Dedicated <strong className="text-[#F4F5F7]">Liked</strong> section for every car
                you save
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Star className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Your <strong className="text-[#F4F5F7]">Want</strong> picks stay pinned right at
                the top
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-4 h-4 text-sky-300 shrink-0 mt-0.5" />
              <span>One-tap send any car into your personal shared group</span>
            </li>
          </ul>

          <button
            type="button"
            disabled={busyPlan !== null}
            onClick={() => void handleSubscribe('plus')}
            className="min-h-[48px] w-full rounded-xl bg-sky-400 hover:bg-sky-300 text-[#07131D] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {busyPlan === 'plus' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span>Subscribe to Plus — €{plusPrice}/mo</span>
            )}
          </button>
        </article>

        {/* Ultimate Plan — €12/month */}
        <article className="flex flex-col rounded-2xl border border-amber-400/35 bg-gradient-to-b from-amber-500/[0.06] to-[#12161E] p-6 sm:p-7">
          <div className="flex items-start justify-between gap-4 pb-5 border-b border-white/[0.07]">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
                  Ultimate
                </h2>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  Full control
                </span>
              </div>
              <p className="text-sm text-[#A1A8B3] mt-1">
                Everything in Plus, plus filter by every detail
              </p>
            </div>
            <div className="text-right shrink-0">
              <div className="font-[var(--font-display)] text-3xl font-bold text-[#F4F5F7] tabular-nums">
                €{ultimatePrice}
              </div>
              <div className="text-xs text-[#A1A8B3]">per month</div>
            </div>
          </div>

          <ul className="py-6 space-y-3.5 text-sm text-[#D6DAE2] flex-1">
            <li className="flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Everything included in <strong className="text-[#F4F5F7]">Plus</strong>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <SlidersHorizontal className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                Filter <strong className="text-[#F4F5F7]">All cars</strong> by make, model, price,
                year, mileage, fuel type, gearbox, power, engine size, body style, drivetrain,
                color, city, seller type, and more
              </span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>Filter for valid inspection, price drops, and specific equipment keywords</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>Save your favorite searches and see live matching counts as you adjust</span>
            </li>
            <li className="flex items-start gap-3">
              <Check className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>Sort by newest, lowest price, lowest mileage, newest year, or highest power</span>
            </li>
          </ul>

          <button
            type="button"
            disabled={busyPlan !== null}
            onClick={() => void handleSubscribe('ultimate')}
            className="min-h-[48px] w-full rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {busyPlan === 'ultimate' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span>Subscribe to Ultimate — €{ultimatePrice}/mo</span>
            )}
          </button>
        </article>
      </div>

      {/* Reassurance & EU consumer rights footnote */}
      <div className="text-center text-xs text-[#7F8796] space-y-1.5">
        <p>
          Your private shared groups remain free forever. Prices include applicable VAT and renew
          monthly — cancel or change your plan anytime from your Profile page.
        </p>
        <p className="space-x-3">
          <Link href="/legal#terms" className="text-[#A1A8B3] hover:text-[#F4F5F7] underline underline-offset-4">
            Terms &amp; 14-day withdrawal
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/legal#privacy" className="text-[#A1A8B3] hover:text-[#F4F5F7] underline underline-offset-4">
            Privacy Policy
          </Link>
          <span aria-hidden="true">·</span>
          <Link href="/legal#notice" className="text-[#A1A8B3] hover:text-[#F4F5F7] underline underline-offset-4">
            Legal Notice
          </Link>
        </p>
      </div>
    </div>
  );
};
