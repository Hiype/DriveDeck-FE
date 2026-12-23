import type {
  MarketFilterCriteria,
  MarketRecommendationProfile,
  VoteDecision,
} from '@/src/types';

export const MARKET_RECOMMENDATION_VERSION = 'v3';
export const MARKET_PROFILE_HALF_LIFE_DAYS = 45;
export const MARKET_SIGNAL_LOOKBACK_DAYS = 180;
export const MARKET_POPULARITY_LOOKBACK_DAYS = 90;
export const MARKET_POPULARITY_HALF_LIFE_DAYS = 45;

/**
 * `signalCount` sums absolute decayed signal weights (want 3, like 1.5, pass 0.7,
 * filter application 1.8). At 6, `preferenceFit` reaches full confidence, so feeds
 * below this threshold use seeded discovery ordering instead of weak personalization.
 */
export const MARKET_RECOMMENDATION_TRAINED_SIGNAL_THRESHOLD = 6;

const DAY_MS = 86_400_000;

export interface PreferenceVote {
  decision: VoteDecision;
  updatedAt: Date;
  make: string;
  model: string;
  engineType: string;
  transmission: string;
  bodyStyle: string | null;
  drivetrain: string | null;
  sellerType: string;
  city: string | null;
  sourceSlug: string;
  priceEur: number;
  year: number;
  mileageKm: number;
  powerKw: number | null;
}

function discoveryScores(candidates: RecommendationCandidate[]): Map<string, number> {
  const makeExposure = new Map<string, number>();
  const bodyExposure = new Map<string, number>();
  for (const candidate of candidates) {
    const make = normalized(candidate.make);
    const body = normalized(candidate.bodyStyle);
    if (make) makeExposure.set(make, (makeExposure.get(make) ?? 0) + candidate.impressions);
    if (body) bodyExposure.set(body, (bodyExposure.get(body) ?? 0) + candidate.impressions);
  }
  const maxMakeExposure = Math.max(1, ...makeExposure.values());
  const maxBodyExposure = Math.max(1, ...bodyExposure.values());
  return new Map(candidates.map((candidate) => {
    const make = normalized(candidate.make);
    const body = normalized(candidate.bodyStyle);
    const makeCoverage = make ? (makeExposure.get(make) ?? 0) / maxMakeExposure : 0.5;
    const bodyCoverage = body ? (bodyExposure.get(body) ?? 0) / maxBodyExposure : 0.5;
    const unseenBoost = candidate.impressions === 0 ? 0.02 : 0;
    const rarityBoost = ((1 - makeCoverage) + (1 - bodyCoverage)) * 0.01;
    return [candidate.id, unseenBoost + rarityBoost];
  }));
}

export interface FilterUsageSignal {
  filters: MarketFilterCriteria;
  appliedAt: Date;
}

export interface RecommendationCandidate extends Omit<PreferenceVote, 'decision' | 'updatedAt'> {
  id: string;
  previousPriceEur: number | null;
  firstSeenAt: Date;
  ssComCreatedAt: Date | null;
  imageCount: number;
  likes: number;
  wants: number;
  impressions: number;
}

export interface RankedCandidate {
  candidate: RecommendationCandidate;
  score: number;
  reasons: string[];
}

const CATEGORY_FIELDS: Array<[keyof PreferenceVote, string]> = [
  ['make', 'make'],
  ['model', 'model'],
  ['engineType', 'engineType'],
  ['transmission', 'transmission'],
  ['bodyStyle', 'bodyStyle'],
  ['drivetrain', 'drivetrain'],
  ['sellerType', 'sellerType'],
  ['city', 'city'],
  ['sourceSlug', 'sourceSlug'],
];

const NUMERIC_FIELDS: Array<[keyof PreferenceVote, string]> = [
  ['priceEur', 'price'],
  ['year', 'year'],
  ['mileageKm', 'mileage'],
  ['powerKw', 'power'],
];

const DECISION_WEIGHT: Record<VoteDecision, number> = {
  want: 3,
  like: 1.5,
  pass: -0.7,
};

function normalized(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const clean = value.trim().toLocaleLowerCase();
  return clean.length > 0 ? clean : null;
}

function decayWeight(at: Date, now: Date, baseWeight: number): number {
  const ageDays = Math.max(0, (now.getTime() - at.getTime()) / DAY_MS);
  return baseWeight * 2 ** (-ageDays / MARKET_PROFILE_HALF_LIFE_DAYS);
}

export function buildMarketRecommendationProfile(
  votes: PreferenceVote[],
  filterSignals: FilterUsageSignal[],
  now: Date = new Date(),
): MarketRecommendationProfile {
  const categoricalScores: Record<string, Record<string, number>> = {};
  const numericSamples: Record<string, Array<{ value: number; weight: number }>> = {};
  const numericRanges: Record<string, Array<{ min?: number; max?: number; weight: number }>> = {};
  let signalCount = 0;

  const addCategory = (feature: string, value: unknown, weight: number) => {
    const key = normalized(value);
    if (!key || weight === 0) return;
    categoricalScores[feature] ??= {};
    categoricalScores[feature][key] = (categoricalScores[feature][key] ?? 0) + weight;
  };
  const addNumericSample = (feature: string, value: unknown, weight: number) => {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || weight === 0) return;
    numericSamples[feature] ??= [];
    numericSamples[feature].push({ value, weight });
  };

  for (const vote of votes) {
    const weight = decayWeight(vote.updatedAt, now, DECISION_WEIGHT[vote.decision]);
    signalCount += Math.abs(weight);
    for (const [field, feature] of CATEGORY_FIELDS) {
      addCategory(feature, vote[field], weight);
    }
    for (const [field, feature] of NUMERIC_FIELDS) {
      addNumericSample(feature, vote[field], weight);
    }
  }

  for (const signal of filterSignals) {
    const weight = decayWeight(signal.appliedAt, now, 1.8);
    const filters = signal.filters;
    signalCount += weight;
    const addSet = (feature: string, values: string[] | undefined) => {
      if (!values?.length) return;
      const eachWeight = weight / Math.sqrt(values.length);
      for (const value of values) addCategory(feature, value, eachWeight);
    };
    addSet('sourceSlug', filters.sources);
    const selectionMakes = (filters.vehicleSelections ?? [])
      .map((selection) => selection.make?.trim())
      .filter((value): value is string => Boolean(value));
    const selectionModels = (filters.vehicleSelections ?? [])
      .map((selection) => selection.model?.trim())
      .filter((value): value is string => Boolean(value));
    addSet('make', [...(filters.makes ?? []), ...selectionMakes]);
    addSet('model', selectionModels);
    addSet('engineType', filters.engineTypes);
    addSet('transmission', filters.transmissions);
    addSet('bodyStyle', filters.bodyStyles);
    addSet('drivetrain', filters.drivetrains);
    addSet('city', filters.cities);
    addSet('sellerType', filters.sellerTypes);
    if (filters.model) addCategory('model', filters.model, weight);

    const addRange = (feature: string, min?: number, max?: number) => {
      if (min === undefined && max === undefined) return;
      numericRanges[feature] ??= [];
      numericRanges[feature].push({ min, max, weight });
    };
    addRange('price', filters.priceMin, filters.priceMax);
    addRange('year', filters.yearMin, filters.yearMax);
    addRange('mileage', filters.mileageMin, filters.mileageMax);
    addRange('power', filters.powerKwMin, filters.powerKwMax);
  }

  return { categoricalScores, numericSamples, numericRanges, signalCount };
}

export function isMarketRecommendationProfileTrained(profile: MarketRecommendationProfile): boolean {
  return Number.isFinite(profile.signalCount) &&
    profile.signalCount >= MARKET_RECOMMENDATION_TRAINED_SIGNAL_THRESHOLD;
}

function createSeededRandom(seed: string): () => number {
  let state = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    state ^= seed.charCodeAt(index);
    state = Math.imul(state, 16777619);
  }
  return () => {
    state = (state + 0x6D2B79F5) | 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function seededShuffle<T>(items: readonly T[], seed: string): T[] {
  const result = [...items];
  const random = createSeededRandom(seed);
  for (let index = result.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    const current = result[index];
    result[index] = result[swapIndex];
    result[swapIndex] = current;
  }
  return result;
}

/**
 * Discovery ordering for users without enough preference signal. It is deterministic
 * for a given feed session seed and round-robins sources so one source cannot dominate.
 */
export function rankRandomizedMarketCandidates(
  candidates: RecommendationCandidate[],
  randomSeed: string,
): RankedCandidate[] {
  if (candidates.length === 0) return [];

  const queues = new Map<string, RecommendationCandidate[]>();
  for (const candidate of candidates) {
    const queue = queues.get(candidate.sourceSlug) ?? [];
    queue.push(candidate);
    queues.set(candidate.sourceSlug, queue);
  }
  const sources = seededShuffle([...queues.keys()].sort(), `${randomSeed}:sources`);
  const shuffledQueues = new Map(
    sources.map((source) => [
      source,
      seededShuffle(queues.get(source) ?? [], `${randomSeed}:source:${source}`),
    ]),
  );
  const offsets = new Map<string, number>();
  const ranked: RankedCandidate[] = [];

  while (ranked.length < candidates.length) {
    let addedThisRound = false;
    for (const source of sources) {
      if (ranked.length >= candidates.length) break;
      const queue = shuffledQueues.get(source) ?? [];
      const offset = offsets.get(source) ?? 0;
      const candidate = queue[offset];
      if (!candidate) continue;
      ranked.push({ candidate, score: 0, reasons: [] });
      offsets.set(source, offset + 1);
      addedThisRound = true;
    }
    if (!addedThisRound) break;
  }

  return ranked;
}

export function rankMarketCandidatesForFeed(
  candidates: RecommendationCandidate[],
  profile: MarketRecommendationProfile,
  randomSeed: string,
  now: Date = new Date(),
  allowExploration = true,
): RankedCandidate[] {
  if (!isMarketRecommendationProfileTrained(profile)) {
    return rankRandomizedMarketCandidates(candidates, randomSeed);
  }
  return rankMarketCandidates(candidates, profile, now, allowExploration);
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

function categoryFit(profile: MarketRecommendationProfile, feature: string, value: unknown): number | null {
  const key = normalized(value);
  const scores = profile.categoricalScores[feature];
  if (!key || !scores) return null;
  const totalMagnitude = Object.values(scores).reduce((sum, score) => sum + Math.abs(score), 0);
  if (totalMagnitude === 0) return null;
  return clamp(0.5 + 0.5 * (scores[key] ?? 0) / (totalMagnitude + 2));
}

function numericFit(profile: MarketRecommendationProfile, feature: string, value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  const fits: Array<{ score: number; weight: number }> = [];
  for (const sample of profile.numericSamples[feature] ?? []) {
    const bandwidth = Math.max(feature === 'year' ? 3 : 1, sample.value * 0.25);
    const similarity = clamp(1 - Math.abs(value - sample.value) / bandwidth);
    fits.push({ score: sample.weight > 0 ? similarity : 1 - similarity, weight: Math.abs(sample.weight) });
  }
  for (const range of profile.numericRanges[feature] ?? []) {
    const width = range.min !== undefined && range.max !== undefined
      ? Math.max(1, range.max - range.min)
      : Math.max(1, (range.min ?? range.max ?? value) * 0.25);
    let score = 1;
    if (range.min !== undefined && value < range.min) score = clamp(1 - (range.min - value) / width);
    if (range.max !== undefined && value > range.max) score = clamp(1 - (value - range.max) / width);
    fits.push({ score, weight: range.weight });
  }
  if (!fits.length) return null;
  const totalWeight = fits.reduce((sum, item) => sum + item.weight, 0);
  return fits.reduce((sum, item) => sum + item.score * item.weight, 0) / totalWeight;
}

function completeness(candidate: RecommendationCandidate): number {
  const fields: boolean[] = [
    candidate.priceEur > 0,
    candidate.year > 0,
    candidate.mileageKm > 0,
    Boolean(candidate.engineType && candidate.engineType !== 'Other'),
    Boolean(candidate.transmission),
    candidate.imageCount > 0,
    Boolean(candidate.city),
    Boolean(candidate.powerKw),
  ];
  return fields.filter(Boolean).length / fields.length;
}

function priceDrop(candidate: RecommendationCandidate): number {
  if (!candidate.previousPriceEur || candidate.previousPriceEur <= candidate.priceEur) return 0;
  return clamp(((candidate.previousPriceEur - candidate.priceEur) / candidate.previousPriceEur) * 5);
}

function freshness(candidate: RecommendationCandidate, now: Date): number {
  const timestamp = candidate.ssComCreatedAt ?? candidate.firstSeenAt;
  const ageDays = Math.max(0, (now.getTime() - timestamp.getTime()) / DAY_MS);
  return 2 ** (-ageDays / 45);
}

function preferenceFit(candidate: RecommendationCandidate, profile: MarketRecommendationProfile): number {
  const scores: number[] = [];
  for (const [field, feature] of CATEGORY_FIELDS) {
    const score = categoryFit(profile, feature, candidate[field]);
    if (score !== null) scores.push(score);
  }
  for (const [field, feature] of NUMERIC_FIELDS) {
    const score = numericFit(profile, feature, candidate[field]);
    if (score !== null) scores.push(score);
  }
  if (!scores.length) return 0.5;
  const confidence = clamp(profile.signalCount / MARKET_RECOMMENDATION_TRAINED_SIGNAL_THRESHOLD);
  const rawFit = scores.reduce((sum, score) => sum + score, 0) / scores.length;
  return 0.5 + (rawFit - 0.5) * confidence;
}

function popularityScores(candidates: RecommendationCandidate[]): Map<string, number> {
  const totalImpressions = candidates.reduce((sum, candidate) => sum + candidate.impressions, 0);
  const totalPositiveActions = candidates.reduce(
    (sum, candidate) =>
      sum + (candidate.impressions > 0 ? candidate.likes + candidate.wants * 2 : 0),
    0,
  );
  const priorStrength = 8;
  const priorRate = clamp(
    (totalPositiveActions + 0.2 * priorStrength) / (totalImpressions + priorStrength),
    0,
    0.6,
  );
  const sourceStats = new Map<string, { impressions: number; actions: number }>();
  for (const candidate of candidates) {
    const stats = sourceStats.get(candidate.sourceSlug) ?? { impressions: 0, actions: 0 };
    stats.impressions += candidate.impressions;
    if (candidate.impressions > 0) stats.actions += candidate.likes + candidate.wants * 2;
    sourceStats.set(candidate.sourceSlug, stats);
  }
  const scores = new Map<string, number>();
  for (const candidate of candidates) {
    const source = sourceStats.get(candidate.sourceSlug);
    const sourceRate = source && source.impressions > 0
      ? clamp((source.actions + priorRate * priorStrength) / (source.impressions + priorStrength), 0, 0.6)
      : priorRate;
    const observedActions = candidate.impressions > 0
      ? candidate.likes + candidate.wants * 2
      : 0;
    const rate = (observedActions + sourceRate * priorStrength)
      / (candidate.impressions + priorStrength);
    scores.set(candidate.id, clamp(rate / 0.6));
  }
  return scores;
}

function reasonsFor(
  candidate: RecommendationCandidate,
  personalFit: number,
  popularity: number,
  freshnessScore: number,
  priceDropScore: number,
): string[] {
  const reasons: string[] = [];
  if (personalFit >= 0.68) reasons.push('preference_match');
  if (popularity >= 0.68 && candidate.impressions >= 5) reasons.push('popular');
  if (freshnessScore >= 0.75) reasons.push('recent');
  if (priceDropScore >= 0.2) reasons.push('price_reduced');
  return reasons.slice(0, 2);
}

export function rankMarketCandidates(
  candidates: RecommendationCandidate[],
  profile: MarketRecommendationProfile,
  now: Date = new Date(),
  allowExploration = true,
): RankedCandidate[] {
  const popularity = popularityScores(candidates);
  const discovery = discoveryScores(candidates);
  const ranked = candidates.map((candidate) => {
    const fit = preferenceFit(candidate, profile);
    const popular = popularity.get(candidate.id) ?? 0.33;
    const recent = freshness(candidate, now);
    const complete = completeness(candidate);
    const drop = priceDrop(candidate);
    return {
      candidate,
      score: fit * 0.5 + popular * 0.15 + recent * 0.2 + complete * 0.1 + drop * 0.05,
      reasons: reasonsFor(candidate, fit, popular, recent, drop),
    };
  });
  ranked.sort((left, right) =>
    right.score - left.score ||
    right.candidate.firstSeenAt.getTime() - left.candidate.firstSeenAt.getTime() ||
    left.candidate.id.localeCompare(right.candidate.id)
  );
  if (!allowExploration || ranked.length < 10) return ranked;

  const explorationCandidates = [...ranked]
    .filter((item) => (discovery.get(item.candidate.id) ?? 0) > 0)
    .sort((left, right) =>
      (discovery.get(right.candidate.id) ?? 0) - (discovery.get(left.candidate.id) ?? 0) ||
      right.score - left.score ||
      left.candidate.id.localeCompare(right.candidate.id)
    );
  const selected = new Set<string>();
  const result: RankedCandidate[] = [];
  let rankedIndex = 0;
  let explorationIndex = 0;
  while (result.length < ranked.length) {
    let next: RankedCandidate | undefined;
    let isExploration = false;
    if ((result.length + 1) % 10 === 0) {
      while (explorationIndex < explorationCandidates.length && !next) {
        const candidate = explorationCandidates[explorationIndex++];
        if (!selected.has(candidate.candidate.id)) {
          next = candidate;
          isExploration = true;
        }
      }
    }
    while (rankedIndex < ranked.length && !next) {
      const candidate = ranked[rankedIndex++];
      if (!selected.has(candidate.candidate.id)) next = candidate;
    }
    if (!next) break;
    selected.add(next.candidate.id);
    result.push(
      isExploration
        ? { ...next, reasons: [...next.reasons.slice(0, 1), 'discovery'] }
        : next,
    );
  }
  return result;
}

export function encodeMarketCursor(cursor: {
  sessionId: string;
  position: number;
}): string {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url');
}

export function decodeMarketCursor(raw: string): {
  sessionId: string;
  position: number;
} | null {
  try {
    const parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Record<string, unknown>;
    if (
      typeof parsed.sessionId !== 'string' ||
      parsed.sessionId.length > 80 ||
      typeof parsed.position !== 'number' ||
      !Number.isInteger(parsed.position) ||
      parsed.position < 0 ||
      parsed.position > 1_000_000
    ) return null;
    return { sessionId: parsed.sessionId, position: parsed.position };
  } catch {
    return null;
  }
}

