import assert from 'node:assert/strict';
import test from 'node:test';
import type { MarketRecommendationProfile } from '@/src/types';
import {
  buildMarketRecommendationProfile,
  decodeMarketCursor,
  encodeMarketCursor,
  rankMarketCandidates,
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
