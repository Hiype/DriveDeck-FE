import {
  MARKET_POPULARITY_HALF_LIFE_DAYS,
  type RecommendationCandidate,
} from './marketRecommendations';

export const MARKET_FEED_CANDIDATE_POOL_SIZE = 1_000;
export const MARKET_FEED_CANDIDATE_SCAN_SIZE = MARKET_FEED_CANDIDATE_POOL_SIZE * 4;

export function shouldRefillMarketFeedSession(availableRows: number, pageSize: number): boolean {
  return availableRows <= pageSize;
}

export function nextMarketFeedRankPosition(lastRankPosition: number | null): number {
  return (lastRankPosition ?? -1) + 1;
}

export function selectDiversifiedMarketCandidatePool<T extends Pick<RecommendationCandidate, 'sourceSlug'>>(
  candidates: readonly T[],
  poolSize = MARKET_FEED_CANDIDATE_POOL_SIZE,
  rotation = 0,
): T[] {
  if (poolSize <= 0 || candidates.length === 0) return [];

  const queues = new Map<string, T[]>();
  for (const candidate of candidates) {
    const queue = queues.get(candidate.sourceSlug) ?? [];
    queue.push(candidate);
    queues.set(candidate.sourceSlug, queue);
  }

  const sources = [...queues.keys()].sort();
  const start = ((Math.floor(rotation) % sources.length) + sources.length) % sources.length;
  const selected: T[] = [];
  const offsets = new Map(sources.map((source) => [source, 0]));

  while (selected.length < poolSize) {
    let addedThisRound = false;
    for (let index = 0; index < sources.length && selected.length < poolSize; index += 1) {
      const source = sources[(start + index) % sources.length];
      const offset = offsets.get(source) ?? 0;
      const candidate = queues.get(source)?.[offset];
      if (!candidate) continue;
      selected.push(candidate);
      offsets.set(source, offset + 1);
      addedThisRound = true;
    }
    if (!addedThisRound) break;
  }

  return selected;
}

export function decaySharedMarketSignals<T extends Pick<RecommendationCandidate, 'likes' | 'wants' | 'impressions'>>(
  candidates: readonly T[],
  snapshotAt: Date | null,
  sessionCreatedAt: Date,
): T[] {
  const ageDays = snapshotAt
    ? Math.max(0, (sessionCreatedAt.getTime() - snapshotAt.getTime()) / 86_400_000)
    : 0;
  const decay = 2 ** (-ageDays / MARKET_POPULARITY_HALF_LIFE_DAYS);
  return candidates.map((candidate) => ({
    ...candidate,
    likes: candidate.likes * decay,
    wants: candidate.wants * decay,
    impressions: candidate.impressions * decay,
  }));
}