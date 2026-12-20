'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  detectInitialLanguage,
  interpolate,
  LANGUAGE_OPTIONS,
  LANGUAGE_STORAGE_KEY,
  type LanguageCode,
  type LanguageOption,
} from './types';
import { en, type TranslationKey, type Translations } from './locales/en';
import { lv, lt, et } from './locales/baltic';
import { sv, da, fi, nb } from './locales/nordic';
import { de, nl, fr, es } from './locales/deNlFrEs';
import { it, pt, ga, mt } from './locales/itPtGaMt';
import { pl, cs, sk, sl } from './locales/plCsSkSl';
import { hu, hr, ro, bg } from './locales/huHrRoBg';
import { el, ru, uk, kk } from './locales/elRuUkKk';

export type { LanguageCode, LanguageOption, TranslationKey, Translations };
export {
  detectInitialLanguage,
  interpolate,
  LANGUAGE_OPTIONS,
  LANGUAGE_STORAGE_KEY,
  normalizeLanguageCode,
} from './types';

export const TRANSLATIONS: Record<LanguageCode, Translations> = {
  en,
  lv,
  lt,
  et,
  ru,
  uk,
  kk,
  pl,
  cs,
  sk,
  sl,
  de,
  nl,
  fr,
  es,
  it,
  pt,
  sv,
  da,
  fi,
  nb,
  hu,
  ro,
  bg,
  hr,
  el,
  ga,
  mt,
};

export function getStoredOrBrowserLanguage(): LanguageCode {
  if (typeof window === 'undefined') return 'en';
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const locales =
    typeof navigator !== 'undefined'
      ? navigator.languages && navigator.languages.length > 0
        ? navigator.languages
        : navigator.language
          ? [navigator.language]
          : []
      : [];
  return detectInitialLanguage(stored, locales);
}

export function getStandaloneTranslations(): Translations {
  return TRANSLATIONS[getStoredOrBrowserLanguage()] || en;
}

export type TranslateFn = (
  key: TranslationKey,
  params?: Record<string, string | number>
) => string;

interface I18nContextValue {
  lang: LanguageCode;
  setLang: (code: LanguageCode) => void;
  currentLanguage: LanguageOption;
  languages: LanguageOption[];
  t: TranslateFn;
  tEngine: (engine?: string | null) => string;
  tTransmission: (transmission?: string | null) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<LanguageCode>('en');

  useEffect(() => {
    const detected = getStoredOrBrowserLanguage();
    if (detected !== 'en') {
      setLangState(detected);
    }
  }, []);

  const setLang = useCallback((code: LanguageCode) => {
    setLangState(code);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const dict = TRANSLATIONS[lang] || en;

  const t = useCallback<TranslateFn>(
    (key, params) => {
      const template = dict[key] ?? en[key] ?? key;
      return interpolate(template, params);
    },
    [dict]
  );

  const tEngine = useCallback(
    (engine?: string | null): string => {
      switch (engine) {
        case 'Petrol':
          return t('enginePetrol');
        case 'Diesel':
          return t('engineDiesel');
        case 'Hybrid':
          return t('engineHybrid');
        case 'Plug-in Hybrid':
          return t('enginePluginHybrid');
        case 'Electric':
          return t('engineElectric');
        case 'Other':
          return t('engineOther');
        default:
          return engine || t('unspecified');
      }
    },
    [t]
  );

  const tTransmission = useCallback(
    (transmission?: string | null): string => {
      switch (transmission) {
        case 'Automatic':
          return t('transAutomatic');
        case 'Manual':
          return t('transManual');
        default:
          return transmission || t('unspecified');
      }
    },
    [t]
  );

  const currentLanguage = useMemo(
    () => LANGUAGE_OPTIONS.find((item) => item.code === lang) || LANGUAGE_OPTIONS[0],
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      currentLanguage,
      languages: LANGUAGE_OPTIONS,
      t,
      tEngine,
      tTransmission,
    }),
    [lang, setLang, currentLanguage, t, tEngine, tTransmission]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return ctx;
}
