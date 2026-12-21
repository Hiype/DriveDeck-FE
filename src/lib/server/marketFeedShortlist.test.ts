import assert from 'node:assert/strict';
import test from 'node:test';
import {
  decaySharedMarketSignals,
  MARKET_FEED_CANDIDATE_POOL_SIZE,
  MARKET_FEED_CANDIDATE_SCAN_SIZE,
  nextMarketFeedRankPosition,
  selectDiversifiedMarketCandidatePool,
  shouldRefillMarketFeedSession,
} from './marketFeedShortlist';

test('bounds personalized ranking to a measured pool and scan window', () => {
  assert.equal(MARKET_FEED_CANDIDATE_POOL_SIZE, 1_000);
  assert.equal(MARKET_FEED_CANDIDATE_SCAN_SIZE, 4_000);
});

test('selects a bounded source-interleaved pool while preserving each source order', () => {
  const candidates = [
    { id: 'a1', sourceSlug: 'a' },
    { id: 'a2', sourceSlug: 'a' },
    { id: 'a3', sourceSlug: 'a' },
    { id: 'b1', sourceSlug: 'b' },
    { id: 'b2', sourceSlug: 'b' },
    { id: 'c1', sourceSlug: 'c' },
  ];

  assert.deepEqual(
    selectDiversifiedMarketCandidatePool(candidates, 5),
    [candidates[0], candidates[3], candidates[5], candidates[1], candidates[4]],
  );
});

test('rotates which source leads each candidate batch and respects the requested cap', () => {
  const candidates = [
    { id: 'a1', sourceSlug: 'a' },
    { id: 'a2', sourceSlug: 'a' },
    { id: 'b1', sourceSlug: 'b' },
    { id: 'b2', sourceSlug: 'b' },
  ];

  assert.deepEqual(
    selectDiversifiedMarketCandidatePool(candidates, 3, 1).map(({ id }) => id),
    ['b1', 'a1', 'b2'],
  );
  assert.deepEqual(selectDiversifiedMarketCandidatePool(candidates, 0), []);
});

test('refills only when the cursor page cannot be filled and appends contiguous rank positions', () => {
  assert.equal(shouldRefillMarketFeedSession(31, 30), false);
  assert.equal(shouldRefillMarketFeedSession(30, 30), true);
  assert.equal(nextMarketFeedRankPosition(999), 1_000);
  assert.equal(nextMarketFeedRankPosition(null), 0);
});

test('decays cached shared signals to the feed-session timestamp without amplifying future snapshots', () => {
  const signals = [{ likes: 8, wants: 4, impressions: 16 }];
  const sessionCreatedAt = new Date('2026-12-21T00:00:00.000Z');

  assert.deepEqual(
    decaySharedMarketSignals(signals, new Date('2026-11-06T00:00:00.000Z'), sessionCreatedAt),
    [{ likes: 4, wants: 2, impressions: 8 }],
  );
  assert.deepEqual(
    decaySharedMarketSignals(signals, new Date('2026-12-22T00:00:00.000Z'), sessionCreatedAt),
    signals,
  );
});