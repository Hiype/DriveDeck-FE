'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useTransform } from 'motion/react';
import {
  ArrowUpRight,
  Car,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Globe,
  Heart,
  Loader2,
  MapPin,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  GroupMembership,
  MarketFilterCriteria,
  MarketFilterOptions,
  MarketFilterPreset,
  MarketListing,
  MarketSummaryStats,
  SubscriptionSummary,
  VoteDecision,
} from '../types';
import {
  deleteFilterPreset,
  fetchFilterPresets,
  fetchMarketCount,
  fetchMarketFeed,
  fetchMarketOptions,
  fetchMarketShortlist,
  fetchMarketSummary,
  recordMarketFilterUsage,
  recordMarketImpression,
  removeMarketVote,
  saveFilterPreset,
  sendMarketListingToGroup,
  startPolarCheckout,
  voteMarketListing,
} from '../lib/marketApi';
import { trackEvent } from '../lib/analytics';
import {
  DECK_SWIPE_MIN_FLING_DISTANCE,
  DECK_SWIPE_THRESHOLD_X,
  DECK_SWIPE_THRESHOLD_Y,
  getAdjacentPhotoIndex,
  getDeckPhotoTapAction,
  resolveDeckSwipeDecision,
} from '../lib/deckUtils';
import { triggerPhotoHaptic } from '../lib/haptics';
import {
  appendMarketSwipeHistoryEntry,
  popMarketSwipeHistoryEntry,
  removeMarketFeedItem,
  removeMarketSwipeHistoryEntry,
  restoreMarketFeedItem,
  restoreMarketSwipeHistoryEntry,
  type MarketSwipeHistoryEntry,
} from '../lib/marketSwipeUtils';
import { CarImage } from './CarImage';
import { DeckPhoto } from './DeckPhoto';
import { useDeckImagePreload } from './useDeckImagePreload';
import { useI18n } from '../i18n';
import { PriceChangeGraph } from './PriceChangeGraph';
import { AllCarsPaywall } from './AllCarsPaywall';
import { AllCarsFilterDrawer } from './AllCarsFilterDrawer';

interface AllCarsViewProps {
  subscription: SubscriptionSummary | null;
  memberships: GroupMembership[];
  onNotify: (message: string) => void;
  onGroupListingAdded?: (groupId: string) => void;
}

function formatPriceEur(price: number): string {
  if (!price || price <= 0) return 'Price on request';
  return `€${Math.round(price).toLocaleString('en-US')}`;
}

function formatMileage(km: number): string {
  if (!km || km <= 0) return '—';
  return `${Math.round(km).toLocaleString('en-US')} km`;
}

function recommendationReasonLabel(reason: string): string {
  switch (reason) {
    case 'preference_match':
      return 'Matches your preferences';
    case 'popular':
      return 'Popular with drivers';
    case 'recent':
      return 'Recently listed';
    case 'price_reduced':
      return 'Price reduced';
    case 'discovery':
      return 'For variety';
    default:
      return '';
  }
}

function countActiveFilters(filters: MarketFilterCriteria): number {
  let total = 0;
  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === '' || value === false) continue;
    if (Array.isArray(value) && value.length === 0) continue;
    total += 1;
  }
  return total;
}

export const AllCarsView: React.FC<AllCarsViewProps> = ({
  subscription,
  memberships,
  onNotify,
  onGroupListingAdded,
}) => {
  const paywallEnabled = subscription?.paywallEnabled ?? false;
  const effectiveTier = subscription?.effectiveTier ?? (paywallEnabled ? 'free' : 'ultimate');
  const hasPlus = !paywallEnabled || effectiveTier === 'plus' || effectiveTier === 'ultimate';
  const hasUltimate = !paywallEnabled || effectiveTier === 'ultimate';

  const [tab, setTab] = useState<'swipe' | 'liked'>('swipe');
  const [pageVisible, setPageVisible] = useState(true);
  const [summary, setSummary] = useState<MarketSummaryStats | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  // Feed state
  const [feedItems, setFeedItems] = useState<MarketListing[]>([]);
  const [totalRemaining, setTotalRemaining] = useState(0);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [feedSessionId, setFeedSessionId] = useState<string | null>(null);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [marketSwipeHistory, setMarketSwipeHistory] = useState<
    MarketSwipeHistoryEntry<MarketListing>[]
  >([]);
  const [undoingMarketVote, setUndoingMarketVote] = useState(false);
  const [photoIndex, setPhotoIndex] = useState(0);

  // Liked / Shortlist state
  const [shortlist, setShortlist] = useState<MarketListing[]>([]);
  const [loadingShortlist, setLoadingShortlist] = useState(false);

  // Detail & send-to-group modals
  const [detailCar, setDetailCar] = useState<MarketListing | null>(null);
  const [detailStats, setDetailStats] = useState<{
    ssComCreatedAt: string | null;
    uniqueViews: number;
    totalViews: number;
    likeCount: number;
    wantCount: number;
  } | null>(null);
  const [detailPriceHistory, setDetailPriceHistory] = useState<{
    priceEur: number;
    recordedAt: string;
  }[]>([]);
  const [sendCar, setSendCar] = useState<MarketListing | null>(null);
  const [sendingGroupId, setSendingGroupId] = useState<string | null>(null);

  // Ultimate filters
  const [filters, setFilters] = useState<MarketFilterCriteria>({});
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [filterOptions, setFilterOptions] = useState<MarketFilterOptions | null>(null);
  const [presets, setPresets] = useState<MarketFilterPreset[]>([]);
  const [liveCount, setLiveCount] = useState<number | null>(null);
  const [counting, setCounting] = useState(false);
  const [upgradingUltimate, setUpgradingUltimate] = useState(false);

  const countTimerRef = useRef<number | null>(null);
  const feedGenerationRef = useRef(0);
  const marketSwipeHistoryIdRef = useRef(0);
  const marketUndoInFlightRef = useRef(false);
  const lastSwiped = marketSwipeHistory[marketSwipeHistory.length - 1] ?? null;
  const activeFilterCount = useMemo(() => countActiveFilters(filters), [filters]);

  useEffect(() => {
    const updateVisibility = () => setPageVisible(document.visibilityState === 'visible');
    updateVisibility();
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  // Load summary stats (public aggregate count only)
  useEffect(() => {
    let active = true;
    setLoadingSummary(true);
    fetchMarketSummary()
      .then((data) => {
        if (active) setSummary(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Enrich the opened detail with price history + stats, and count a description view.
  useEffect(() => {
    let cancelled = false;
    async function loadDetailData() {
      if (!detailCar) {
        setDetailStats(null);
        setDetailPriceHistory([]);
        return;
      }
      setDetailStats(null);
      setDetailPriceHistory([]);
      try {
        const base = `/api/market/listings/${encodeURIComponent(detailCar.id)}`;
        const [statsRes, histRes] = await Promise.all([
          fetch(`${base}/stats`),
          fetch(`${base}/price-history`),
        ]);
        if (cancelled) return;
        const statsJson = await statsRes.json();
        const histJson = await histRes.json();
        if (statsJson.ok) setDetailStats(statsJson);
        if (histJson.ok) setDetailPriceHistory(histJson.points ?? []);
      } catch {
        // Non-fatal.
      }
      try {
        await fetch('/api/market/listings/view', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            viewType: 'description',
            listingId: detailCar.id,
            listingType: 'market',
          }),
        });
      } catch {
        // Non-fatal.
      }
    }
    loadDetailData();
    return () => {
      cancelled = true;
    };
  }, [detailCar]);

  async function recordDetailNextImage() {
    if (!detailCar) return;
    try {
      await fetch('/api/market/listings/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewType: 'next_image',
          listingId: detailCar.id,
          listingType: 'market',
        }),
      });
    } catch {
      // Non-fatal.
    }
  }

  const loadFeed = useCallback(
    async (cursor?: string, append = false) => {
      if (!hasPlus) return;
      const generation = append ? feedGenerationRef.current : ++feedGenerationRef.current;
      if (append) setLoadingMore(true);
      else setLoadingFeed(true);

      try {
        const res = await fetchMarketFeed({
          cursor,
          limit: 30,
          filters: hasUltimate ? filters : {},
        });
        if (generation !== feedGenerationRef.current) return;
        setFeedItems((prev) => (append ? [...prev, ...res.items] : res.items));
        setTotalRemaining(res.totalRemaining);
        setNextCursor(res.nextCursor);
        setFeedSessionId(res.sessionId);
        if (!append) setPhotoIndex(0);
      } catch (err) {
        if (generation === feedGenerationRef.current) {
          onNotify(err instanceof Error ? err.message : 'Unable to load cars right now.');
        }
      } finally {
        if (generation === feedGenerationRef.current) {
          setLoadingFeed(false);
          setLoadingMore(false);
        }
      }
    },
    [filters, hasPlus, hasUltimate, onNotify]
  );

  const loadShortlist = useCallback(async () => {
    if (!hasPlus) return;
    setLoadingShortlist(true);
    try {
      const res = await fetchMarketShortlist();
      setShortlist(res.items);
    } catch {
      // ignore transient errors
    } finally {
      setLoadingShortlist(false);
    }
  }, [hasPlus]);

  useEffect(() => {
    if (!hasPlus) return;
    void loadFeed(undefined, false);
  }, [hasPlus, loadFeed]);

  useEffect(() => {
    setMarketSwipeHistory([]);
  }, [filters]);

  useEffect(() => {
    if (!hasPlus) return;
    void loadShortlist();
  }, [hasPlus, loadShortlist]);

  // Load Ultimate filter options & presets
  useEffect(() => {
    if (!hasUltimate) return;
    fetchMarketOptions()
      .then((opts) => setFilterOptions(opts))
      .catch(() => {});
    fetchFilterPresets()
      .then((res) => setPresets(res.presets))
      .catch(() => {});
  }, [hasUltimate]);

  // Live debounced match count while filter drawer is open
  useEffect(() => {
    if (!hasUltimate || !filterDrawerOpen) return;
    if (countTimerRef.current) window.clearTimeout(countTimerRef.current);
    setCounting(true);
    countTimerRef.current = window.setTimeout(() => {
      fetchMarketCount(filters)
        .then((res) => setLiveCount(res.unvotedMatches))
        .catch(() => {})
        .finally(() => setCounting(false));
    }, 280);
    return () => {
      if (countTimerRef.current) window.clearTimeout(countTimerRef.current);
    };
  }, [filters, filterDrawerOpen, hasUltimate]);

  const currentCard = feedItems[0] ?? null;
  const visibleCards = useMemo(() => feedItems.slice(0, 3), [feedItems]);
  const preloadCards = useMemo(
    () => feedItems.slice(0, 6).map(({ id, images }) => ({ id, images })),
    [feedItems]
  );
  const recentPreloadCards = useMemo(
    () => marketSwipeHistory
      .slice(-2)
      .reverse()
      .map(({ item }) => ({ id: item.id, images: item.images })),
    [marketSwipeHistory]
  );

  useDeckImagePreload({
    cards: preloadCards,
    recentCards: recentPreloadCards,
    activePhotoIdx: photoIndex,
    enabled: pageVisible && tab === 'swipe' && hasPlus,
  });

  useEffect(() => {
    if (!pageVisible || tab !== 'swipe' || !currentCard || !feedSessionId) return;
    void recordMarketImpression(
      feedSessionId,
      currentCard.id,
      currentCard.recommendationPosition ?? 0,
    ).catch((error) => console.error('Could not record market card impression.', error));
  }, [currentCard?.id, currentCard?.recommendationPosition, feedSessionId, pageVisible, tab]);

  // Prefetch next batch when deck runs low
  useEffect(() => {
    if (hasPlus && feedItems.length <= 5 && nextCursor !== null && !loadingMore && !loadingFeed) {
      void loadFeed(nextCursor, true);
    }
  }, [feedItems.length, hasPlus, loadFeed, loadingFeed, loadingMore, nextCursor]);

  const handleVote = useCallback(
    async (item: MarketListing, decision: VoteDecision) => {
      if (marketUndoInFlightRef.current) return;
      const historyEntry: MarketSwipeHistoryEntry<MarketListing> = {
        id: ++marketSwipeHistoryIdRef.current,
        item,
        decision,
      };
      setFeedItems((prev) => removeMarketFeedItem(prev, item.id));
      setTotalRemaining((prev) => Math.max(0, prev - 1));
      setMarketSwipeHistory((prev) => appendMarketSwipeHistoryEntry(prev, historyEntry));
      setPhotoIndex(0);
      trackEvent('car_vote', { decision, context: 'all_cars' });

      if (decision === 'want' || decision === 'like') {
        setShortlist((prev) => {
          const rest = prev.filter((c) => c.id !== item.id);
          const updated: MarketListing = {
            ...item,
            userDecision: decision,
            userVotedAt: new Date().toISOString(),
          };
          const next = [updated, ...rest];
          next.sort((a, b) => {
            if (a.userDecision === b.userDecision) {
              return (b.userVotedAt || '').localeCompare(a.userVotedAt || '');
            }
            return a.userDecision === 'want' ? -1 : 1;
          });
          return next;
        });
      } else {
        setShortlist((prev) => prev.filter((c) => c.id !== item.id));
      }

      try {
        await voteMarketListing(item.id, decision);
      } catch (err) {
        setMarketSwipeHistory((prev) => removeMarketSwipeHistoryEntry(prev, historyEntry.id));
        onNotify(err instanceof Error ? err.message : 'Could not save your pick.');
        void loadFeed(undefined, false);
        void loadShortlist();
      }
    },
    [loadFeed, loadShortlist, onNotify]
  );

  const handleUndo = useCallback(async () => {
    if (!lastSwiped || marketUndoInFlightRef.current) return;
    const popped = popMarketSwipeHistoryEntry(marketSwipeHistory);
    if (!popped.entry) return;
    const entry = popped.entry;
    marketUndoInFlightRef.current = true;
    setUndoingMarketVote(true);
    const { item } = entry;
    setMarketSwipeHistory(popped.history);
    setPhotoIndex(0);
    try {
      await removeMarketVote(item.id);
      setFeedItems((prev) => restoreMarketFeedItem(prev, item));
      setTotalRemaining((prev) => prev + 1);
      void loadShortlist();
    } catch (err) {
      setMarketSwipeHistory((prev) => restoreMarketSwipeHistoryEntry(prev, entry));
      onNotify(err instanceof Error ? err.message : 'Could not undo your last swipe.');
      void loadFeed(undefined, false);
      void loadShortlist();
    } finally {
      marketUndoInFlightRef.current = false;
      setUndoingMarketVote(false);
    }
  }, [lastSwiped, loadFeed, loadShortlist, marketSwipeHistory, onNotify]);

  const handleReplayFeed = useCallback(() => {
    setMarketSwipeHistory([]);
    void loadFeed(undefined, false);
  }, [loadFeed]);

  const handleRemoveShortlist = async (item: MarketListing) => {
    setShortlist((prev) => prev.filter((c) => c.id !== item.id));
    try {
      await removeMarketVote(item.id);
      onNotify('Removed from Liked cars.');
    } catch {
      void loadShortlist();
    }
  };

  const handleTogglePriority = async (item: MarketListing) => {
    const nextDecision: VoteDecision = item.userDecision === 'want' ? 'like' : 'want';
    setShortlist((prev) => {
      const updated = prev.map((c) =>
        c.id === item.id
          ? { ...c, userDecision: nextDecision, userVotedAt: new Date().toISOString() }
          : c
      );
      updated.sort((a, b) => {
        if (a.userDecision === b.userDecision) {
          return (b.userVotedAt || '').localeCompare(a.userVotedAt || '');
        }
        return a.userDecision === 'want' ? -1 : 1;
      });
      return updated;
    });
    try {
      await voteMarketListing(item.id, nextDecision);
    } catch {
      void loadShortlist();
    }
  };

  const handleSendToGroup = async (groupId: string) => {
    if (!sendCar) return;
    if (sendCar.isActive === false) {
      onNotify('This listing is sold or removed and can no longer be sent to a group.');
      return;
    }
    setSendingGroupId(groupId);
    try {
      await sendMarketListingToGroup(sendCar.id, groupId);
      const targetName = memberships.find((m) => m.groupId === groupId)?.groupName || 'your group';
      trackEvent('send_to_group');
      onNotify(`Sent ${sendCar.title} to ${targetName}.`);
      setSendCar(null);
      onGroupListingAdded?.(groupId);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not send car to group.');
    } finally {
      setSendingGroupId(null);
    }
  };

  const handleUpgradeUltimate = async () => {
    setUpgradingUltimate(true);
    try {
      await startPolarCheckout('ultimate');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Checkout is unavailable right now.');
    } finally {
      setUpgradingUltimate(false);
    }
  };

  // Free tier when paywall is enabled -> jargon-free paywall with live available car count
  if (paywallEnabled && !hasPlus) {
    return (
      <AllCarsPaywall
        summary={summary}
        subscription={subscription}
        loadingSummary={loadingSummary}
      />
    );
  }

  const wantCars = shortlist.filter((c) => c.userDecision === 'want');
  const likeCars = shortlist.filter((c) => c.userDecision === 'like');

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          <Globe className="w-5 h-5 text-[#8B95A5] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-semibold text-[#F4F5F7] truncate">All cars</h1>
              <span className="text-xs text-[#8B95A5] shrink-0">Latvia</span>
            </div>
            <p className="text-xs text-[#8B95A5] tabular-nums">
              {totalRemaining.toLocaleString('en-US')} cars waiting to swipe
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Segmented Swipe / Liked toggle */}
          <div className="inline-flex rounded-xl bg-[#12161E] border border-white/[0.08] p-1">
            <button
              type="button"
              onClick={() => setTab('swipe')}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                tab === 'swipe'
                  ? 'bg-sky-400 text-[#07131D]'
                  : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
              }`}
            >
              Swipe
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('liked');
                void loadShortlist();
              }}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 tabular-nums ${
                tab === 'liked'
                  ? 'bg-sky-400 text-[#07131D]'
                  : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
              }`}
            >
              <span>Liked</span>
              {shortlist.length > 0 && <span>({shortlist.length})</span>}
            </button>
          </div>

          {hasUltimate ? (
            <button
              type="button"
              onClick={() => setFilterDrawerOpen(true)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#12161E] hover:bg-[#19202B] border border-sky-400/30 text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-2 transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4 text-sky-300" />
              <span>Filters</span>
              {activeFilterCount > 0 && (
                <span className="text-sky-300 font-mono tabular-nums">({activeFilterCount})</span>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={upgradingUltimate}
              onClick={() => void handleUpgradeUltimate()}
              className="min-h-[42px] px-3.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
            >
              {upgradingUltimate ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">Filter every detail · €12/mo</span>
              <span className="sm:hidden">Ultimate</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      {tab === 'swipe' ? (
        loadingFeed ? (
          <div className="py-24 flex flex-col items-center justify-center gap-3 text-[#9AA3B2]">
            <Loader2 className="w-7 h-7 text-sky-300 animate-spin" />
            <p className="text-sm">Loading cars across Latvia...</p>
          </div>
        ) : !currentCard ? (
          <div className="max-w-md mx-auto py-16 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-center text-sky-300 mx-auto">
              <Car className="w-7 h-7" />
            </div>
            <h2 className="font-[var(--font-display)] text-xl font-bold text-[#F4F5F7]">
              You&apos;re all caught up
            </h2>
            <p className="text-sm text-[#A1A8B3]">
              {activeFilterCount > 0
                ? 'No more cars match your current filters. Adjust your filters to see more.'
                : 'New cars arrive every 12 hours. Check your Liked list to compare your top picks.'}
            </p>
            <div className="flex flex-wrap justify-center gap-2.5 pt-1">
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFilters({})}
                  className="min-h-[42px] px-4 rounded-xl bg-sky-400 text-[#07131D] text-xs font-bold"
                >
                  Clear filters
                </button>
              )}
              <button
                type="button"
                onClick={() => setTab('liked')}
                className="min-h-[42px] px-4 rounded-xl bg-[#141922] border border-white/[0.1] text-[#F4F5F7] text-xs font-semibold"
              >
                Open Liked ({shortlist.length})
              </button>
              <button
                type="button"
                onClick={handleReplayFeed}
                disabled={loadingFeed || undoingMarketVote}
                className="min-h-[42px] px-4 rounded-xl bg-[#141922] border border-white/[0.1] text-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Replay
              </button>
            </div>
          </div>
        ) : (
          <div className="max-w-md mx-auto space-y-4">
            {currentCard.recommendationReasons?.length ? (
              <div className="flex flex-wrap gap-2">
                {currentCard.recommendationReasons.map((reason) => {
                  const label = recommendationReasonLabel(reason);
                  return label ? (
                    <span
                      key={reason}
                      className="rounded-full border border-sky-300/20 bg-sky-300/10 px-2.5 py-1 text-[11px] font-medium text-sky-100"
                    >
                      {label}
                    </span>
                  ) : null;
                })}
              </div>
            ) : null}
            <div className="relative h-[500px] sm:h-[540px]">
              {visibleCards.slice(1).reverse().map((item) => {
                const stackIndex = visibleCards.findIndex((card) => card.id === item.id);
                return (
                  <MarketSwipeCard
                    key={item.id}
                    item={item}
                    stackIndex={stackIndex}
                    interactive={false}
                    photoIndex={0}
                    onChangePhoto={() => {}}
                    onVote={() => {}}
                    onOpenDetail={() => {}}
                  />
                );
              })}
              <MarketSwipeCard
                key={currentCard.id}
                item={currentCard}
                stackIndex={0}
                interactive
                photoIndex={photoIndex}
                onChangePhoto={setPhotoIndex}
                onVote={(decision) => void handleVote(currentCard, decision)}
                onOpenDetail={() => setDetailCar(currentCard)}
              />
            </div>

            {/* Primary decision buttons */}
            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                aria-label="Pass"
                onClick={() => void handleVote(currentCard, 'pass')}
                className="w-15 h-15 rounded-full bg-[#151A24] hover:bg-rose-500/20 border border-white/[0.1] hover:border-rose-400/50 text-rose-300 flex items-center justify-center transition-colors"
              >
                <X className="w-7 h-7" />
              </button>

              <button
                type="button"
                aria-label="Want (Top priority)"
                onClick={() => void handleVote(currentCard, 'want')}
                className="w-14 h-14 rounded-full bg-amber-400 hover:bg-amber-300 text-[#0B0D11] flex items-center justify-center shadow-lg shadow-amber-500/20 transition-colors"
              >
                <Star className="w-6 h-6 fill-current" />
              </button>

              <button
                type="button"
                aria-label="Like"
                onClick={() => void handleVote(currentCard, 'like')}
                className="w-15 h-15 rounded-full bg-[#151A24] hover:bg-sky-500/20 border border-white/[0.1] hover:border-sky-400/50 text-sky-300 flex items-center justify-center transition-colors"
              >
                <Heart className="w-7 h-7" />
              </button>
            </div>

            {lastSwiped && (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => void handleUndo()}
                  disabled={undoingMarketVote}
                  className="min-h-[34px] px-3 rounded-lg text-xs text-[#9AA3B2] hover:text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Undo last swipe</span>
                </button>
              </div>
            )}
          </div>
        )
      ) : (
        /* Liked / Shortlist section — Want (middle-button) cars strictly pinned at top */
        <div className="space-y-8">
          {loadingShortlist ? (
            <div className="py-16 flex justify-center">
              <Loader2 className="w-6 h-6 text-sky-300 animate-spin" />
            </div>
          ) : shortlist.length === 0 ? (
            <div className="py-16 text-center space-y-3">
              <Heart className="w-10 h-10 text-sky-300/60 mx-auto" />
              <h2 className="font-[var(--font-display)] text-lg font-semibold text-[#F4F5F7]">
                No saved cars yet
              </h2>
              <p className="text-sm text-[#9AA3B2]">
                Swipe Like to save cars here, or hit the Star button to pin your favorites on top.
              </p>
            </div>
          ) : (
            <>
              {wantCars.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-400">
                    <Star className="w-4 h-4 fill-current" />
                    <span>Top Priority · Want ({wantCars.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {wantCars.map((car) => (
                      <ShortlistCard
                        key={car.id}
                        car={car}
                        onOpenDetail={() => setDetailCar(car)}
                        onTogglePriority={() => void handleTogglePriority(car)}
                        onRemove={() => void handleRemoveShortlist(car)}
                        onSend={() => setSendCar(car)}
                        hasGroups={memberships.length > 0}
                      />
                    ))}
                  </div>
                </section>
              )}

              {likeCars.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sky-300">
                    <Heart className="w-4 h-4" />
                    <span>Liked ({likeCars.length})</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {likeCars.map((car) => (
                      <ShortlistCard
                        key={car.id}
                        car={car}
                        onOpenDetail={() => setDetailCar(car)}
                        onTogglePriority={() => void handleTogglePriority(car)}
                        onRemove={() => void handleRemoveShortlist(car)}
                        onSend={() => setSendCar(car)}
                        hasGroups={memberships.length > 0}
                      />
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* Ultimate Filter Drawer */}
      {hasUltimate && (
        <AllCarsFilterDrawer
          open={filterDrawerOpen}
          onClose={() => {
            setFilterDrawerOpen(false);
            if (activeFilterCount > 0) {
              void recordMarketFilterUsage(filters).catch((error) =>
                console.error('Could not record market filter usage.', error),
              );
            }
            if (activeFilterCount > 0) {
              trackEvent('market_filter_applied', { filter_count: activeFilterCount });
            }
          }}
          filters={filters}
          onChangeFilters={setFilters}
          onResetFilters={() => setFilters({})}
          options={filterOptions}
          liveCount={liveCount}
          counting={counting}
          presets={presets}
          onSavePreset={async (name) => {
            const res = await saveFilterPreset(name, filters);
            setPresets((prev) => [res.preset, ...prev]);
            onNotify(`Saved search "${name}".`);
          }}
          onDeletePreset={async (id) => {
            await deleteFilterPreset(id);
            setPresets((prev) => prev.filter((p) => p.id !== id));
          }}
        />
      )}

      {/* Car Detail Modal */}
      {detailCar && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
          {(() => {
            const detailInactive = detailCar.isActive === false;
            return (
          <div className={`w-full max-w-2xl max-h-[90dvh] bg-[#10141C] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl overflow-hidden flex flex-col pb-safe sm:pb-0 ${detailInactive ? 'opacity-80' : ''}`}>
            <div className="relative h-64 sm:h-72 bg-[#0B0D11] shrink-0">
              <CarImage
                src={detailCar.images[0]}
                alt={detailCar.title}
                className={`w-full h-full object-cover ${detailInactive ? 'grayscale' : ''}`}
                eager
              />
              {detailInactive && (
                <span className="absolute top-3 left-3 text-xs font-semibold text-rose-200 bg-rose-950/90 border border-rose-500/30 px-2.5 py-1 rounded-lg">
                  Sold / removed
                </span>
              )}
              <button
                type="button"
                onClick={() => setDetailCar(null)}
                aria-label="Close details"
                className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/65 text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto overscroll-contain space-y-4 flex-1">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-[var(--font-display)] text-xl font-bold text-[#F4F5F7]">
                    {detailCar.title}
                  </h2>
                  <p className="text-xs text-sky-300 mt-0.5">
                    {detailCar.sourceName}
                    {detailCar.city ? ` · ${detailCar.city}` : ''}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-[var(--font-display)] text-xl font-bold text-[#F4F5F7] tabular-nums">
                    {formatPriceEur(detailCar.priceEur)}
                  </div>
                  {detailCar.previousPriceEur && detailCar.previousPriceEur > detailCar.priceEur && (
                    <div className="text-xs text-emerald-400 tabular-nums line-through">
                      {formatPriceEur(detailCar.previousPriceEur)}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <SpecCell label="Year" value={detailCar.year > 0 ? String(detailCar.year) : '—'} />
                <SpecCell label="Mileage" value={formatMileage(detailCar.mileageKm)} />
                <SpecCell label="Fuel" value={detailCar.engineType} />
                <SpecCell label="Gearbox" value={detailCar.transmission} />
                <SpecCell
                  label="Engine"
                  value={
                    detailCar.engineDisplacementL
                      ? `${detailCar.engineDisplacementL.toFixed(1)}L`
                      : '—'
                  }
                />
                <SpecCell
                  label="Power"
                  value={detailCar.powerKw ? `${detailCar.powerKw} kW` : '—'}
                />
                <SpecCell label="Body" value={detailCar.bodyStyle || '—'} />
                <SpecCell label="Color" value={detailCar.color || '—'} />
                <SpecCell label="TA valid" value={detailCar.taValidUntil || '—'} />
              </div>

              {detailCar.description && (
                <p className="text-sm text-[#B8C0CC] leading-relaxed whitespace-pre-line">
                  {detailCar.description}
                </p>
              )}

              {/* Price change graph between description and the original listing link */}
              <PriceChangeGraph
                points={detailPriceHistory}
                emptySince={detailStats?.ssComCreatedAt ?? null}
                currency="EUR"
              />

              <div className="flex flex-wrap gap-2.5 pt-2">
                {memberships.length > 0 && (
                  <button
                    type="button"
                    disabled={detailInactive}
                    onClick={() => {
                      if (detailInactive) return;
                      const target = detailCar;
                      setDetailCar(null);
                      setSendCar(target);
                    }}
                    className="min-h-[42px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#07131D] text-xs font-bold inline-flex items-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-sky-400"
                  >
                    <Send className="w-4 h-4" />
                    <span>Send to my group</span>
                  </button>
                )}
                <a
                  href={detailCar.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-4 rounded-xl bg-[#181E28] hover:bg-[#202836] border border-white/[0.1] text-[#F4F5F7] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>View original listing</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>

              {/* Subtle meta row under the original listing button */}
              <div className="border-t border-white/[0.06] bg-[#12161E] pt-3 pb-2">
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#707887]">
                  {detailStats?.ssComCreatedAt && (
                    <span>
                      ss.com listed: {new Date(detailStats.ssComCreatedAt).toLocaleDateString(
                        undefined,
                        { day: 'numeric', month: 'short', year: 'numeric' },
                      )}
                    </span>
                  )}
                  <span>
                    {detailStats?.uniqueViews ?? 0} unique ·{' '}
                    {detailStats?.totalViews ?? 0} total views
                  </span>
                  <span>
                    {detailStats?.likeCount ?? 0} likes · {detailStats?.wantCount ?? 0} want
                  </span>
                </div>
              </div>
            </div>
          </div>
            );
          })()}
        </div>
      )}

      {/* Send to Group Picker Modal */}
      {sendCar && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs p-0 sm:p-4">
          <div className="w-full max-w-sm bg-[#12161E] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 pb-safe sm:pb-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-[var(--font-display)] text-base font-bold text-[#F4F5F7]">
                  Send to my group
                </h3>
                <p className="text-xs text-[#9AA3B2] mt-0.5 line-clamp-1">{sendCar.title}</p>
              </div>
              <button
                type="button"
                onClick={() => setSendCar(null)}
                aria-label="Close"
                className="p-1.5 text-[#9AA3B2] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto">
              {memberships.map((group) => (
                <button
                  key={group.groupId}
                  type="button"
                  disabled={sendingGroupId !== null || sendCar.isActive === false}
                  onClick={() => void handleSendToGroup(group.groupId)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl bg-[#181E28] hover:bg-[#202836] border border-white/[0.08] flex items-center justify-between text-sm text-[#F4F5F7] transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="truncate">{group.groupName}</span>
                  {sendingGroupId === group.groupId ? (
                    <Loader2 className="w-4 h-4 text-sky-300 animate-spin shrink-0" />
                  ) : (
                    <ArrowUpRight className="w-4 h-4 text-sky-300 shrink-0" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface MarketSwipeCardProps {
  item: MarketListing;
  stackIndex: number;
  interactive: boolean;
  photoIndex: number;
  onChangePhoto: (idx: number) => void;
  onVote: (decision: VoteDecision) => void;
  onOpenDetail: () => void;
}

const MarketSwipeCard: React.FC<MarketSwipeCardProps> = ({
  item,
  stackIndex,
  interactive,
  photoIndex,
  onChangePhoto,
  onVote,
  onOpenDetail,
}) => {
  const { t } = useI18n();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-220, 220], [-9, 9]);
  const likeOpacity = useTransform(x, [20, DECK_SWIPE_THRESHOLD_X + 20], [0, 1]);
  const passOpacity = useTransform(x, [-DECK_SWIPE_THRESHOLD_X - 20, -20], [1, 0]);
  const wantOpacity = useTransform(() => {
    if (Math.abs(x.get()) >= DECK_SWIPE_THRESHOLD_X * 0.95) return 0;
    return Math.max(0, Math.min(1, (-y.get() - DECK_SWIPE_MIN_FLING_DISTANCE) / DECK_SWIPE_THRESHOLD_Y));
  });
  const draggingRef = useRef(false);
  const images = item.images.length > 0 ? item.images : [''];
  const clampedIdx = Math.min(photoIndex, images.length - 1);

  const handlePreviousPhoto = () => {
    const previousIndex = getAdjacentPhotoIndex(clampedIdx, 'previous', images.length);
    if (previousIndex !== clampedIdx) triggerPhotoHaptic();
    onChangePhoto(previousIndex);
  };

  const handleNextPhoto = () => {
    const nextIndex = getAdjacentPhotoIndex(clampedIdx, 'next', images.length);
    if (nextIndex !== clampedIdx) triggerPhotoHaptic();
    onChangePhoto(nextIndex);
  };

  const handleCardTap = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!interactive || draggingRef.current) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const relativeX = bounds.width > 0 ? (event.clientX - bounds.left) / bounds.width : 0.5;
    const action = getDeckPhotoTapAction(relativeX, images.length);
    if (action === 'previous') handlePreviousPhoto();
    else if (action === 'next') handleNextPhoto();
    else onOpenDetail();
  };

  return (
    <motion.div
      key={item.id}
      initial={false}
      onClick={handleCardTap}
      animate={{
        scale: stackIndex === 0 ? 1 : stackIndex === 1 ? 0.96 : 0.92,
        y: stackIndex === 0 ? 0 : stackIndex === 1 ? 12 : 22,
        opacity: stackIndex === 0 ? 1 : stackIndex === 1 ? 0.86 : 0.45,
      }}
      transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }}
      style={{
        x: interactive ? x : 0,
        y: interactive ? y : undefined,
        rotate: interactive ? rotate : 0,
        zIndex: 3 - stackIndex,
        pointerEvents: interactive ? 'auto' : 'none',
      }}
      drag={interactive}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.85}
      dragMomentum={false}
      dragSnapToOrigin
      onDragStart={() => {
        draggingRef.current = true;
      }}
      onDragEnd={(_, info) => {
        window.setTimeout(() => {
          draggingRef.current = false;
        }, 60);
        if (!interactive) return;
        const decision = resolveDeckSwipeDecision({
          offsetX: info.offset.x,
          offsetY: info.offset.y,
          velocityX: info.velocity.x,
          velocityY: info.velocity.y,
        });
        if (decision) onVote(decision);
      }}
      className="absolute inset-0 flex flex-col touch-none touch-card rounded-3xl overflow-hidden bg-[#12161E] border border-sky-400/20 shadow-2xl shadow-black/60 select-none"
    >
      <div className="relative h-[340px] sm:h-[380px] shrink-0 bg-[#0B0D11]">
        <DeckPhoto
          src={images[clampedIdx]}
          alt={item.title}
          className="absolute inset-0 h-full w-full"
          eager={stackIndex <= 2}
          fetchPriority={interactive ? 'high' : 'auto'}
        />

        {/* Photo carousel controls */}
        {interactive && images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={(e) => {
                e.stopPropagation();
                handlePreviousPhoto();
              }}
              disabled={clampedIdx === 0}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={(e) => {
                e.stopPropagation();
                handleNextPhoto();
              }}
              disabled={clampedIdx === images.length - 1}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/55 text-white flex items-center justify-center disabled:cursor-not-allowed disabled:opacity-30"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#12161E] via-[#12161E]/70 to-transparent" />
        <div className="absolute top-3 left-3 text-[11px] font-semibold tracking-wide text-white/95 bg-black/55 backdrop-blur-xs px-2.5 py-1 rounded-lg">
          {item.sourceName}
        </div>
        {interactive && (
          <>
            <motion.div
              style={{ opacity: likeOpacity }}
              className="pointer-events-none absolute left-5 top-16 z-10 -rotate-12 rounded-xl bg-emerald-500/95 px-3 py-1.5 text-sm font-bold tracking-wide text-white shadow-lg"
            >
              {t('stampLike')}
            </motion.div>
            <motion.div
              style={{ opacity: passOpacity }}
              className="pointer-events-none absolute right-5 top-16 z-10 rotate-12 rounded-xl bg-rose-500/95 px-3 py-1.5 text-sm font-bold tracking-wide text-white shadow-lg"
            >
              {t('stampPass')}
            </motion.div>
            <motion.div
              style={{ opacity: wantOpacity }}
              className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
            >
              <span className="rounded-xl bg-amber-400/95 px-4 py-1.5 text-base font-bold tracking-wide text-[#0B0D11] shadow-lg">
                {t('voteWant')}
              </span>
            </motion.div>
          </>
        )}
      </div>

      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpenDetail();
        }}
        disabled={!interactive}
        tabIndex={interactive ? undefined : -1}
        className="w-full text-left px-5 pt-3 pb-5 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-[var(--font-display)] text-lg font-bold text-[#F4F5F7] truncate">
              {item.title}
            </h2>
            {item.city && (
              <p className="text-xs text-[#9AA3B2] flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3" />
                <span>{item.city}</span>
              </p>
            )}
          </div>
          <div className="text-right shrink-0">
            <div className="font-[var(--font-display)] text-xl font-bold text-sky-300 tabular-nums">
              {formatPriceEur(item.priceEur)}
            </div>
            {item.previousPriceEur && item.previousPriceEur > item.priceEur && (
              <div className="text-[11px] text-emerald-400 tabular-nums">
                Down from {formatPriceEur(item.previousPriceEur)}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#B8C0CC] tabular-nums">
          {item.year > 0 && <span>{item.year}</span>}
          {item.mileageKm > 0 && <span>{formatMileage(item.mileageKm)}</span>}
          <span>{item.engineType}</span>
          <span>{item.transmission}</span>
          {item.powerKw ? <span>{item.powerKw} kW</span> : null}
        </div>
      </button>
    </motion.div>
  );
};

interface ShortlistCardProps {
  car: MarketListing;
  hasGroups: boolean;
  onOpenDetail: () => void;
  onTogglePriority: () => void;
  onRemove: () => void;
  onSend: () => void;
}

const ShortlistCard: React.FC<ShortlistCardProps> = ({
  car,
  hasGroups,
  onOpenDetail,
  onTogglePriority,
  onRemove,
  onSend,
}) => {
  const isWant = car.userDecision === 'want';
  const isInactive = car.isActive === false;
  return (
    <article
      className={`rounded-2xl overflow-hidden border bg-[#12161E] flex flex-col ${
        isWant ? 'border-amber-400/35' : 'border-white/[0.08]'
      } ${isInactive ? 'opacity-75' : ''}`}
    >
      <button type="button" onClick={onOpenDetail} className="relative h-44 bg-[#0B0D11] text-left">
        <CarImage
          src={car.images[0]}
          alt={car.title}
          className={`w-full h-full object-cover ${isInactive ? 'grayscale' : ''}`}
        />
        <span className="absolute bottom-2 left-2 text-[11px] font-medium text-white bg-black/60 px-2 py-0.5 rounded-md">
          {car.sourceName}
        </span>
        {isInactive && (
          <span className="absolute top-2 right-2 text-[11px] font-semibold text-rose-200 bg-rose-950/90 border border-rose-500/30 px-2 py-0.5 rounded-md">
            Sold / removed
          </span>
        )}
      </button>
      <div className="p-4 flex-1 flex flex-col gap-3">
        <button type="button" onClick={onOpenDetail} className="text-left space-y-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#F4F5F7] line-clamp-1">{car.title}</h3>
            <span className="text-sm font-bold text-sky-300 tabular-nums shrink-0">
              {formatPriceEur(car.priceEur)}
            </span>
          </div>
          <p className="text-xs text-[#9AA3B2] tabular-nums">
            {car.year > 0 ? `${car.year} · ` : ''}
            {car.mileageKm > 0 ? `${formatMileage(car.mileageKm)} · ` : ''}
            {car.engineType}
          </p>
        </button>

        <div className="mt-auto flex items-center gap-1.5 pt-1 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={onTogglePriority}
            title={isWant ? 'Move to Liked' : 'Pin to Top Priority'}
            className={`min-h-[36px] px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 transition-colors ${
              isWant
                ? 'bg-amber-400/20 text-amber-300'
                : 'bg-[#181E28] text-[#A1A8B3] hover:text-amber-300'
            }`}
          >
            <Star className={`w-3.5 h-3.5 ${isWant ? 'fill-current' : ''}`} />
            <span>{isWant ? 'Want' : 'Pin'}</span>
          </button>

          {hasGroups && (
            <button
              type="button"
              disabled={isInactive}
              onClick={onSend}
              title={isInactive ? 'Sold / removed — cannot send to a group' : undefined}
              className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-semibold inline-flex items-center justify-center gap-1 transition-colors disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-sky-500/15"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          )}

          <button
            type="button"
            onClick={onRemove}
            aria-label="Remove from Liked"
            className="min-h-[36px] min-w-[36px] rounded-lg bg-[#181E28] hover:bg-rose-500/20 text-[#9AA3B2] hover:text-rose-300 flex items-center justify-center transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </article>
  );
};

const SpecCell: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl bg-[#161B24] border border-white/[0.06] px-3 py-2">
    <div className="text-[10px] uppercase tracking-wider text-[#7F8796]">{label}</div>
    <div className="text-xs font-medium text-[#F4F5F7] mt-0.5 tabular-nums truncate">{value}</div>
  </div>
);
