import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isValidGaMeasurementId,
  normalizeGaMeasurementId,
  parseConsentState,
  trackEvent,
  trackPageView,
} from './analytics';

describe('GA4 analytics helpers', () => {
  it('validates and normalizes GA4 Measurement IDs strictly', () => {
    assert.equal(isValidGaMeasurementId('G-ABC1234567'), true);
    assert.equal(isValidGaMeasurementId('g-xyz98765'), true);
    assert.equal(normalizeGaMeasurementId('  g-abc12345  '), 'G-ABC12345');

    assert.equal(isValidGaMeasurementId(''), false);
    assert.equal(isValidGaMeasurementId('UA-12345-1'), false);
    assert.equal(isValidGaMeasurementId('G-12'), false);
    assert.equal(isValidGaMeasurementId('G-ABC<script>'), false);
    assert.equal(normalizeGaMeasurementId('not-a-ga-id'), null);
  });

  it('parses consent states safely', () => {
    assert.equal(parseConsentState('granted'), 'granted');
    assert.equal(parseConsentState('denied'), 'denied');
    assert.equal(parseConsentState('other'), 'unset');
    assert.equal(parseConsentState(null), 'unset');
  });

  it('no-ops safely in SSR / Node without window', () => {
    assert.doesNotThrow(() => trackPageView('/swipe', 'Swipe Deck'));
    assert.doesNotThrow(() => trackEvent('car_vote', { decision: 'like' }));
  });
});
