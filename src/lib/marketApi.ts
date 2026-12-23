import { authClient } from './auth-client';
import { trackEvent } from './analytics';
import type {
  AdminUserRow,
  CollectorRunInfo,
  CollectorSourceInfo,
  MarketFilterCriteria,
  MarketFilterOptions,
  MarketFilterPreset,
  MarketListing,
  MarketSummaryStats,
  PlanTier,
  SubscriptionSummary,
  VoteDecision,
} from '../types';

export class MarketApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function reqJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new MarketApiError(message, res.status);
  }
  return data as T;
}

export function filtersToQueryString(filters: MarketFilterCriteria): string {
  const params = new URLSearchParams();
  if (filters.query?.trim()) params.set('q', filters.query.trim());
  if (filters.sources?.length) params.set('sources', filters.sources.join(','));
  if (filters.makes?.length) params.set('makes', filters.makes.join(','));
  if (filters.model?.trim()) params.set('model', filters.model.trim());
  const vehicleSelections = (filters.vehicleSelections || [])
    .map((selection) => {
      const make = selection.make?.trim();
      const model = selection.model?.trim();
      return {
        ...(make ? { make } : {}),
        ...(model ? { model } : {}),
      };
    })
    .filter((selection) => selection.make || selection.model);
  if (vehicleSelections.length) {
    params.set('vehicleSelections', JSON.stringify(vehicleSelections));
  }
  if (filters.priceMin !== undefined) params.set('priceMin', String(filters.priceMin));
  if (filters.priceMax !== undefined) params.set('priceMax', String(filters.priceMax));
  if (filters.yearMin !== undefined) params.set('yearMin', String(filters.yearMin));
  if (filters.yearMax !== undefined) params.set('yearMax', String(filters.yearMax));
  if (filters.mileageMin !== undefined) params.set('mileageMin', String(filters.mileageMin));
  if (filters.mileageMax !== undefined) params.set('mileageMax', String(filters.mileageMax));
  if (filters.engineTypes?.length) params.set('engineTypes', filters.engineTypes.join(','));
  if (filters.transmissions?.length) params.set('transmissions', filters.transmissions.join(','));
  if (filters.bodyStyles?.length) params.set('bodyStyles', filters.bodyStyles.join(','));
  if (filters.drivetrains?.length) params.set('drivetrains', filters.drivetrains.join(','));
  if (filters.powerKwMin !== undefined) params.set('powerKwMin', String(filters.powerKwMin));
  if (filters.powerKwMax !== undefined) params.set('powerKwMax', String(filters.powerKwMax));
  if (filters.displacementLMin !== undefined) params.set('displacementLMin', String(filters.displacementLMin));
  if (filters.displacementLMax !== undefined) params.set('displacementLMax', String(filters.displacementLMax));
  if (filters.colors?.length) params.set('colors', filters.colors.join(','));
  if (filters.cities?.length) params.set('cities', filters.cities.join(','));
  if (filters.sellerTypes?.length) params.set('sellerTypes', filters.sellerTypes.join(','));
  if (filters.hasTaValid) params.set('hasTaValid', 'true');
  if (filters.onlyPriceDrops) params.set('onlyPriceDrops', 'true');
  if (filters.hasVin) params.set('hasVin', 'true');
  if (filters.featuresQuery?.trim()) params.set('featuresQuery', filters.featuresQuery.trim());
  if (filters.postedWithinDays !== undefined) params.set('postedWithinDays', String(filters.postedWithinDays));
  return params.toString();
}

export function fetchMarketSummary(): Promise<MarketSummaryStats> {
  return reqJson<MarketSummaryStats>('/api/market/summary', { method: 'GET' });
}

export function fetchMarketFeed(params: {
  cursor?: string;
  limit?: number;
  filters?: MarketFilterCriteria;
}): Promise<{
  items: MarketListing[];
  totalRemaining: number;
  nextCursor: string | null;
  sessionId: string;
  algorithmVersion: string;
}> {
  const qs = filtersToQueryString(params.filters || {});
  const extra = new URLSearchParams(qs);
  if (params.cursor) extra.set('cursor', params.cursor);
  if (params.limit) extra.set('limit', String(params.limit));
  return reqJson(`/api/market/feed?${extra.toString()}`, { method: 'GET' });
}

export function recordMarketFilterUsage(filters: MarketFilterCriteria): Promise<{ recorded: boolean }> {
  return reqJson('/api/market/filter-usage', {
    method: 'POST',
    body: JSON.stringify({ filters }),
  });
}

export function recordMarketImpression(
  sessionId: string,
  listingId: string,
  position: number,
): Promise<{ recorded: boolean }> {
  return reqJson('/api/market/impressions', {
    method: 'POST',
    body: JSON.stringify({ sessionId, listingId, position }),
  });
}

export function fetchMarketCount(
  filters: MarketFilterCriteria
): Promise<{ totalMatches: number; unvotedMatches: number }> {
  return reqJson('/api/market/count', {
    method: 'POST',
    body: JSON.stringify(filters),
  });
}

export function fetchMarketOptions(): Promise<MarketFilterOptions> {
  return reqJson<MarketFilterOptions>('/api/market/options', { method: 'GET' });
}

export function voteMarketListing(id: string, decision: VoteDecision): Promise<{ ok: boolean }> {
  return reqJson(`/api/market/listings/${encodeURIComponent(id)}/vote`, {
    method: 'POST',
    body: JSON.stringify({ decision }),
  });
}

export function removeMarketVote(id: string): Promise<{ ok: boolean }> {
  return reqJson(`/api/market/listings/${encodeURIComponent(id)}/vote`, {
    method: 'DELETE',
  });
}

export function fetchMarketShortlist(): Promise<{
  items: MarketListing[];
  wantCount: number;
  likeCount: number;
}> {
  return reqJson('/api/market/shortlist', { method: 'GET' });
}

export function sendMarketListingToGroup(
  marketListingId: string,
  groupId: string
): Promise<{ ok: boolean; listingId: string; groupId: string }> {
  return reqJson(`/api/market/listings/${encodeURIComponent(marketListingId)}/send-to-group`, {
    method: 'POST',
    body: JSON.stringify({ groupId }),
  });
}

export function fetchFilterPresets(): Promise<{ presets: MarketFilterPreset[] }> {
  return reqJson('/api/market/presets', { method: 'GET' });
}

export function saveFilterPreset(
  name: string,
  filters: MarketFilterCriteria
): Promise<{ preset: MarketFilterPreset }> {
  return reqJson('/api/market/presets', {
    method: 'POST',
    body: JSON.stringify({ name, filters }),
  });
}

export function deleteFilterPreset(id: string): Promise<{ ok: boolean }> {
  return reqJson(`/api/market/presets/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function fetchBillingStatus(): Promise<{ subscription: SubscriptionSummary }> {
  return reqJson('/api/billing/status', { method: 'GET' });
}

export async function startPolarCheckout(slug: 'plus' | 'ultimate'): Promise<void> {
  trackEvent('begin_checkout', {
    currency: 'EUR',
    value: slug === 'ultimate' ? 12 : 5,
    plan: slug,
  });
  const client = authClient as unknown as {
    checkout?: (opts: { slug: string }) => Promise<{ data?: { url?: string }; error?: { message?: string } }>;
  };
  if (typeof client.checkout === 'function') {
    const res = await client.checkout({ slug });
    if (res?.error) {
      throw new Error(res.error.message || 'Unable to start checkout.');
    }
    if (res?.data?.url) {
      window.location.assign(res.data.url);
    }
    return;
  }

  const res = await reqJson<{ url?: string }>('/api/auth/checkout', {
    method: 'POST',
    body: JSON.stringify({ slug, redirect: false }),
  });
  if (res.url) {
    window.location.assign(res.url);
  }
}

export async function openPolarCustomerPortal(): Promise<void> {
  const res = await reqJson<{ url?: string }>('/api/auth/customer/portal', {
    method: 'POST',
    body: JSON.stringify({ redirect: false }),
  });
  if (res.url) {
    window.location.assign(res.url);
  } else {
    throw new Error('Billing portal is unavailable right now.');
  }
}

// Admin APIs
export interface AdminOverviewResponse {
  stats: {
    activeCars: number;
    totalCars: number;
    totalUsers: number;
    intervalHours: number;
    workerOnline: boolean;
    workerHeartbeatAt: string | null;
    nextScheduledRunAt: string | null;
  };
  sources: CollectorSourceInfo[];
  runs: CollectorRunInfo[];
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return reqJson<AdminOverviewResponse>('/api/admin/overview', { method: 'GET' });
}

export function toggleAdminSource(
  slug: string,
  enabled: boolean
): Promise<{ ok: boolean }> {
  return reqJson(`/api/admin/sources/${encodeURIComponent(slug)}`, {
    method: 'PATCH',
    body: JSON.stringify({ enabled }),
  });
}

export function triggerAdminSync(
  sourceSlug = 'all'
): Promise<{ ok: boolean; runId: string; alreadyQueued?: boolean }> {
  return reqJson('/api/admin/sync', {
    method: 'POST',
    body: JSON.stringify({ sourceSlug }),
  });
}

export function fetchAdminUsers(query = ''): Promise<{ users: AdminUserRow[] }> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  return reqJson(`/api/admin/users${qs}`, { method: 'GET' });
}

export function updateAdminUserPlanOverride(
  userId: string,
  adminOverrideTier: PlanTier | null
): Promise<{ ok: boolean }> {
  return reqJson(`/api/admin/users/${encodeURIComponent(userId)}/plan`, {
    method: 'PATCH',
    body: JSON.stringify({ adminOverrideTier }),
  });
}
