import React from 'react';
import { Globe, Info, Layers, ListFilter, User } from 'lucide-react';
import type { AppView } from '../types';
import { useI18n } from '../i18n';

interface MobileTabBarProps {
  activeView: AppView;
  listingsCount: number;
  hasActiveGroup: boolean;
  isGroupAdmin: boolean;
  onNavigate: (view: AppView) => void;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  activeView,
  listingsCount,
  hasActiveGroup,
  isGroupAdmin,
  onNavigate,
}) => {
  const { t } = useI18n();
  const items: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'all-cars', label: 'All cars', icon: <Globe className="w-5 h-5" /> },
    ...(hasActiveGroup
      ? [{ id: 'swipe' as const, label: t('navSwipeShort'), icon: <Layers className="w-5 h-5" /> }]
      : []),
    ...(isGroupAdmin
      ? [
          {
            id: 'listings' as const,
            label:
              listingsCount > 0 ? t('navListingsCount', { count: listingsCount }) : t('navListings'),
            icon: <ListFilter className="w-5 h-5" />,
          },
        ]
      : []),
    { id: 'profile', label: t('navProfile'), icon: <User className="w-5 h-5" /> },
    { id: 'about', label: t('navAbout'), icon: <Info className="w-5 h-5" /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-[#0B0D11]/95 backdrop-blur-md border-t border-white/[0.08] pb-safe px-safe"
    >
      <div
        className="grid h-14 items-center"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                isActive ? 'text-amber-400' : 'text-[#707887] hover:text-[#F4F5F7]'
              }`}
            >
              {item.icon}
              <span className="text-[11px] font-medium tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
