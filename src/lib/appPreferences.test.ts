import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_PREFERENCE_KEYS,
  DEFAULT_APP_PREFERENCES,
  readAppPreferences,
  writeAppPreferences,
  type PreferenceStorage,
} from './appPreferences';

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const storage: PreferenceStorage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  return { storage, values };
}

test('reads defaults and validates stored theme, country, accents, and destination', () => {
  const { storage } = createStorage({
    [APP_PREFERENCE_KEYS.countryCode]: 'ee',
    [APP_PREFERENCE_KEYS.themeMode]: 'dark',
    [APP_PREFERENCE_KEYS.lightAccentHex]: '#aabbcc',
    [APP_PREFERENCE_KEYS.darkAccentHex]: 'invalid',
    [APP_PREFERENCE_KEYS.appLockEnabled]: 'true',
    [APP_PREFERENCE_KEYS.allCarsSelected]: 'true',
  });

  assert.deepEqual(readAppPreferences(storage), {
    countryCode: 'EE',
    themeMode: 'dark',
    lightAccentHex: '#AABBCC',
    darkAccentHex: DEFAULT_APP_PREFERENCES.darkAccentHex,
    appLockEnabled: true,
    allCarsSelected: true,
  });
  assert.deepEqual(readAppPreferences(createStorage().storage), DEFAULT_APP_PREFERENCES);
});

test('falls back safely when browser storage is unavailable or contains unknown values', () => {
  const { storage } = createStorage({
    [APP_PREFERENCE_KEYS.countryCode]: 'US',
    [APP_PREFERENCE_KEYS.themeMode]: 'sepia',
    [APP_PREFERENCE_KEYS.allCarsSelected]: 'yes',
  });
  assert.deepEqual(readAppPreferences(storage), DEFAULT_APP_PREFERENCES);

  const unavailableStorage: PreferenceStorage = {
    getItem: () => {
      throw new Error('Storage disabled');
    },
    setItem: () => {
      throw new Error('Storage disabled');
    },
  };
  assert.deepEqual(readAppPreferences(unavailableStorage), DEFAULT_APP_PREFERENCES);
  assert.doesNotThrow(() => writeAppPreferences(DEFAULT_APP_PREFERENCES, unavailableStorage));
});

test('writes all client preferences so they can be restored after reload', () => {
  const { storage } = createStorage();
  const preferences = {
    countryCode: 'LT' as const,
    themeMode: 'light' as const,
    lightAccentHex: '#112233',
    darkAccentHex: '#445566',
    appLockEnabled: true,
    allCarsSelected: true,
  };

  writeAppPreferences(preferences, storage);
  assert.deepEqual(readAppPreferences(storage), preferences);
});