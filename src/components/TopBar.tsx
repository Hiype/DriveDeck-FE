import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronDown,
  Globe,
  Pencil,
  Plus,
  QrCode,
  Shield,
  Users,
} from 'lucide-react';
import type { AppView, GroupMembership, PlanTier } from '../types';
import { useI18n } from '../i18n';
import { COUNTRY_OPTIONS, type CountryCode } from '../lib/appPreferences';
import { LanguageSwitcher } from './LanguageSwitcher';

interface TopBarProps {
  memberships: GroupMembership[];
  activeGroupId: string | null;
  activeView: AppView;
  listingsCount: number;
  hasActiveGroup: boolean;
  isGroupAdmin: boolean;
  isSiteAdmin?: boolean;
  subscriptionTier?: PlanTier;
  paywallEnabled?: boolean;
  countryCode?: CountryCode;
  onNavigate: (view: AppView) => void;
  onSelectGroup: (groupId: string) => void;
  onSelectAllCars: () => void;
  onEditGroup: (groupId: string) => void;
  onOpenCreateGroup: () => void;
  onOpenJoinGroup: () => void;
  onOpenAddListing: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  memberships,
  activeGroupId,
  activeView,
  listingsCount,
  hasActiveGroup,
  isGroupAdmin,
  isSiteAdmin = false,
  subscriptionTier = 'free',
  paywallEnabled = false,
  countryCode = 'LV',
  onNavigate,
  onSelectGroup,
  onSelectAllCars,
  onEditGroup,
  onOpenCreateGroup,
  onOpenJoinGroup,
  onOpenAddListing,
}) => {
  const { t } = useI18n();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const activeGroup =
    memberships.find((m) => m.groupId === activeGroupId) || memberships[0] || null;

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    if (dropdownOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [dropdownOpen]);

  const navLinks: Array<{ id: AppView; label: string }> = [
    ...(hasActiveGroup ? [{ id: 'swipe' as const, label: t('navSwipeDeck') }] : []),
    { id: 'all-cars', label: 'All cars' },
    ...(hasActiveGroup && isGroupAdmin
      ? [
          {
            id: 'listings' as const,
            label:
              listingsCount > 0
                ? t('navListingsCount', { count: listingsCount })
                : t('navListings'),
          },
        ]
      : []),
    { id: 'profile', label: t('navProfile') },
    { id: 'about', label: t('navAbout') },
    ...(isSiteAdmin ? [{ id: 'admin' as const, label: 'Admin' }] : []),
  ];

  const isInAllCars = activeView === 'all-cars';
  const activeCountry = COUNTRY_OPTIONS.find((country) => country.code === countryCode);
  const tierInlineLabel = !paywallEnabled
    ? `${activeCountry?.name ?? 'Latvia'} · Free`
    : subscriptionTier === 'ultimate'
      ? `${activeCountry?.name ?? 'Latvia'} · Ultimate`
      : subscriptionTier === 'plus'
        ? `${activeCountry?.name ?? 'Latvia'} · Plus`
        : `${activeCountry?.name ?? 'Latvia'} · €5/mo`;

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0B0D11]/92 backdrop-blur-md pt-safe-header px-safe">
      <div className="max-w-7xl mx-auto h-14 px-3 sm:px-6 flex items-center justify-between gap-2 md:gap-4 lg:gap-6">
        {/* Left: Group Selector Dropdown */}
        <div className="relative min-w-0 flex-1" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((v) => !v)}
            className="min-h-[44px] flex items-center gap-1.5 px-2 sm:px-2.5 -ml-2 sm:-ml-2.5 rounded-xl text-left hover:bg-white/[0.05] transition-colors max-w-full overflow-hidden"
            aria-expanded={dropdownOpen}
            aria-label={t('selectGroup')}
          >
            <span className="font-[var(--font-display)] text-base sm:text-lg font-semibold text-[#F4F5F7] truncate inline-flex items-center gap-2">
              {isInAllCars ? (
                <>
                  <Globe className="w-4 h-4 text-sky-300 shrink-0" />
                  <span className="text-sky-200">All cars</span>
                </>
              ) : activeGroup ? (
                activeGroup.groupName
              ) : (
                'DriveDeck'
              )}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#A1A8B3] shrink-0 transition-transform duration-200 ${
                dropdownOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          <AnimatePresence>
            {dropdownOpen && (
              <motion.div
                initial={{ opacity: 0, y: -6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="absolute left-0 mt-1.5 w-72 sm:w-80 rounded-2xl bg-[#14171D] border border-white/[0.1] shadow-2xl shadow-black/80 overflow-hidden z-40"
              >
                {/* Distinct Market Feed Section */}
                <div className="px-4 py-2 border-b border-white/[0.06] text-[11px] font-medium uppercase tracking-wider text-sky-300/80">
                  Market Feed
                </div>
                <div className="px-2 py-2 border-b border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectAllCars();
                      setDropdownOpen(false);
                    }}
                    className={`w-full min-h-[48px] px-2.5 rounded-xl flex items-center gap-2.5 text-left transition-colors ${
                      isInAllCars
                        ? 'bg-sky-500/15 border border-sky-400/30'
                        : 'hover:bg-sky-500/[0.08] border border-transparent'
                    }`}
                  >
                    <Globe className="w-4 h-4 text-sky-300 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#F4F5F7] truncate">All cars</p>
                      <p className="text-[11px] text-sky-300/90 truncate">{tierInlineLabel}</p>
                    </div>
                    {isInAllCars && <Check className="w-4 h-4 text-sky-300 shrink-0" />}
                  </button>
                </div>

                <div className="px-4 py-2.5 border-b border-white/[0.06] text-xs font-medium text-[#A1A8B3]">
                  {t('yourGroups')}
                </div>

                <div className="max-h-60 overflow-y-auto px-2 py-2 space-y-1">
                  {memberships.length === 0 ? (
                    <div className="px-3 py-5 text-sm text-[#A1A8B3] text-center">
                      {t('noGroupsJoined')}
                    </div>
                  ) : (
                    memberships.map((group) => {
                      const isActive = !isInAllCars && group.groupId === activeGroup?.groupId;
                      const isAdmin = group.role === 'admin';
                      return (
                        <div
                          key={group.groupId}
                          className={`flex items-center justify-between px-2 py-1 rounded-xl transition-colors ${
                            isActive ? 'bg-[#1B1F27] border border-white/[0.08]' : 'hover:bg-white/[0.04]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              onSelectGroup(group.groupId);
                              setDropdownOpen(false);
                            }}
                            className="flex-1 min-h-[44px] flex items-center gap-2.5 text-left min-w-0 pr-2"
                          >
                            <Users className="w-4 h-4 text-amber-400 shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium text-[#F4F5F7] truncate">
                                {group.groupName}
                              </p>
                              {isAdmin && (
                                <p className="text-[11px] text-amber-400/90 flex items-center gap-1">
                                  <Shield className="w-3 h-3" />
                                  <span>{t('roleAdmin')}</span>
                                </p>
                              )}
                            </div>
                            {isActive && <Check className="w-4 h-4 text-amber-400 shrink-0" />}
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDropdownOpen(false);
                                onEditGroup(group.groupId);
                              }}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.06] transition-colors shrink-0"
                              aria-label={`${t('manageGroup')}: ${group.groupName}`}
                              title={t('manageGroup')}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="p-2.5 bg-[#0B0D11] border-t border-white/[0.06] grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenCreateGroup();
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('newGroup')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      onOpenJoinGroup();
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-[#F4F5F7] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <QrCode className="w-3.5 h-3.5 text-amber-400" />
                    <span>{t('joinScan')}</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Center: Desktop Primary Navigation Links */}
        <nav
          className="hidden md:flex items-center gap-3.5 lg:gap-6 text-sm font-medium shrink-0"
          aria-label="Workspace navigation"
        >
          {navLinks.map((item) => {
            const isActive = activeView === item.id;
            const isMarket = item.id === 'all-cars';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`min-h-[40px] px-1 relative flex items-center transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? isMarket
                      ? 'text-sky-200'
                      : 'text-[#F4F5F7]'
                    : isMarket
                      ? 'text-sky-300/85 hover:text-sky-200'
                      : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
                }`}
              >
                <span>{item.label}</span>
                {isActive && (
                  <span
                    className={`absolute inset-x-0 -bottom-[9px] h-[2px] rounded-full ${
                      isMarket ? 'bg-sky-400' : 'bg-amber-400'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Right: Language Switcher + Primary Add Car CTA */}
        <div className="flex items-center justify-end gap-2 shrink-0 lg:flex-1">
          <LanguageSwitcher variant="compact" align="right" />
          {activeGroup && !isInAllCars && (
            <button
              type="button"
              onClick={onOpenAddListing}
              className="min-h-[40px] px-3 sm:px-3.5 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs sm:text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{t('addCar')}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
