import React from 'react';
import { BrandMark } from './BrandMark';
import { useI18n } from '../i18n';

export const AboutView: React.FC = () => {
  const { t } = useI18n();
  const pillars = [
    { num: '01', title: t('aboutP1Title'), text: t('aboutP1Desc') },
    { num: '02', title: t('aboutP2Title'), text: t('aboutP2Desc') },
    { num: '03', title: t('aboutP3Title'), text: t('aboutP3Desc') },
    { num: '04', title: t('aboutP4Title'), text: t('aboutP4Desc') },
  ];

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
    </div>
  );
};
