import React, { useEffect, useState } from 'react';
import { BookOpen, Download, Laptop, Monitor, Smartphone, Tablet, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useI18n } from '../i18n';
import type { InstallPlatform } from '../lib/pwaUtils';

export const PWAInstallButton: React.FC<{
  fullWidth?: boolean;
  variant?: 'default' | 'subtle';
}> = ({ fullWidth = false, variant = 'default' }) => {
  const { t } = useI18n();
  const { isInstallable, isInstalled, platform, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [selectedPlatform, setSelectedPlatform] = useState<InstallPlatform>(platform);

  const openGuide = () => {
    setSelectedPlatform(platform);
    setShowGuide(true);
  };

  useEffect(() => {
    if (!showGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowGuide(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showGuide]);

  const platforms: Array<{
    id: InstallPlatform;
    label: string;
    icon: React.ReactNode;
    steps: [string, string, string];
  }> = [
    {
      id: 'android',
      label: t('platformAndroid'),
      icon: <Smartphone className="w-4 h-4 shrink-0" />,
      steps: [
        t('installAndroidStep1'),
        t('installAndroidStep2'),
        t('installAndroidStep3'),
      ],
    },
    {
      id: 'ios',
      label: t('platformIos'),
      icon: <Tablet className="w-4 h-4 shrink-0" />,
      steps: [t('installIosStep1'), t('installIosStep2'), t('installIosStep3')],
    },
    {
      id: 'windows',
      label: t('platformWindows'),
      icon: <Monitor className="w-4 h-4 shrink-0" />,
      steps: [t('installWinStep1'), t('installWinStep2'), t('installWinStep3')],
    },
    {
      id: 'mac',
      label: t('platformMac'),
      icon: <Laptop className="w-4 h-4 shrink-0" />,
      steps: [t('installMacStep1'), t('installMacStep2'), t('installMacStep3')],
    },
  ];

  const activePlatform =
    platforms.find((item) => item.id === selectedPlatform) ?? platforms[0];

  return (
    <>
      {isInstalled ? (
        <div className="flex items-center justify-between gap-2 rounded-xl bg-[#14171D] border border-white/[0.08] px-3.5 py-2">
          <div className="flex items-center gap-2 text-xs text-emerald-400 font-medium">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>{t('installedAsApp')}</span>
          </div>
          <button
            type="button"
            onClick={openGuide}
            className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.06] transition-colors flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{t('installGuideBtn')}</span>
          </button>
        </div>
      ) : isInstallable ? (
        <div
          className={`flex flex-wrap sm:flex-nowrap items-center gap-2 ${
            fullWidth ? 'w-full' : ''
          }`}
        >
          <button
            type="button"
            onClick={install}
            className={`${
              fullWidth ? 'flex-1' : ''
            } min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.1] text-[#F4F5F7] px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap`}
          >
            <Download className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{t('installAppBtn')}</span>
          </button>
          <button
            type="button"
            onClick={openGuide}
            className="min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.1] text-[#A1A8B3] hover:text-[#F4F5F7] px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap"
          >
            <BookOpen className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{t('installGuideBtn')}</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={openGuide}
          className={`${
            fullWidth ? 'w-full' : ''
          } min-h-[44px] flex items-center justify-center gap-2 rounded-xl ${
            variant === 'subtle'
              ? 'bg-transparent hover:bg-white/[0.05] text-[#A1A8B3] hover:text-[#F4F5F7] border border-white/[0.1]'
              : 'bg-[#14171D] hover:bg-[#1B1F27] text-[#F4F5F7] border border-white/[0.1]'
          } px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0`}
        >
          <Smartphone className="w-4 h-4 shrink-0 text-amber-400" />
          <span>{t('installAppShort')}</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setShowGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label={t('installPwaTitle')}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-[#14171D] border border-white/[0.1] p-5 sm:p-6 space-y-4 shadow-2xl my-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-lg font-semibold text-[#F4F5F7]">
                  {t('installPwaTitle')}
                </h3>
                <p className="text-xs text-[#A1A8B3] leading-relaxed">
                  {t('installPwaSubtitle')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.06] shrink-0"
                aria-label={t('closeModal')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#A1A8B3] uppercase tracking-wider">
                {t('selectPlatform')}
              </p>
              <div
                role="tablist"
                aria-label={t('selectPlatform')}
                className="grid grid-cols-2 gap-2"
              >
                {platforms.map((item) => {
                  const isActive = item.id === activePlatform.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setSelectedPlatform(item.id)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors text-left ${
                        isActive
                          ? 'bg-amber-500/15 border-amber-500/60 text-amber-200'
                          : 'bg-[#0B0D11] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.04]'
                      }`}
                    >
                      <span className={isActive ? 'text-amber-400' : 'text-[#707887]'}>
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              role="tabpanel"
              aria-label={activePlatform.label}
              className="rounded-xl bg-[#0B0D11] border border-white/[0.08] p-4"
            >
              <ol className="space-y-3">
                {activePlatform.steps.map((step, index) => (
                  <li key={`${activePlatform.id}-${index}`} className="flex items-start gap-3">
                    <span className="w-6 h-6 rounded-lg bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
                      {index + 1}
                    </span>
                    <span className="text-sm text-[#D1D5DB] leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="space-y-2 pt-1">
              {isInstallable && activePlatform.id !== 'ios' && (
                <button
                  type="button"
                  onClick={async () => {
                    const accepted = await install();
                    if (accepted) setShowGuide(false);
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>{t('installAppBtn')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="w-full min-h-[44px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold transition-colors"
              >
                {t('gotIt')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const { t } = useI18n();
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-[#1B1F27] border border-amber-500/30 px-3.5 py-2 text-xs font-medium text-amber-200 shadow-lg">
      <span>{t('offlineIndicator')}</span>
    </div>
  );
};
