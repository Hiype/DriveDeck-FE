import type { MarketFilterCriteria } from '@/src/types';
import { hasActiveMetricFilters } from './marketQueries';
import {
  buildMarketRecommendationProfile,
  rankMarketCandidatesForFeed,
  type FilterUsageSignal,
  type PreferenceVote,
  type RankedCandidate,
  type RecommendationCandidate,
} from './marketRecommendations';
import {
  decaySharedMarketSignals,
  MARKET_FEED_CANDIDATE_POOL_SIZE,
  MARKET_FEED_CANDIDATE_SCAN_SIZE,
  selectDiversifiedMarketCandidatePool,
} from './marketFeedShortlist';

export interface MarketFeedShortlistReplayCase {
  name: string;
  createdAt: Date;
  sharedSignalSnapshotAt: Date | null;
  filters: MarketFilterCriteria;
  votes: PreferenceVote[];
  filterSignals: FilterUsageSignal[];
  candidates: RecommendationCandidate[];
}

export interface MarketFeedShortlistReplayOptions {
  scanSize?: number;
  poolSize?: number;
}

export interface MarketFeedMatchMetric {
  matched: number;
  total: number;
  ratio: number;
}

export interface MarketFeedTopComposition {
  sourceCounts: Record<string, number>;
  ageBands: {
    under7Days: number;
    from7To30Days: number;
    from30To90Days: number;
    over90Days: number;
  };
  meanAgeDays: number | null;
  medianAgeDays: number | null;
}

export interface MarketFeedShortlistReplayResult {
  name: string;
  eligibleCandidateCount: number;
  scannedCandidateCount: number;
  shortlistCandidateCount: number;
  candidateRecallAt30: MarketFeedMatchMetric;
  candidateRecallAt100: MarketFeedMatchMetric;
  rankedOverlapAt30: MarketFeedMatchMetric;
  rankedOverlapAt100: MarketFeedMatchMetric;
  fullCatalogTop30: MarketFeedTopComposition;
  shortlistTop30: MarketFeedTopComposition;
}

function matchMetric(
  expectedIds: readonly string[],
  actualIds: ReadonlySet<string>,
): MarketFeedMatchMetric {
  const matched = expectedIds.reduce((count, id) => count + Number(actualIds.has(id)), 0);
  return {
    matched,
    total: expectedIds.length,
    ratio: expectedIds.length === 0 ? 0 : matched / expectedIds.length,
  };
}

export function compareMarketFeedShortlistRankings(
  fullRanking: readonly RankedCandidate[],
  shortlistRanking: readonly RankedCandidate[],
  shortlistIds: ReadonlySet<string>,
): Pick<MarketFeedShortlistReplayResult,
  'candidateRecallAt30' | 'candidateRecallAt100' | 'rankedOverlapAt30' | 'rankedOverlapAt100'> {
  const fullIds = fullRanking.map(({ candidate }) => candidate.id);
  const shortlistRankedIds = new Set(shortlistRanking.map(({ candidate }) => candidate.id));
  const atK = (ids: readonly string[], size: number) => ids.slice(0, size);

  return {
    candidateRecallAt30: matchMetric(atK(fullIds, 30), shortlistIds),
    candidateRecallAt100: matchMetric(atK(fullIds, 100), shortlistIds),
    rankedOverlapAt30: matchMetric(atK(fullIds, 30), shortlistRankedIds),
    rankedOverlapAt100: matchMetric(atK(fullIds, 100), shortlistRankedIds),
  };
}

function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function summarizeTopComposition(
  ranking: readonly RankedCandidate[],
  createdAt: Date,
): MarketFeedTopComposition {
  const top = ranking.slice(0, 30);
  const sourceCounts: Record<string, number> = {};
  const ages = top.map(({ candidate }) => {
    sourceCounts[candidate.sourceSlug] = (sourceCounts[candidate.sourceSlug] ?? 0) + 1;
    return Math.max(0, (createdAt.getTime() - candidate.firstSeenAt.getTime()) / 86_400_000);
  });
  const sortedAges = [...ages].sort((left, right) => left - right);
  const middle = Math.floor(sortedAges.length / 2);
  const medianAge = sortedAges.length === 0
    ? null
    : sortedAges.length % 2 === 0
      ? (sortedAges[middle - 1] + sortedAges[middle]) / 2
      : sortedAges[middle];

  return {
    sourceCounts: Object.fromEntries(
      Object.entries(sourceCounts).sort(([left], [right]) => left.localeCompare(right)),
    ),
    ageBands: {
      under7Days: ages.filter((age) => age < 7).length,
      from7To30Days: ages.filter((age) => age >= 7 && age < 30).length,
      from30To90Days: ages.filter((age) => age >= 30 && age < 90).length,
      over90Days: ages.filter((age) => age >= 90).length,
    },
    meanAgeDays: ages.length === 0
      ? null
      : roundToOneDecimal(ages.reduce((sum, age) => sum + age, 0) / ages.length),
    medianAgeDays: medianAge === null ? null : roundToOneDecimal(medianAge),
  };
}

function compareCandidateScanOrder(
  left: RecommendationCandidate,
  right: RecommendationCandidate,
): number {
  return right.firstSeenAt.getTime() - left.firstSeenAt.getTime()
    || left.sourceSlug.localeCompare(right.sourceSlug)
    || left.id.localeCompare(right.id);
}

export function evaluateMarketFeedShortlist(
  replayCase: MarketFeedShortlistReplayCase,
  options: MarketFeedShortlistReplayOptions = {},
): MarketFeedShortlistReplayResult {
  const scanSize = options.scanSize ?? MARKET_FEED_CANDIDATE_SCAN_SIZE;
  const poolSize = options.poolSize ?? MARKET_FEED_CANDIDATE_POOL_SIZE;
  if (!Number.isInteger(scanSize) || scanSize < 0) {
    throw new RangeError('scanSize must be a non-negative integer');
  }
  if (!Number.isInteger(poolSize) || poolSize < 0) {
    throw new RangeError('poolSize must be a non-negative integer');
  }

  const candidates = decaySharedMarketSignals(
    replayCase.candidates,
    replayCase.sharedSignalSnapshotAt,
    replayCase.createdAt,
  );
  const profile = buildMarketRecommendationProfile(
    replayCase.votes,
    replayCase.filterSignals,
    replayCase.createdAt,
  );
  const allowExploration = !hasActiveMetricFilters(replayCase.filters);
  const randomSeed = `evaluation:${replayCase.name}:0`;
  const fullRanking = rankMarketCandidatesForFeed(
    candidates,
    profile,
    randomSeed,
    replayCase.createdAt,
    allowExploration,
  );
  const scannedCandidates = [...candidates]
    .sort(compareCandidateScanOrder)
    .slice(0, scanSize);
  const shortlist = selectDiversifiedMarketCandidatePool(scannedCandidates, poolSize);
  const shortlistRanking = rankMarketCandidatesForFeed(
    shortlist,
    profile,
    randomSeed,
    replayCase.createdAt,
    allowExploration,
  );
  const shortlistIds = new Set(shortlist.map(({ id }) => id));

  return {
    name: replayCase.name,
    eligibleCandidateCount: candidates.length,
    scannedCandidateCount: scannedCandidates.length,
    shortlistCandidateCount: shortlist.length,
    ...compareMarketFeedShortlistRankings(fullRanking, shortlistRanking, shortlistIds),
    fullCatalogTop30: summarizeTopComposition(fullRanking, replayCase.createdAt),
    shortlistTop30: summarizeTopComposition(shortlistRanking, replayCase.createdAt),
  };
}