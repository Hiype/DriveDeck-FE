'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BrandMark } from './BrandMark';
import { useI18n } from '../i18n';
import { fetchMarketOptions } from '../lib/marketApi';
import type { MarketFilterOptions } from '../types';

export const AboutView: React.FC = () => {
  const { t } = useI18n();
  const [marketSources, setMarketSources] = useState<MarketFilterOptions['sources']>([]);
  const pillars = [
    { num: '01', title: t('aboutP1Title'), text: t('aboutP1Desc') },
    { num: '02', title: t('aboutP2Title'), text: t('aboutP2Desc') },
    { num: '03', title: t('aboutP3Title'), text: t('aboutP3Desc') },
    { num: '04', title: t('aboutP4Title'), text: t('aboutP4Desc') },
  ];

  useEffect(() => {
    let active = true;
    fetchMarketOptions()
      .then((options) => {
        if (active) setMarketSources(options.sources);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-8">
      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-6 sm:p-8 space-y-4">
        <BrandMark />
        <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#F4F5F7] pt-2">
          {t('aboutHeroTitle')}
        </h1>
        <p className="text-sm sm:text-base text-[#A1A8B3] leading-relaxed">
          {t('aboutHeroDesc')}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
        {pillars.map((item) => (
          <div key={item.num} className="border-t border-white/[0.08] pt-4 space-y-2">
            <span className="font-mono text-xs font-semibold text-amber-400">{item.num}</span>
            <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
              {item.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A8B3] leading-relaxed">{item.text}</p>
          </div>
        ))}
      </div>

      {marketSources.length > 0 && (
        <section className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-3">
          <div>
            <h2 className="font-[var(--font-display)] text-sm font-semibold text-[#F4F5F7]">
              Market sources ({marketSources.length})
            </h2>
            <p className="text-xs text-[#A1A8B3] mt-0.5">
              Current sources and active listing counts from the market service.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {marketSources.map((source) => (
              <span
                key={source.slug}
                className="rounded-lg bg-[#0B0D11] border border-white/[0.08] px-2.5 py-1.5 text-xs text-[#A1A8B3]"
              >
                {source.displayName}
                <span className="ml-1.5 font-mono text-[#707887]">{source.count}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h2 className="font-[var(--font-display)] text-sm font-semibold text-[#F4F5F7]">
            Legal, Privacy &amp; Terms
          </h2>
          <p className="text-xs text-[#A1A8B3]">
            Operated by Kristiāns Mūrmanis · Dižozolu iela 9, Rīga, Latvija
          </p>
        </div>
        <Link
          href="/legal"
          className="min-h-[38px] px-4 rounded-xl bg-[#0B0D11] hover:bg-[#1B1F27] border border-white/[0.1] text-xs font-semibold text-[#F4F5F7] inline-flex items-center justify-center transition-colors shrink-0"
        >
          Read legal notice
        </Link>
      </div>
    </div>
  );
};
