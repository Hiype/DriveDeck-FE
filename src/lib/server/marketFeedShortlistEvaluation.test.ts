import assert from 'node:assert/strict';
import test from 'node:test';
import type { RankedCandidate, RecommendationCandidate } from './marketRecommendations';
import {
  compareMarketFeedShortlistRankings,
  evaluateMarketFeedShortlist,
  type MarketFeedShortlistReplayCase,
} from './marketFeedShortlistEvaluation';

const createdAt = new Date('2026-12-21T00:00:00.000Z');

function candidate(id: string, sourceSlug: string, ageDays: number): RecommendationCandidate {
  return {
    id,
    sourceSlug,
    make: 'Toyota',
    model: 'Corolla',
    year: 2018,
    priceEur: 12_000,
    previousPriceEur: null,
    engineType: 'Petrol',
    transmission: 'Manual',
    drivetrain: 'FWD',
    bodyStyle: 'Hatchback',
    mileageKm: 100_000,
    powerKw: 90,
    city: 'Riga',
    sellerType: 'private',
    firstSeenAt: new Date(createdAt.getTime() - ageDays * 86_400_000),
    ssComCreatedAt: null,
    imageCount: 2,
    likes: 0,
    wants: 0,
    impressions: 0,
  };
}

function ranked(item: RecommendationCandidate, score: number): RankedCandidate {
  return { candidate: item, score, reasons: [] };
}

test('reports candidate recall and ranked overlap at top 30 and top 100', () => {
  const fullRanking = [
    ranked(candidate('a', 'source-a', 1), 4),
    ranked(candidate('b', 'source-b', 8), 3),
    ranked(candidate('c', 'source-a', 35), 2),
    ranked(candidate('d', 'source-b', 100), 1),
  ];
  const shortlistRanking = [fullRanking[2], fullRanking[0]];

  const metrics = compareMarketFeedShortlistRankings(
    fullRanking,
    shortlistRanking,
    new Set(['a', 'c', 'd']),
  );

  assert.deepEqual(metrics.candidateRecallAt30, { matched: 3, total: 4, ratio: 0.75 });
  assert.deepEqual(metrics.candidateRecallAt100, { matched: 3, total: 4, ratio: 0.75 });
  assert.deepEqual(metrics.rankedOverlapAt30, { matched: 2, total: 4, ratio: 0.5 });
  assert.deepEqual(metrics.rankedOverlapAt100, { matched: 2, total: 4, ratio: 0.5 });
});

test('replays the initial recent scan and source-diverse pool within configured bounds', () => {
  const replayCase: MarketFeedShortlistReplayCase = {
    name: 'small catalog',
    createdAt,
    sharedSignalSnapshotAt: null,
    filters: {},
    votes: [],
    filterSignals: [],
    candidates: [
      candidate('old-a', 'a', 100),
      candidate('new-a1', 'a', 1),
      candidate('new-b', 'b', 2),
      candidate('new-a2', 'a', 3),
      candidate('new-c', 'c', 4),
      candidate('old-b', 'b', 120),
    ],
  };

  const result = evaluateMarketFeedShortlist(replayCase, { scanSize: 4, poolSize: 2 });

  assert.equal(result.eligibleCandidateCount, 6);
  assert.equal(result.scannedCandidateCount, 4);
  assert.equal(result.shortlistCandidateCount, 2);
  assert.equal(result.candidateRecallAt30.total, 6);
  assert.equal(result.candidateRecallAt100.total, 6);
  assert.deepEqual(result.shortlistTop30.sourceCounts, { a: 1, b: 1 });
  assert.equal(result.fullCatalogTop30.ageBands.under7Days, 4);
});

test('rejects invalid scan and pool sizes rather than silently changing the replay', () => {
  const replayCase: MarketFeedShortlistReplayCase = {
    name: 'empty',
    createdAt,
    sharedSignalSnapshotAt: null,
    filters: {},
    votes: [],
    filterSignals: [],
    candidates: [],
  };

  assert.throws(() => evaluateMarketFeedShortlist(replayCase, { scanSize: -1 }), /scanSize/);
  assert.throws(() => evaluateMarketFeedShortlist(replayCase, { poolSize: 1.5 }), /poolSize/);
});