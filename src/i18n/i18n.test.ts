import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectInitialLanguage,
  interpolate,
  LANGUAGE_OPTIONS,
  normalizeLanguageCode,
  TRANSLATIONS,
  type LanguageCode,
} from './index';
import { en, type TranslationKey } from './locales/en';

const EU_24_CODES: LanguageCode[] = [
  'bg',
  'hr',
  'cs',
  'da',
  'nl',
  'en',
  'et',
  'fi',
  'fr',
  'de',
  'el',
  'hu',
  'ga',
  'it',
  'lv',
  'lt',
  'mt',
  'pl',
  'pt',
  'ro',
  'sk',
  'sl',
  'es',
  'sv',
];

const EXTRA_REQUESTED_CODES: LanguageCode[] = ['ru', 'uk', 'kk', 'nb'];

function extractPlaceholders(str: string): string[] {
  const matches = str.match(/\{(\w+)\}/g) || [];
  return [...matches].sort();
}

test('includes all 24 official EU languages plus Russian, Ukrainian, Kazakh, and Norwegian', () => {
  const allExpected = [...EU_24_CODES, ...EXTRA_REQUESTED_CODES];
  assert.equal(LANGUAGE_OPTIONS.length, 28);
  assert.equal(Object.keys(TRANSLATIONS).length, 28);
  for (const code of allExpected) {
    assert.ok(TRANSLATIONS[code], `Missing translations dictionary for ${code}`);
    assert.ok(
      LANGUAGE_OPTIONS.some((opt) => opt.code === code),
      `Missing LANGUAGE_OPTIONS entry for ${code}`
    );
  }
});

test('every language dictionary defines every TranslationKey as non-empty with matching placeholders', () => {
  const keys = Object.keys(en) as TranslationKey[];
  assert.ok(keys.length > 200, 'Expected full translation key set');

  for (const { code } of LANGUAGE_OPTIONS) {
    const dict = TRANSLATIONS[code];
    for (const key of keys) {
      const value = dict[key];
      assert.equal(typeof value, 'string', `${code}.${key} must be a string`);
      assert.ok(value.trim().length > 0, `${code}.${key} must not be empty`);

      const expectedVars = extractPlaceholders(en[key]);
      const actualVars = extractPlaceholders(value);
      assert.deepEqual(
        actualVars,
        expectedVars,
        `Placeholder mismatch in ${code}.${key}: expected ${expectedVars.join(',')}, got ${actualVars.join(',')}`
      );
    }
  }
});

test('normalizeLanguageCode maps user aliases and BCP-47 tags accurately', () => {
  assert.equal(normalizeLanguageCode('lv-LV'), 'lv');
  assert.equal(normalizeLanguageCode('lt'), 'lt');
  assert.equal(normalizeLanguageCode('est'), 'et');
  assert.equal(normalizeLanguageCode('et-EE'), 'et');
  assert.equal(normalizeLanguageCode('cz'), 'cs');
  assert.equal(normalizeLanguageCode('cs-CZ'), 'cs');
  assert.equal(normalizeLanguageCode('kz'), 'kk');
  assert.equal(normalizeLanguageCode('kk-KZ'), 'kk');
  assert.equal(normalizeLanguageCode('no'), 'nb');
  assert.equal(normalizeLanguageCode('nn-NO'), 'nb');
  assert.equal(normalizeLanguageCode('pt-BR'), 'pt');
  assert.equal(normalizeLanguageCode('xx-UNKNOWN'), null);
});

test('detectInitialLanguage respects stored preference over browser locales and falls back to en', () => {
  assert.equal(detectInitialLanguage('lv', ['de-DE']), 'lv');
  assert.equal(detectInitialLanguage(null, ['es-ES', 'en-US']), 'es');
  assert.equal(detectInitialLanguage(undefined, ['zz-ZZ', 'uk-UA']), 'uk');
  assert.equal(detectInitialLanguage(null, ['zz-ZZ']), 'en');
});

test('interpolate substitutes numeric and string parameters cleanly', () => {
  assert.equal(
    interpolate('Added by {name} · {score} pts', { name: 'Alex', score: 12 }),
    'Added by Alex · 12 pts'
  );
  assert.equal(interpolate('Listings ({count})', { count: 0 }), 'Listings (0)');
});
