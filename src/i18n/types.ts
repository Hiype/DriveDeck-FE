export type LanguageCode =
  | 'en'
  | 'lv'
  | 'lt'
  | 'et'
  | 'ru'
  | 'uk'
  | 'kk'
  | 'pl'
  | 'cs'
  | 'sk'
  | 'sl'
  | 'de'
  | 'nl'
  | 'fr'
  | 'es'
  | 'it'
  | 'pt'
  | 'sv'
  | 'da'
  | 'fi'
  | 'nb'
  | 'hu'
  | 'ro'
  | 'bg'
  | 'hr'
  | 'el'
  | 'ga'
  | 'mt';

export interface LanguageOption {
  code: LanguageCode;
  shortCode: string;
  nativeName: string;
  englishName: string;
  euOfficial: boolean;
}

export const LANGUAGE_STORAGE_KEY = 'drivedeck_lang';

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', shortCode: 'EN', nativeName: 'English', englishName: 'English', euOfficial: true },
  { code: 'lv', shortCode: 'LV', nativeName: 'Latviešu', englishName: 'Latvian', euOfficial: true },
  { code: 'lt', shortCode: 'LT', nativeName: 'Lietuvių', englishName: 'Lithuanian', euOfficial: true },
  { code: 'et', shortCode: 'EST', nativeName: 'Eesti', englishName: 'Estonian', euOfficial: true },
  { code: 'ru', shortCode: 'RU', nativeName: 'Русский', englishName: 'Russian', euOfficial: false },
  { code: 'uk', shortCode: 'UK', nativeName: 'Українська', englishName: 'Ukrainian', euOfficial: false },
  { code: 'kk', shortCode: 'KZ', nativeName: 'Қазақша', englishName: 'Kazakh', euOfficial: false },
  { code: 'pl', shortCode: 'PL', nativeName: 'Polski', englishName: 'Polish', euOfficial: true },
  { code: 'cs', shortCode: 'CZ', nativeName: 'Čeština', englishName: 'Czech', euOfficial: true },
  { code: 'sk', shortCode: 'SK', nativeName: 'Slovenčina', englishName: 'Slovak', euOfficial: true },
  { code: 'sl', shortCode: 'SL', nativeName: 'Slovenščina', englishName: 'Slovenian', euOfficial: true },
  { code: 'de', shortCode: 'DE', nativeName: 'Deutsch', englishName: 'German', euOfficial: true },
  { code: 'nl', shortCode: 'NL', nativeName: 'Nederlands', englishName: 'Dutch', euOfficial: true },
  { code: 'fr', shortCode: 'FR', nativeName: 'Français', englishName: 'French', euOfficial: true },
  { code: 'es', shortCode: 'ES', nativeName: 'Español', englishName: 'Spanish', euOfficial: true },
  { code: 'it', shortCode: 'IT', nativeName: 'Italiano', englishName: 'Italian', euOfficial: true },
  { code: 'pt', shortCode: 'PT', nativeName: 'Português', englishName: 'Portuguese', euOfficial: true },
  { code: 'sv', shortCode: 'SV', nativeName: 'Svenska', englishName: 'Swedish', euOfficial: true },
  { code: 'da', shortCode: 'DA', nativeName: 'Dansk', englishName: 'Danish', euOfficial: true },
  { code: 'fi', shortCode: 'FI', nativeName: 'Suomi', englishName: 'Finnish', euOfficial: true },
  { code: 'nb', shortCode: 'NO', nativeName: 'Norsk', englishName: 'Norwegian', euOfficial: false },
  { code: 'hu', shortCode: 'HU', nativeName: 'Magyar', englishName: 'Hungarian', euOfficial: true },
  { code: 'ro', shortCode: 'RO', nativeName: 'Română', englishName: 'Romanian', euOfficial: true },
  { code: 'bg', shortCode: 'BG', nativeName: 'Български', englishName: 'Bulgarian', euOfficial: true },
  { code: 'hr', shortCode: 'HR', nativeName: 'Hrvatski', englishName: 'Croatian', euOfficial: true },
  { code: 'el', shortCode: 'EL', nativeName: 'Ελληνικά', englishName: 'Greek', euOfficial: true },
  { code: 'ga', shortCode: 'GA', nativeName: 'Gaeilge', englishName: 'Irish', euOfficial: true },
  { code: 'mt', shortCode: 'MT', nativeName: 'Malti', englishName: 'Maltese', euOfficial: true },
];

const SUPPORTED_SET = new Set<LanguageCode>(LANGUAGE_OPTIONS.map((o) => o.code));

export function normalizeLanguageCode(raw?: string | null): LanguageCode | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  const base = cleaned.split(/[-_]/)[0];
  if (base === 'cz') return 'cs';
  if (base === 'kz') return 'kk';
  if (base === 'est') return 'et';
  if (base === 'no' || base === 'nn') return 'nb';
  if (SUPPORTED_SET.has(base as LanguageCode)) return base as LanguageCode;
  return null;
}

export function detectInitialLanguage(
  storedLang?: string | null,
  browserLocales?: readonly string[]
): LanguageCode {
  const fromStorage = normalizeLanguageCode(storedLang);
  if (fromStorage) return fromStorage;
  if (browserLocales) {
    for (const loc of browserLocales) {
      const matched = normalizeLanguageCode(loc);
      if (matched) return matched;
    }
  }
  return 'en';
}

export function interpolate(
  template: string,
  params?: Record<string, string | number>
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    params[key] !== undefined ? String(params[key]) : `{${key}}`
  );
}
