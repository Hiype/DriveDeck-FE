import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Search } from 'lucide-react';
import { useI18n } from '../i18n';
import { CountryFlag } from './CountryFlag';

interface LanguageSwitcherProps {
  variant?: 'compact' | 'panel';
  align?: 'left' | 'right';
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  variant = 'compact',
  align = 'right',
  className = '',
}) => {
  const { lang, setLang, currentLanguage, languages, t } = useI18n();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return languages;
    return languages.filter(
      (item) =>
        item.nativeName.toLowerCase().includes(q) ||
        item.englishName.toLowerCase().includes(q) ||
        item.shortCode.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q)
    );
  }, [languages, query]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => searchInputRef.current?.focus(), 30);
      return () => window.clearTimeout(id);
    } else {
      setQuery('');
    }
  }, [open]);

  if (variant === 'panel') {
    return (
      <section className={`bg-[#14171D] border border-white/[0.08] rounded-2xl p-5 sm:p-6 space-y-4 ${className}`}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#F4F5F7] flex items-center gap-2">
              <Globe className="w-4 h-4 text-amber-400" />
              {t('languageTitle')}
            </h2>
            <p className="text-sm text-[#A1A8B3] mt-0.5">{t('languageDesc')}</p>
          </div>
          <span className="text-xs font-mono text-[#707887] whitespace-nowrap">
            {t('languagesCount', { count: languages.length })}
          </span>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[#707887] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('searchLanguages')}
            aria-label={t('searchLanguages')}
            className="w-full h-10 pl-9 pr-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
          />
        </div>

        {filtered.length === 0 ? (
          <p className="text-sm text-[#707887] py-4 text-center">{t('noLanguagesFound')}</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-72 overflow-y-auto pr-1">
            {filtered.map((item) => {
              const active = item.code === lang;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  aria-pressed={active}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors flex items-center justify-between gap-2 ${
                    active
                      ? 'bg-amber-500/15 border-amber-500/60 text-[#F4F5F7]'
                      : 'bg-[#1B1F27] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7] hover:border-white/[0.16]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <CountryFlag code={item.code} className="w-5 h-3.5 rounded-[2px] shrink-0" />
                      <span className="text-xs font-medium truncate text-[#F4F5F7]">
                        {item.nativeName}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#707887] truncate">{item.englishName}</p>
                  </div>
                  {active && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className={`relative ${className}`} ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`${t('languageLabel')}: ${currentLanguage.nativeName}`}
        className="min-h-[40px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#14171D] border border-white/[0.08] hover:border-white/[0.18] text-xs font-medium text-[#D1D5DB] hover:text-[#F4F5F7] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
      >
        <CountryFlag
          code={currentLanguage.code}
          className="w-5 h-3.5 rounded-[3px] shrink-0"
        />
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#707887] transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          aria-label={t('languageTitle')}
          className={`fixed inset-x-3 top-[60px] sm:inset-x-auto sm:absolute sm:top-full sm:mt-2 sm:w-72 max-w-[calc(100vw-1.5rem)] max-h-[calc(100dvh-4.75rem)] flex flex-col rounded-2xl bg-[#14171D] border border-white/[0.1] shadow-2xl shadow-black/80 overflow-hidden z-50 ${
            align === 'left' ? 'sm:left-0' : 'sm:right-0'
          }`}
        >
          <div className="p-2.5 border-b border-white/[0.06] shrink-0">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#707887] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('searchLanguages')}
                aria-label={t('searchLanguages')}
                className="w-full h-9 pl-8 pr-2.5 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-xs text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
              />
            </div>
          </div>

          <div className="max-h-[min(18rem,calc(100dvh-9rem))] overflow-y-auto p-1.5 space-y-0.5">
            {filtered.length === 0 ? (
              <p className="text-xs text-[#707887] py-4 text-center">{t('noLanguagesFound')}</p>
            ) : (
              filtered.map((item) => {
                const active = item.code === lang;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      setLang(item.code);
                      setOpen(false);
                    }}
                    className={`w-full min-h-[40px] px-2.5 py-2 rounded-xl text-left transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-amber-500/15 text-[#F4F5F7]'
                        : 'text-[#A1A8B3] hover:bg-[#1B1F27] hover:text-[#F4F5F7]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CountryFlag
                        code={item.code}
                        className="w-6 h-4 rounded-[3px] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#F4F5F7] truncate">
                          {item.nativeName}
                        </p>
                        <p className="text-[11px] text-[#707887] truncate">
                          {item.englishName}
                        </p>
                      </div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
