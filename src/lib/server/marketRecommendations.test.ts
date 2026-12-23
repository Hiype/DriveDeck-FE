import assert from 'node:assert/strict';
import test from 'node:test';
import type { MarketRecommendationProfile } from '@/src/types';
import {
  buildMarketRecommendationProfile,
  decodeMarketCursor,
  encodeMarketCursor,
  isMarketRecommendationProfileTrained,
  MARKET_RECOMMENDATION_TRAINED_SIGNAL_THRESHOLD,
  rankMarketCandidates,
  rankMarketCandidatesForFeed,
  type PreferenceVote,
  type RecommendationCandidate,
} from './marketRecommendations';
import { selectDiversifiedMarketCandidatePool } from './marketFeedShortlist';

const now = new Date('2026-12-21T00:00:00.000Z');

function vote(
  decision: PreferenceVote['decision'],
  make: string,
  updatedAt = now,
): PreferenceVote {
  return {
    decision,
    updatedAt,
    make,
    model: 'Model',
    engineType: 'Petrol',
    transmission: 'Manual',
    bodyStyle: 'Hatchback',
    drivetrain: 'FWD',
    sellerType: 'private',
    city: 'Riga',
    sourceSlug: 'source',
    priceEur: 10_000,
    year: 2015,
    mileageKm: 100_000,
    powerKw: 90,
  };
}

function candidate(
  id: string,
  make: string,
  overrides: Partial<RecommendationCandidate> = {},
): RecommendationCandidate {
  return {
    ...vote('like', make),
    id,
    make,
    previousPriceEur: null,
    firstSeenAt: now,
    ssComCreatedAt: null,
    imageCount: 2,
    likes: 0,
    wants: 0,
    impressions: 0,
    ...overrides,
  };
}

const emptyProfile: MarketRecommendationProfile = {
  categoricalScores: {},
  numericSamples: {},
  numericRanges: {},
  signalCount: 0,
};

test('filter history boosts matching cars, then fades when unused', () => {
  const recentProfile = buildMarketRecommendationProfile([], [{
    filters: { makes: ['BMW'], priceMin: 8_000, priceMax: 15_000 },
    appliedAt: now,
  }], now);
  const oldProfile = buildMarketRecommendationProfile([], [{
    filters: { makes: ['BMW'], priceMin: 8_000, priceMax: 15_000 },
    appliedAt: new Date(now.getTime() - 180 * 86_400_000),
  }], now);
  const bmw = candidate('bmw', 'BMW');
  const toyota = candidate('toyota', 'Toyota');

  const recentOrder = rankMarketCandidates([bmw, toyota], recentProfile, now);
  const oldOrder = rankMarketCandidates([bmw, toyota], oldProfile, now);

  assert.equal(recentOrder[0].candidate.id, 'bmw');
  assert.ok(recentOrder[0].score - recentOrder[1].score > oldOrder[0].score - oldOrder[1].score);
});

test('repeated passes reduce affinity for the matching make', () => {
  const profile = buildMarketRecommendationProfile(
    Array.from({ length: 5 }, () => vote('pass', 'BMW')),
    [],
    now,
  );
  const ranked = rankMarketCandidates(
    [candidate('bmw', 'BMW'), candidate('toyota', 'Toyota')],
    profile,
    now,
  );

  assert.equal(ranked[0].candidate.id, 'toyota');
});

test('popularity uses exposure-normalized engagement instead of raw vote totals', () => {
  const ranked = rankMarketCandidates([
    candidate('high-rate', 'A', { likes: 10, impressions: 10 }),
    candidate('low-rate', 'B', { likes: 100, impressions: 1_000 }),
  ], emptyProfile, now);

  assert.equal(ranked[0].candidate.id, 'high-rate');
});

test('legacy votes without measured impressions do not inflate popularity', () => {
  const ranked = rankMarketCandidates([
    candidate('legacy', 'A', { likes: 100 }),
    candidate('unseen', 'B'),
  ], emptyProfile, now);

  assert.equal(ranked[0].score, ranked[1].score);
});

test('broad feeds reserve one in ten cards for deterministic exploration', () => {
  const staleDiscovery = candidate('z-stale-discovery', 'Unseen', {
    firstSeenAt: new Date(now.getTime() - 180 * 86_400_000),
    impressions: 0,
  });
  const candidates = [
    ...Array.from({ length: 10 }, (_, index) =>
      candidate(`car-${index}`, `Make ${index}`, { impressions: 100 }),
    ),
    staleDiscovery,
  ];
  const ranked = rankMarketCandidates(candidates, emptyProfile, now);
  const baseline = rankMarketCandidates(candidates, emptyProfile, now, false);

  assert.equal(baseline.at(-1)?.candidate.id, staleDiscovery.id);
  assert.equal(ranked[9]?.candidate.id, staleDiscovery.id);
  assert.ok(ranked[9]?.reasons.includes('discovery'));
});

test('a diversified shortlist preserves the leading personalized pick from the full-ranking fixture', () => {
  const candidates = Array.from({ length: 6 }, (_, ageIndex) => ['a', 'b', 'c'].map((source) => {
    const make = source === 'c' && ageIndex === 0 ? 'BMW' : `${source.toUpperCase()} Make`;
    return candidate(`${source}-${ageIndex}`, make, {
      sourceSlug: source,
      firstSeenAt: new Date(now.getTime() - ageIndex * 86_400_000),
    });
  })).flat();
  const profile = buildMarketRecommendationProfile([vote('want', 'BMW')], [], now);
  const fullRanking = rankMarketCandidates(candidates, profile, now);
  const shortlist = selectDiversifiedMarketCandidatePool(candidates, 6);
  const shortlistRanking = rankMarketCandidates(shortlist, profile, now);

  assert.equal(fullRanking[0]?.candidate.id, 'c-0');
  assert.equal(shortlistRanking[0]?.candidate.id, fullRanking[0]?.candidate.id);
  assert.equal(new Set(shortlist.map(({ sourceSlug }) => sourceSlug)).size, 3);
});

test('cursor encoding round-trips its stable rank position', () => {
  const cursor = {
    sessionId: 'session-id',
    position: 11,
  };
  const decoded = decodeMarketCursor(encodeMarketCursor(cursor));
  assert.ok(decoded);
  assert.equal(decoded.sessionId, cursor.sessionId);
  assert.equal(decoded.position, cursor.position);
  assert.equal(decodeMarketCursor('not-a-cursor'), null);
});

test('training threshold uses decayed signal strength and crosses at six', () => {
  const weakProfile = buildMarketRecommendationProfile(
    [vote('like', 'BMW'), vote('like', 'BMW')],
    [],
    now,
  );
  const trainedProfile = buildMarketRecommendationProfile(
    [vote('want', 'BMW'), vote('want', 'BMW')],
    [],
    now,
  );

  assert.equal(MARKET_RECOMMENDATION_TRAINED_SIGNAL_THRESHOLD, 6);
  assert.equal(weakProfile.signalCount, 3);
  assert.equal(trainedProfile.signalCount, 6);
  assert.equal(isMarketRecommendationProfileTrained(weakProfile), false);
  assert.equal(isMarketRecommendationProfileTrained(trainedProfile), true);
});

test('untrained profiles use deterministic source-diverse discovery ordering', () => {
  const weakProfile = buildMarketRecommendationProfile([vote('like', 'BMW')], [], now);
  const candidates = Array.from({ length: 12 }, (_, index) =>
    candidate(`car-${index}`, index % 3 === 0 ? 'BMW' : `Make ${index}`, {
      sourceSlug: `source-${index % 3}`,
    }),
  );

  const first = rankMarketCandidatesForFeed(candidates, weakProfile, 'session-a:0', now);
  const repeat = rankMarketCandidatesForFeed(candidates, weakProfile, 'session-a:0', now);
  const otherSession = rankMarketCandidatesForFeed(candidates, weakProfile, 'session-b:0', now);
  const firstIds = first.map(({ candidate: item }) => item.id);
  const otherIds = otherSession.map(({ candidate: item }) => item.id);

  assert.deepEqual(firstIds, repeat.map(({ candidate: item }) => item.id));
  assert.notDeepEqual(firstIds, otherIds);
  assert.deepEqual(new Set(firstIds), new Set(candidates.map(({ id }) => id)));
  assert.equal(first.length, candidates.length);
  assert.equal(new Set(first.slice(0, 3).map(({ candidate: item }) => item.sourceSlug)).size, 3);
  assert.ok(first.every(({ reasons }) => reasons.length === 0));
});

test('trained profiles resume preference-based recommendations', () => {
  const trainedProfile = buildMarketRecommendationProfile(
    [vote('want', 'BMW'), vote('want', 'BMW')],
    [],
    now,
  );
  const candidates = [
    candidate('toyota', 'Toyota', { sourceSlug: 'source-a' }),
    candidate('bmw', 'BMW', { sourceSlug: 'source-b' }),
  ];

  const ranked = rankMarketCandidatesForFeed(candidates, trainedProfile, 'session:0', now);

  assert.equal(ranked[0]?.candidate.id, 'bmw');
  assert.ok(ranked[0]?.reasons.includes('preference_match'));
});

test('seeded discovery order stays stable across pagination slices without duplicates', () => {
  const weakProfile = buildMarketRecommendationProfile([], [], now);
  const candidates = Array.from({ length: 24 }, (_, index) =>
    candidate(`car-${index}`, `Make ${index}`, { sourceSlug: `source-${index % 4}` }),
  );

  const ranked = rankMarketCandidatesForFeed(candidates, weakProfile, 'session:0', now);
  const pageOne = ranked.slice(0, 10).map(({ candidate: item }) => item.id);
  const pageTwo = ranked.slice(10, 20).map(({ candidate: item }) => item.id);
  const pageThree = ranked.slice(20).map(({ candidate: item }) => item.id);
  const combined = [...pageOne, ...pageTwo, ...pageThree];

  assert.equal(combined.length, candidates.length);
  assert.equal(new Set(combined).size, candidates.length);
  assert.deepEqual(combined, ranked.map(({ candidate: item }) => item.id));

  const firstBatch = ranked.slice(0, 12);
  const usedIds = new Set(firstBatch.map(({ candidate: item }) => item.id));
  const remainingCandidates = candidates.filter(({ id }) => !usedIds.has(id));
  const refillBatch = rankMarketCandidatesForFeed(
    remainingCandidates,
    weakProfile,
    'session:12',
    now,
  );
  const appended = [
    ...firstBatch.map(({ candidate: item }) => item.id),
    ...refillBatch.map(({ candidate: item }) => item.id),
  ];
  assert.equal(appended.length, candidates.length);
  assert.equal(new Set(appended).size, candidates.length);
});

test('feed ranking preserves the prefiltered candidate set in both modes', () => {
  const weakProfile = buildMarketRecommendationProfile([], [], now);
  const trainedProfile = buildMarketRecommendationProfile(
    [vote('want', 'BMW'), vote('want', 'BMW')],
    [],
    now,
  );
  const filteredCandidates = [
    candidate('bmw', 'BMW', { sourceSlug: 'source-a' }),
    candidate('audi', 'Audi', { sourceSlug: 'source-b' }),
    candidate('toyota', 'Toyota', { sourceSlug: 'source-c' }),
  ];
  const expectedIds = filteredCandidates.map(({ id }) => id).sort();

  const discoveryIds = rankMarketCandidatesForFeed(
    filteredCandidates,
    weakProfile,
    'session:0',
    now,
  ).map(({ candidate: item }) => item.id).sort();
  const personalizedIds = rankMarketCandidatesForFeed(
    filteredCandidates,
    trainedProfile,
    'session:0',
    now,
  ).map(({ candidate: item }) => item.id).sort();

  assert.deepEqual(discoveryIds, expectedIds);
  assert.deepEqual(personalizedIds, expectedIds);
});
