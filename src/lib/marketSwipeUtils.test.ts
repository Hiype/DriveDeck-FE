import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendMarketSwipeHistoryEntry,
  popMarketSwipeHistoryEntry,
  removeMarketFeedItem,
  removeMarketSwipeHistoryEntry,
  restoreMarketFeedItem,
  restoreMarketSwipeHistoryEntry,
} from './marketSwipeUtils';

test('market swipe history appends, undoes repeatedly, and removes failed entries by id', () => {
  const first = { id: 1, item: 'car-1', decision: 'like' as const };
  const second = { id: 2, item: 'car-2', decision: 'want' as const };
  const history = appendMarketSwipeHistoryEntry(
    appendMarketSwipeHistoryEntry([], first),
    second
  );

  const afterSecondUndo = popMarketSwipeHistoryEntry(history);
  assert.equal(afterSecondUndo.entry?.id, 2);
  assert.deepEqual(afterSecondUndo.history, [first]);

  const afterFirstUndo = popMarketSwipeHistoryEntry(afterSecondUndo.history);
  assert.equal(afterFirstUndo.entry?.id, 1);
  assert.deepEqual(afterFirstUndo.history, []);
  assert.equal(popMarketSwipeHistoryEntry([]).entry, null);
  assert.deepEqual(removeMarketSwipeHistoryEntry(history, 1), [second]);
});

test('market feed removes a voted listing and restores it at the front without duplicates', () => {
  const first = { id: 'car-1' };
  const second = { id: 'car-2' };
  const third = { id: 'car-3' };

  const afterVote = removeMarketFeedItem([first, second, third], first.id);
  assert.deepEqual(afterVote, [second, third]);
  assert.deepEqual(restoreMarketFeedItem(afterVote, first), [first, second, third]);
  assert.deepEqual(restoreMarketFeedItem([second, first, third], first), [first, second, third]);
});

test('failed undo restores the popped history entry once without disturbing newer history', () => {
  const previous = { id: 1, item: 'car-1', decision: 'like' as const };
  const latest = { id: 2, item: 'car-2', decision: 'pass' as const };
  const { entry, history } = popMarketSwipeHistoryEntry([previous, latest]);

  assert.equal(entry?.id, latest.id);
  assert.deepEqual(restoreMarketSwipeHistoryEntry(history, latest), [previous, latest]);
  assert.deepEqual(restoreMarketSwipeHistoryEntry([previous, latest], latest), [previous, latest]);
});