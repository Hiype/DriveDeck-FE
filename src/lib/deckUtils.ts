import type {
  AppView,
  CarListing,
  EngineType,
  GroupRole,
  ListingVote,
  TransmissionType,
  VoteDecision,
} from '../types';

export type SortOption =
  | 'votes'
  | 'price-asc'
  | 'price-desc'
  | 'year-desc'
  | 'year-asc'
  | 'mileage-asc'
  | 'newest';

export type VoteFilterOption = 'all' | 'want' | 'like' | 'pass' | 'unvoted';

export interface GroupSwipeHistoryEntry {
  id: number;
  groupId: string;
  listingId: string;
}

export interface ListingFilterCriteria {
  searchQuery?: string;
  transmission?: TransmissionType | 'All';
  engineType?: EngineType | 'All';
  colorFilter?: string;
  voteFilter?: VoteFilterOption;
  minYear?: string;
  maxYear?: string;
  minPrice?: string;
  maxPrice?: string;
  maxMileage?: string;
}

export const VOTE_WEIGHTS: Record<VoteDecision, number> = {
  pass: 0,
  like: 1,
  want: 3,
};

export const DECK_SWIPE_THRESHOLD_X = 104;
export const DECK_SWIPE_THRESHOLD_Y = 112;
export const DECK_SWIPE_MIN_FLING_DISTANCE = 24;
export const DECK_SWIPE_FLING_VELOCITY = 900;

export interface DeckSwipeGesture {
  offsetX: number;
  offsetY: number;
  velocityX: number;
  velocityY: number;
}

export function resolveDeckSwipeDecision({
  offsetX,
  offsetY,
  velocityX,
  velocityY,
}: DeckSwipeGesture): VoteDecision | null {
  const wantByDistance = offsetY < -DECK_SWIPE_THRESHOLD_Y && Math.abs(offsetX) < DECK_SWIPE_THRESHOLD_X;
  const wantByFling = offsetY < -DECK_SWIPE_MIN_FLING_DISTANCE
    && velocityY < -DECK_SWIPE_FLING_VELOCITY
    && Math.abs(velocityY) > Math.abs(velocityX)
    && Math.abs(offsetX) < DECK_SWIPE_THRESHOLD_X;
  const likeByDistance = offsetX > DECK_SWIPE_THRESHOLD_X;
  const likeByFling = offsetX > DECK_SWIPE_MIN_FLING_DISTANCE
    && velocityX > DECK_SWIPE_FLING_VELOCITY
    && Math.abs(velocityX) >= Math.abs(velocityY) * 0.7;
  const passByDistance = offsetX < -DECK_SWIPE_THRESHOLD_X;
  const passByFling = offsetX < -DECK_SWIPE_MIN_FLING_DISTANCE
    && velocityX < -DECK_SWIPE_FLING_VELOCITY
    && Math.abs(velocityX) >= Math.abs(velocityY) * 0.7;

  if (wantByDistance || wantByFling) return 'want';
  if (likeByDistance || likeByFling) return 'like';
  if (passByDistance || passByFling) return 'pass';
  return null;
}

export function getDeckPhotoTapAction(
  relativeX: number,
  imageCount: number,
): 'previous' | 'detail' | 'next' {
  if (imageCount <= 1) return 'detail';
  if (relativeX < 0.3) return 'previous';
  if (relativeX > 0.7) return 'next';
  return 'detail';
}

export function getAdjacentPhotoIndex(
  currentIndex: number,
  direction: 'previous' | 'next',
  imageCount: number
): number {
  const lastIndex = Math.max(0, imageCount - 1);
  const safeIndex = Math.min(Math.max(currentIndex, 0), lastIndex);
  return direction === 'previous'
    ? Math.max(0, safeIndex - 1)
    : Math.min(lastIndex, safeIndex + 1);
}

export function formatPrice(
  price: number,
  currency: string,
  priceOnRequestLabel = 'Price on request'
): string {
  if (!price) return priceOnRequestLabel;
  const normalizedCurrency =
    currency === '€' ? 'EUR' : currency === '$' ? 'USD' : currency === '£' ? 'GBP' : currency;
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: normalizedCurrency.length === 3 ? normalizedCurrency : 'EUR',
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return `${currency} ${price.toLocaleString()}`;
  }
}

export function extractInviteCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';
  try {
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      const u = new URL(trimmed);
      const param = u.searchParams.get('invite');
      if (param) return param.trim();
    }
  } catch {
    // Fall back to raw code
  }
  return trimmed.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function extractSharedUrlFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const direct = params.get('shared_url') || '';
  const text = params.get('shared_text') || '';
  const combined = `${direct} ${text}`.trim();
  const match = combined.match(/https?:\/\/[^\s]+/i);
  return match ? match[0] : '';
}

export function computeVoteDelta(
  decision: VoteDecision,
  previousDecision?: VoteDecision
): {
  newWeight: number;
  deltaScore: number;
  deltaWant: number;
  deltaLike: number;
  deltaPass: number;
} {
  const newWeight = VOTE_WEIGHTS[decision];
  const prevWeight = previousDecision ? VOTE_WEIGHTS[previousDecision] : 0;

  return {
    newWeight,
    deltaScore: newWeight - prevWeight,
    deltaWant: (decision === 'want' ? 1 : 0) - (previousDecision === 'want' ? 1 : 0),
    deltaLike: (decision === 'like' ? 1 : 0) - (previousDecision === 'like' ? 1 : 0),
    deltaPass: (decision === 'pass' ? 1 : 0) - (previousDecision === 'pass' ? 1 : 0),
  };
}

export function computeUndoVoteDelta(previousDecision: VoteDecision): {
  deltaScore: number;
  deltaWant: number;
  deltaLike: number;
  deltaPass: number;
} {
  const weight = VOTE_WEIGHTS[previousDecision];
  return {
    deltaScore: weight ? -weight : 0,
    deltaWant: previousDecision === 'want' ? -1 : 0,
    deltaLike: previousDecision === 'like' ? -1 : 0,
    deltaPass: previousDecision === 'pass' ? -1 : 0,
  };
}

export function getGroupSwipeHistoryIds(
  history: GroupSwipeHistoryEntry[],
  groupId: string
): string[] {
  return history.filter((entry) => entry.groupId === groupId).map((entry) => entry.listingId);
}

export function findLastGroupSwipeHistoryEntry(
  history: GroupSwipeHistoryEntry[],
  groupId: string,
  listingId: string
): GroupSwipeHistoryEntry | undefined {
  for (let index = history.length - 1; index >= 0; index--) {
    const entry = history[index];
    if (entry.groupId === groupId && entry.listingId === listingId) return entry;
  }
  return undefined;
}

function getCreatedAtTimestamp(createdAt: unknown): number {
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'number') return createdAt;
  if (typeof createdAt === 'string') {
    const timestamp = Date.parse(createdAt);
    return Number.isNaN(timestamp) ? 0 : timestamp;
  }
  if (typeof createdAt === 'object' && createdAt !== null) {
    const seconds = (createdAt as { seconds?: unknown }).seconds;
    if (typeof seconds === 'number') return seconds * 1000;
  }
  return 0;
}

export function filterAndSortListings(
  listings: CarListing[],
  votesByListing: Record<string, ListingVote>,
  criteria: ListingFilterCriteria,
  sortBy: SortOption
): CarListing[] {
  const q = (criteria.searchQuery || '').trim().toLowerCase();
  const transmission = criteria.transmission || 'All';
  const engineType = criteria.engineType || 'All';
  const colorFilter = criteria.colorFilter || 'All';
  const voteFilter = criteria.voteFilter || 'all';
  const yMin = criteria.minYear ? Number(criteria.minYear) : null;
  const yMax = criteria.maxYear ? Number(criteria.maxYear) : null;
  const pMin = criteria.minPrice ? Number(criteria.minPrice) : null;
  const pMax = criteria.maxPrice ? Number(criteria.maxPrice) : null;
  const mMax = criteria.maxMileage ? Number(criteria.maxMileage) : null;

  const filtered = listings.filter((car) => {
    if (q) {
      const featureText = car.categorizedFeatures
        .flatMap((g) => g.items)
        .join(' ')
        .toLowerCase();
      const haystack = `${car.title} ${car.make} ${car.model} ${car.color} ${car.engineType} ${car.description} ${featureText}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    if (transmission !== 'All' && car.transmission !== transmission) return false;
    if (engineType !== 'All' && car.engineType !== engineType) return false;
    if (colorFilter !== 'All' && car.color !== colorFilter) return false;

    const myDecision = votesByListing[car.id]?.decision;
    if (voteFilter === 'want' && myDecision !== 'want') return false;
    if (voteFilter === 'like' && myDecision !== 'like') return false;
    if (voteFilter === 'pass' && myDecision !== 'pass') return false;
    if (voteFilter === 'unvoted' && myDecision) return false;

    if (yMin !== null && Number.isFinite(yMin) && car.year < yMin) return false;
    if (yMax !== null && Number.isFinite(yMax) && car.year > yMax) return false;
    if (pMin !== null && Number.isFinite(pMin) && car.price < pMin) return false;
    if (pMax !== null && Number.isFinite(pMax) && car.price > pMax) return false;
    if (mMax !== null && Number.isFinite(mMax) && car.mileageKm > mMax) return false;

    return true;
  });

  return [...filtered].sort((a, b) => {
    const aWant = votesByListing[a.id]?.decision === 'want' ? 1 : 0;
    const bWant = votesByListing[b.id]?.decision === 'want' ? 1 : 0;
    if (aWant !== bWant) return bWant - aWant;

    switch (sortBy) {
      case 'price-asc':
        return a.price - b.price;
      case 'price-desc':
        return b.price - a.price;
      case 'year-desc':
        return b.year - a.year;
      case 'year-asc':
        return a.year - b.year;
      case 'mileage-asc':
        return a.mileageKm - b.mileageKm;
      case 'newest':
        return getCreatedAtTimestamp(b.createdAt) - getCreatedAtTimestamp(a.createdAt);
      case 'votes':
      default:
        if (b.voteScore !== a.voteScore) return b.voteScore - a.voteScore;
        return b.wantCount - a.wantCount;
    }
  });
}

export function sortLeaderboard(
  listings: CarListing[],
  votesByListing: Record<string, ListingVote>,
  optimisticVotes: Record<string, VoteDecision> = {},
  limitCount = 5
): CarListing[] {
  return [...listings]
    .sort((a, b) => {
      const aWant = (optimisticVotes[a.id] ?? votesByListing[a.id]?.decision) === 'want' ? 1 : 0;
      const bWant = (optimisticVotes[b.id] ?? votesByListing[b.id]?.decision) === 'want' ? 1 : 0;
      if (aWant !== bWant) return bWant - aWant;
      if (b.voteScore !== a.voteScore) return b.voteScore - a.voteScore;
      return b.wantCount - a.wantCount;
    })
    .slice(0, limitCount);
}

export function resolveGroupAdminStatus(
  groupMemberRole?: GroupRole | null,
  membershipRole?: GroupRole | null
): boolean {
  return (groupMemberRole ?? membershipRole) === 'admin';
}

export function resolveAllowedAppView(
  requestedView: AppView,
  isGroupAdmin: boolean,
  isSiteAdmin = false
): AppView {
  if (requestedView === 'listings' && !isGroupAdmin) {
    return 'swipe';
  }
  if (requestedView === 'admin' && !isSiteAdmin) {
    return 'swipe';
  }
  return requestedView;
}
