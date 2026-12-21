import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkMarketFeedSessionItems,
  MARKET_FEED_SESSION_ITEM_INSERT_BATCH_SIZE,
} from './marketFeedSessionBatching';

test('chunks a ranked feed session into parameter-safe batches without reordering', () => {
  const sessionItems = Array.from({ length: 24_983 }, (_, rankPosition) => ({
    sessionId: 'session-id',
    marketListingId: `listing-${rankPosition}`,
    rankPosition,
    score: rankPosition,
    recommendationReasons: ['popular'],
  }));

  const batches = chunkMarketFeedSessionItems(sessionItems);

  assert.deepEqual(batches.map((batch) => batch.length), [10_000, 10_000, 4_983]);
  assert.deepEqual(batches.flat(), sessionItems);
  assert.ok(MARKET_FEED_SESSION_ITEM_INSERT_BATCH_SIZE * 5 < 65_535);
});

test('returns no batches for an empty feed session', () => {
  assert.deepEqual(chunkMarketFeedSessionItems([]), []);
});