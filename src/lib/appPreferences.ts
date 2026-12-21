export type ThemeMode = 'system' | 'light' | 'dark';
export type CountryCode = 'LV' | 'LT' | 'EE';

export interface AppPreferences {
  countryCode: CountryCode;
  themeMode: ThemeMode;
  lightAccentHex: string;
  darkAccentHex: string;
  appLockEnabled: boolean;
  allCarsSelected: boolean;
}

export interface PreferenceStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export const APP_PREFERENCE_KEYS = {
  countryCode: 'drivedeck_country',
  themeMode: 'drivedeck_theme_mode',
  lightAccentHex: 'drivedeck_light_accent_hex',
  darkAccentHex: 'drivedeck_dark_accent_hex',
  appLockEnabled: 'drivedeck_app_lock_enabled',
  allCarsSelected: 'drivedeck_all_cars_selected',
} as const;

export const COUNTRY_OPTIONS: Array<{
  code: CountryCode;
  name: string;
  nativeName: string;
  flag: string;
}> = [
  { code: 'LV', name: 'Latvia', nativeName: 'Latvija', flag: '🇱🇻' },
  { code: 'LT', name: 'Lithuania', nativeName: 'Lietuva', flag: '🇱🇹' },
  { code: 'EE', name: 'Estonia', nativeName: 'Eesti', flag: '🇪🇪' },
];

export const DEFAULT_APP_PREFERENCES: AppPreferences = {
  countryCode: 'LV',
  themeMode: 'system',
  lightAccentHex: '#C8321A',
  darkAccentHex: '#FF5A3C',
  appLockEnabled: false,
  allCarsSelected: false,
};

export function normalizeAccentHex(value: string | null | undefined, fallback: string): string {
  if (!value || !/^#[0-9A-Fa-f]{6}$/.test(value)) return fallback;
  return value.toUpperCase();
}

export function parseThemeMode(value: string | null): ThemeMode {
  return value === 'light' || value === 'dark' ? value : 'system';
}

export function parseCountryCode(value: string | null): CountryCode {
  return COUNTRY_OPTIONS.find((country) => country.code === value?.toUpperCase())?.code ?? 'LV';
}

export function readAppPreferences(storage: PreferenceStorage): AppPreferences {
  try {
    return {
      countryCode: parseCountryCode(storage.getItem(APP_PREFERENCE_KEYS.countryCode)),
      themeMode: parseThemeMode(storage.getItem(APP_PREFERENCE_KEYS.themeMode)),
      lightAccentHex: normalizeAccentHex(
        storage.getItem(APP_PREFERENCE_KEYS.lightAccentHex),
        DEFAULT_APP_PREFERENCES.lightAccentHex
      ),
      darkAccentHex: normalizeAccentHex(
        storage.getItem(APP_PREFERENCE_KEYS.darkAccentHex),
        DEFAULT_APP_PREFERENCES.darkAccentHex
      ),
      appLockEnabled: storage.getItem(APP_PREFERENCE_KEYS.appLockEnabled) === 'true',
      allCarsSelected: storage.getItem(APP_PREFERENCE_KEYS.allCarsSelected) === 'true',
    };
  } catch {
    return { ...DEFAULT_APP_PREFERENCES };
  }
}

export function writeAppPreferences(
  preferences: AppPreferences,
  storage: PreferenceStorage
): void {
  try {
    storage.setItem(APP_PREFERENCE_KEYS.countryCode, preferences.countryCode);
    storage.setItem(APP_PREFERENCE_KEYS.themeMode, preferences.themeMode);
    storage.setItem(APP_PREFERENCE_KEYS.lightAccentHex, preferences.lightAccentHex);
    storage.setItem(APP_PREFERENCE_KEYS.darkAccentHex, preferences.darkAccentHex);
    storage.setItem(APP_PREFERENCE_KEYS.appLockEnabled, String(preferences.appLockEnabled));
    storage.setItem(APP_PREFERENCE_KEYS.allCarsSelected, String(preferences.allCarsSelected));
  } catch {
    // Ignore storage errors
  }
}

export function readBrowserAppPreferences(): AppPreferences {
  if (typeof window === 'undefined') return { ...DEFAULT_APP_PREFERENCES };
  try {
    return readAppPreferences(window.localStorage);
  } catch {
    return { ...DEFAULT_APP_PREFERENCES };
  }
}

export function writeBrowserAppPreferences(preferences: AppPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    writeAppPreferences(preferences, window.localStorage);
  } catch {
    // Ignore storage errors
  }
}