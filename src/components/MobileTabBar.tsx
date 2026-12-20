import React from 'react';
import { Info, Layers, ListFilter, User } from 'lucide-react';
import type { AppView } from '../types';
import { useI18n } from '../i18n';

interface MobileTabBarProps {
  activeView: AppView;
  listingsCount: number;
  isGroupAdmin: boolean;
  onNavigate: (view: AppView) => void;
}

export const MobileTabBar: React.FC<MobileTabBarProps> = ({
  activeView,
  listingsCount,
  isGroupAdmin,
  onNavigate,
}) => {
  const { t } = useI18n();
  const items: Array<{ id: AppView; label: string; icon: React.ReactNode }> = [
    { id: 'swipe', label: t('navSwipeShort'), icon: <Layers className="w-5 h-5" /> },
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
      <div className={`grid ${items.length === 4 ? 'grid-cols-4' : 'grid-cols-3'} h-14 items-center`}>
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
