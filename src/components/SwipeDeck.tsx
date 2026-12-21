import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useTransform,
} from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Info,
  Layers,
  Plus,
  RotateCcw,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import type { CarListing, ListingVote, VoteDecision } from '../types';
import {
  DECK_SWIPE_MIN_FLING_DISTANCE,
  DECK_SWIPE_THRESHOLD_X,
  DECK_SWIPE_THRESHOLD_Y,
  formatPrice,
  getAdjacentPhotoIndex,
  getDeckPhotoTapAction,
  resolveDeckSwipeDecision,
  sortLeaderboard,
} from '../lib/deckUtils';
import { triggerPhotoHaptic } from '../lib/haptics';
import { CarImage } from './CarImage';
import { DeckPhoto } from './DeckPhoto';
import { useDeckImagePreload } from './useDeckImagePreload';
import { useI18n } from '../i18n';

interface SwipeDeckProps {
  listings: CarListing[];
  votesByListing: Record<string, ListingVote>;
  historyIds: string[];
  isGroupAdmin: boolean;
  onVote: (listing: CarListing, decision: VoteDecision) => Promise<void>;
  onUndoVote: (listing: CarListing) => Promise<void>;
  onClearHistory: () => void;
  onOpenDetail: (listing: CarListing) => void;
  onOpenAddListing: () => void;
  onGoToListings: () => void;
}

export { formatPrice };

interface DeckCardProps {
  listing: CarListing;
  stackIndex: number;
  variants: ReturnType<typeof createStackVariants>;
  photoIdx: number;
  onPhotoIdxChange: (idx: number) => void;
  onSwipeDecision: (listing: CarListing, decision: VoteDecision) => void;
  onOpenDetail: () => void;
}

function createStackVariants(exitDirsRef: React.MutableRefObject<Record<string, VoteDecision>>) {
  return {
    enter: {
      scale: 0.9,
      y: 24,
      opacity: 0,
    },
    top: {
      scale: 1,
      y: 0,
      opacity: 1,
      transition: {
        type: 'spring' as const,
        stiffness: 420,
        damping: 32,
        mass: 0.72,
      },
    },
    second: {
      scale: 0.96,
      y: 12,
      opacity: 0.86,
      transition: {
        type: 'spring' as const,
        stiffness: 380,
        damping: 32,
        mass: 0.8,
      },
    },
    third: {
      scale: 0.92,
      y: 22,
      opacity: 0.45,
      transition: { duration: 0.2 },
    },
    exit: (id: string) => {
      const dir = exitDirsRef.current[id];
      if (dir === 'pass') {
        return {
          x: -560,
          opacity: 0,
          zIndex: 30,
          pointerEvents: 'none' as const,
          transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
        };
      }
      if (dir === 'like') {
        return {
          x: 560,
          opacity: 0,
          zIndex: 30,
          pointerEvents: 'none' as const,
          transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
        };
      }
      if (dir === 'want') {
        return {
          y: -440,
          scale: 1.04,
          opacity: 0,
          zIndex: 30,
          pointerEvents: 'none' as const,
          transition: { duration: 0.26, ease: [0.22, 1, 0.36, 1] as const },
        };
      }
      return {
        opacity: 0,
        scale: 0.94,
        zIndex: 30,
        pointerEvents: 'none' as const,
        transition: { duration: 0.16 },
      };
    },
  };
}

const DeckCard: React.FC<DeckCardProps> = ({
  listing,
  stackIndex,
  variants,
  photoIdx,
  onPhotoIdxChange,
  onSwipeDecision,
  onOpenDetail,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const draggingRef = useRef(false);
  const isTop = stackIndex === 0;

  const images = listing.images.length > 0 ? listing.images : [''];
  const safeIdx = Math.min(Math.max(photoIdx, 0), images.length - 1);

  const handlePreviousPhoto = () => {
    const previousIdx = getAdjacentPhotoIndex(safeIdx, 'previous', images.length);
    if (previousIdx !== safeIdx) triggerPhotoHaptic();
    onPhotoIdxChange(previousIdx);
  };

  const handleNextPhoto = () => {
    const nextIdx = getAdjacentPhotoIndex(safeIdx, 'next', images.length);
    if (nextIdx !== safeIdx) triggerPhotoHaptic();
    onPhotoIdxChange(nextIdx);
  };

  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-260, 0, 260], [-11, 0, 11]);
  const likeOpacity = useTransform(x, [20, DECK_SWIPE_THRESHOLD_X + 20], [0, 1]);
  const passOpacity = useTransform(x, [-DECK_SWIPE_THRESHOLD_X - 20, -20], [1, 0]);
  const wantOpacity = useTransform(() => {
    if (Math.abs(x.get()) >= DECK_SWIPE_THRESHOLD_X * 0.95) return 0;
    return Math.max(0, Math.min(1, (-y.get() - DECK_SWIPE_MIN_FLING_DISTANCE) / DECK_SWIPE_THRESHOLD_Y));
  });

  const handlePhotoZoneClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isTop || draggingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    const action = getDeckPhotoTapAction(relX, images.length);
    if (action === 'previous') {
      handlePreviousPhoto();
    } else if (action === 'next') {
      handleNextPhoto();
    } else {
      onOpenDetail();
    }
  };

  return (
    <motion.div
      custom={listing.id}
      variants={variants}
      initial="enter"
      animate={stackIndex === 0 ? 'top' : stackIndex === 1 ? 'second' : 'third'}
      exit="exit"
      style={{
        x,
        y: isTop ? y : undefined,
        rotate,
        zIndex: stackIndex === 0 ? 20 : stackIndex === 1 ? 10 : 5,
        pointerEvents: isTop ? 'auto' : 'none',
      }}
      drag={isTop}
      dragSnapToOrigin
      dragMomentum={false}
      onDragStart={() => {
        draggingRef.current = true;
      }}
      onDragEnd={(_, info) => {
        setTimeout(() => {
          draggingRef.current = false;
        }, 60);
        const decision = resolveDeckSwipeDecision({
          offsetX: info.offset.x,
          offsetY: info.offset.y,
          velocityX: info.velocity.x,
          velocityY: info.velocity.y,
        });
        if (decision) onSwipeDecision(listing, decision);
      }}
      className={`absolute inset-0 rounded-2xl overflow-hidden bg-[#14171D] border border-white/[0.1] shadow-2xl shadow-black/75 select-none will-change-transform touch-none touch-card ${
        isTop ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <div onClick={handlePhotoZoneClick} className="relative w-full h-full">
        <DeckPhoto
          src={images[safeIdx]}
          alt={listing.title}
          eager={stackIndex <= 2}
          fetchPriority={isTop ? 'high' : 'auto'}
          className="w-full h-full pointer-events-none"
        />

        {/* Top Measured Scrim + Price & Engine Type */}
        <div className="absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/45 to-transparent pt-3.5 pb-12 px-4 pointer-events-none">
          {images.length > 1 && (
            <div className="flex items-center gap-1.5 mb-3">
              {images.map((_, idx) => (
                <div
                  key={idx}
                  className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden"
                >
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      idx === safeIdx ? 'bg-white w-full' : idx < safeIdx ? 'bg-white/70 w-full' : 'w-0'
                    }`}
                  />
                </div>
              ))}
            </div>
          )}

          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="font-[var(--font-display)] tabular-nums text-2xl sm:text-3xl font-bold text-white tracking-tight">
                {formatPrice(listing.price, listing.currency, t('priceOnRequest'))}
              </div>
              <div className="text-xs sm:text-sm font-medium text-[#D1D5DB] mt-0.5">
                {tEngine(listing.engineType)} · {listing.color}
              </div>
            </div>

            {images.length > 1 && (
              <span className="tabular-nums font-mono text-xs text-white/90 bg-black/60 px-2 py-1 rounded-lg">
                {safeIdx + 1}/{images.length}
              </span>
            )}
          </div>
        </div>

        {/* Left / Right photo arrows */}
        {isTop && images.length > 1 && (
          <>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handlePreviousPhoto();
              }}
              disabled={safeIdx === 0}
              className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-white transition-colors disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={t('prevPhoto')}
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleNextPhoto();
              }}
              disabled={safeIdx === images.length - 1}
              className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-white transition-colors disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={t('nextPhoto')}
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </>
        )}

        {/* Drag Swipe Stamps */}
        {isTop && (
          <>
            <motion.div
              style={{ opacity: likeOpacity }}
              className="absolute top-24 left-6 bg-emerald-600/95 text-white px-4 py-1.5 rounded-xl font-[var(--font-display)] text-lg font-bold tracking-wide -rotate-12 pointer-events-none shadow-lg"
            >
              {t('stampLike')}
            </motion.div>
            <motion.div
              style={{ opacity: passOpacity }}
              className="absolute top-24 right-6 bg-rose-600/95 text-white px-4 py-1.5 rounded-xl font-[var(--font-display)] text-lg font-bold tracking-wide rotate-12 pointer-events-none shadow-lg"
            >
              {t('stampPass')}
            </motion.div>
            <motion.div
              style={{ opacity: wantOpacity }}
              className="absolute inset-0 flex items-center justify-center pointer-events-none"
            >
              <span className="px-4 py-1.5 rounded-xl bg-amber-400/95 text-[#0B0D11] font-[var(--font-display)] text-lg font-bold tracking-wide shadow-lg">
                {t('voteWant')}
              </span>
            </motion.div>
          </>
        )}

        {/* Bottom Scrim + Title & Open Details */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/65 to-transparent pt-16 pb-5 px-5">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-[var(--font-display)] text-xl sm:text-2xl font-bold text-white leading-tight line-clamp-2">
                {listing.title}
              </h2>
              <p className="text-xs sm:text-sm text-white/80 mt-1.5 tabular-nums">
                {listing.year} · {listing.mileageKm.toLocaleString()} km · {tTransmission(listing.transmission)}
              </p>
            </div>

            {isTop && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenDetail();
                }}
                className="min-h-[44px] px-3.5 rounded-xl bg-black/65 hover:bg-black/85 border border-white/15 text-white flex items-center gap-1.5 text-xs font-semibold shrink-0 transition-colors"
                aria-label={t('openCarDetails')}
              >
                <Info className="w-4 h-4" />
                <span>{t('details')}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
};

export const SwipeDeck: React.FC<SwipeDeckProps> = ({
  listings,
  votesByListing,
  historyIds,
  isGroupAdmin,
  onVote,
  onUndoVote,
  onClearHistory,
  onOpenDetail,
  onOpenAddListing,
  onGoToListings,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [reviewAllMode, setReviewAllMode] = useState(false);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [optimisticVotes, setOptimisticVotes] = useState<Record<string, VoteDecision>>({});
  const [wantBurstKey, setWantBurstKey] = useState<number | null>(null);
  const exitDirsRef = useRef<Record<string, VoteDecision>>({});
  const stackVariants = useMemo(() => createStackVariants(exitDirsRef), []);
  const [topPhotoIdx, setTopPhotoIdx] = useState(0);

  useEffect(() => {
    setOptimisticVotes((prev) => {
      const keys = Object.keys(prev);
      if (keys.length === 0) return prev;
      let changed = false;
      const next = { ...prev };
      for (const k of keys) {
        if (votesByListing[k]?.decision === prev[k]) {
          delete next[k];
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [votesByListing]);

  useEffect(() => {
    if (wantBurstKey === null) return;
    const t = setTimeout(() => setWantBurstKey(null), 620);
    return () => clearTimeout(t);
  }, [wantBurstKey]);

  const deck = useMemo(() => {
    const activeListings = listings.filter((l) => l.isActive !== false);
    if (reviewAllMode) {
      return activeListings.filter((l) => !dismissedIds.includes(l.id));
    }
    return activeListings.filter((l) => !votesByListing[l.id] && !optimisticVotes[l.id]);
  }, [listings, votesByListing, optimisticVotes, reviewAllMode, dismissedIds]);

  const currentCar = deck[0];
  const visibleCards = useMemo(() => deck.slice(0, 3), [deck]);

  useEffect(() => {
    setTopPhotoIdx(0);
  }, [currentCar?.id]);

  // Near-term deck window fed to the image preloader.
  const preloadCards = useMemo(
    () => deck.slice(0, 6).map((car) => ({ id: car.id, images: car.images })),
    [deck]
  );
  const recentPreloadCards = useMemo(() => {
    const byId = new Map(listings.map((car) => [car.id, car] as const));
    return historyIds
      .slice(-2)
      .reverse()
      .map((id) => byId.get(id))
      .filter((car): car is CarListing => Boolean(car))
      .map((car) => ({ id: car.id, images: car.images }));
  }, [historyIds, listings]);

  useDeckImagePreload({
    cards: preloadCards,
    recentCards: recentPreloadCards,
    activePhotoIdx: topPhotoIdx,
  });

  const sortedLeaders = useMemo(
    () => sortLeaderboard(listings, votesByListing, optimisticVotes, 5),
    [listings, votesByListing, optimisticVotes]
  );

  const handleDecision = (car: CarListing, decision: VoteDecision) => {
    if (!car) return;

    exitDirsRef.current[car.id] = decision;

    if (decision === 'want') {
      setWantBurstKey(Date.now());
    }

    if (reviewAllMode) {
      setDismissedIds((prev) => (prev.includes(car.id) ? prev : [...prev, car.id]));
    } else {
      setOptimisticVotes((prev) => ({ ...prev, [car.id]: decision }));
    }

    onVote(car, decision).catch((err) => {
      console.error('Failed to record vote:', err);
      if (reviewAllMode) {
        setDismissedIds((prev) => prev.filter((id) => id !== car.id));
      } else {
        setOptimisticVotes((prev) => {
          const next = { ...prev };
          delete next[car.id];
          return next;
        });
      }
    });
  };

  const handleUndo = () => {
    if (historyIds.length === 0) return;
    const lastId = historyIds[historyIds.length - 1];
    const lastCar = listings.find((l) => l.id === lastId);
    if (reviewAllMode) {
      setDismissedIds((prev) => prev.filter((id) => id !== lastId));
      if (lastCar && votesByListing[lastId]) {
        onUndoVote(lastCar).catch((err) => {
          console.error('Failed to undo vote:', err);
        });
      }
      return;
    }
    setOptimisticVotes((prev) => {
      const next = { ...prev };
      delete next[lastId];
      return next;
    });
    if (lastCar && votesByListing[lastId]) {
      onUndoVote(lastCar).catch((err) => {
        console.error('Failed to undo vote:', err);
      });
    }
  };

  // Keyboard shortcuts on desktop when no dialog is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!currentCar) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleDecision(currentCar, 'pass');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleDecision(currentCar, 'like');
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleDecision(currentCar, 'want');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentCar, reviewAllMode]);

  if (listings.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <div className="w-14 h-14 rounded-2xl bg-[#14171D] border border-white/[0.08] flex items-center justify-center mx-auto text-amber-400">
          <Layers className="w-7 h-7" />
        </div>
        <div className="space-y-2">
          <h2 className="text-2xl font-bold text-[#F4F5F7]">{t('emptyGarageTitle')}</h2>
          <p className="text-sm text-[#A1A8B3] max-w-md mx-auto">
            {t('emptyGarageDesc')}
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddListing}
          className="min-h-[46px] px-6 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] font-semibold text-sm inline-flex items-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          <span>{t('addFirstListing')}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 sm:py-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-start">
        {/* Main Swipe Column */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[430px] relative">
            {/* Animated "I want this!" overlay */}
            <AnimatePresence>
              {wantBurstKey !== null && (
                <motion.div
                  key={wantBurstKey}
                  initial={{ opacity: 0, scale: 0.78, y: 18 }}
                  animate={{ opacity: 1, scale: 1.03, y: -8 }}
                  exit={{ opacity: 0, scale: 1.08, y: -30 }}
                  transition={{ type: 'spring', stiffness: 460, damping: 26 }}
                  className="pointer-events-none absolute inset-x-0 top-10 z-40 flex justify-center"
                >
                  <div className="px-5 py-3 rounded-2xl bg-amber-500 shadow-2xl flex items-center gap-2.5">
                    <Star className="w-5 h-5 text-[#0B0D11] fill-[#0B0D11]" />
                    <span className="font-[var(--font-display)] text-xl font-bold tracking-tight text-[#0B0D11]">
                      {t('voteWant')}
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {currentCar ? (
              <div className="relative h-[clamp(260px,calc(100dvh-235px),480px)] sm:h-[clamp(300px,calc(100dvh-245px),540px)] lg:h-[clamp(400px,calc(100dvh-215px),540px)]">
                <AnimatePresence initial={false}>
                  {[...visibleCards].reverse().map((car) => {
                    const stackIndex = visibleCards.findIndex((c) => c.id === car.id);
                    return (
                      <DeckCard
                        key={car.id}
                        listing={car}
                        stackIndex={stackIndex}
                        variants={stackVariants}
                        photoIdx={stackIndex === 0 ? topPhotoIdx : 0}
                        onPhotoIdxChange={setTopPhotoIdx}
                        onSwipeDecision={handleDecision}
                        onOpenDetail={() => onOpenDetail(car)}
                      />
                    );
                  })}
                </AnimatePresence>
              </div>
            ) : (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="h-[460px] rounded-2xl bg-[#14171D] border border-white/[0.08] p-8 flex flex-col items-center justify-center text-center space-y-5"
              >
                <div className="w-14 h-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
                  <Check className="w-7 h-7" />
                </div>
                <div className="space-y-1.5">
                  <h2 className="text-xl font-bold text-[#F4F5F7]">{t('allCaughtUp')}</h2>
                  <p className="text-sm text-[#A1A8B3]">
                    {t('allCaughtUpDesc')}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-3 w-full max-w-sm">
                  {historyIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleUndo}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-[#F4F5F7] text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <Undo2 className="w-4 h-4" />
                      <span>{t('undoLastSwipe')}</span>
                    </button>
                  )}
                  {isGroupAdmin && (
                    <button
                      type="button"
                      onClick={onGoToListings}
                      className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold transition-colors"
                    >
                      {t('viewRankings')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDismissedIds([]);
                      onClearHistory();
                      setReviewAllMode(true);
                    }}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-[#F4F5F7] text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>{t('reswipe')}</span>
                  </button>
                </div>
              </motion.div>
            )}

            {/* Thumb-Zone Swipe Controls: Undo | Pass | Star ("I want this!") | Like */}
            {currentCar && (
              <div className="mt-3.5 sm:mt-4 flex flex-col items-center gap-2">
                <div className="flex items-center justify-center gap-4 sm:gap-5">
                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    disabled={historyIds.length === 0}
                    onClick={handleUndo}
                    className="min-h-[44px] min-w-[44px] rounded-full bg-[#14171D] border border-white/[0.08] hover:bg-[#1B1F27] disabled:opacity-30 text-[#A1A8B3] flex items-center justify-center transition-colors"
                    aria-label={t('undoLastSwipe')}
                    title={t('undoLastSwipe')}
                  >
                    <Undo2 className="w-4 h-4" />
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() => handleDecision(currentCar, 'pass')}
                    className="min-h-[56px] min-w-[56px] rounded-full bg-[#14171D] border border-white/[0.1] hover:border-rose-500/40 hover:bg-rose-950/40 text-rose-400 flex items-center justify-center shadow-lg transition-colors"
                    aria-label={t('passListing')}
                    title={t('passListing')}
                  >
                    <X className="w-6 h-6" />
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() => handleDecision(currentCar, 'want')}
                    className="min-h-[66px] min-w-[66px] rounded-full bg-amber-500 hover:bg-amber-400 text-[#0B0D11] flex items-center justify-center shadow-xl transition-colors"
                    aria-label={t('voteWant')}
                    title={t('voteWant')}
                  >
                    <Star className="w-7 h-7 fill-[#0B0D11]" />
                  </motion.button>

                  <motion.button
                    whileTap={{ scale: 0.9 }}
                    type="button"
                    onClick={() => handleDecision(currentCar, 'like')}
                    className="min-h-[56px] min-w-[56px] rounded-full bg-[#14171D] border border-white/[0.1] hover:border-emerald-500/40 hover:bg-emerald-950/40 text-emerald-400 flex items-center justify-center shadow-lg transition-colors"
                    aria-label={t('likeListing')}
                    title={t('likeListing')}
                  >
                    <Check className="w-6 h-6" />
                  </motion.button>
                </div>

                <p className="hidden lg:block text-xs text-[#707887]">
                  {t('keyboardHint')}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Desktop Companion Panel: Current Vehicle Specs + Group Leaders */}
        <aside className="hidden lg:block lg:col-span-5 space-y-6 pt-1">
          {currentCar && (
            <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-[#707887]">{t('upNextInDeck')}</p>
                  <h3 className="font-[var(--font-display)] text-lg font-semibold text-[#F4F5F7] truncate mt-0.5">
                    {currentCar.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDetail(currentCar)}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 shrink-0 transition-colors"
                >
                  {t('fullSpecs')}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-3 pt-1 border-t border-white/[0.06] text-xs">
                <div>
                  <span className="text-[#707887]">{t('mileage')}</span>
                  <p className="tabular-nums font-medium text-[#F4F5F7] mt-0.5">
                    {currentCar.mileageKm.toLocaleString()} km
                  </p>
                </div>
                <div>
                  <span className="text-[#707887]">{t('powertrain')}</span>
                  <p className="font-medium text-[#F4F5F7] mt-0.5">
                    {tEngine(currentCar.engineType)} · {tTransmission(currentCar.transmission)}
                  </p>
                </div>
                <div>
                  <span className="text-[#707887]">{t('exterior')}</span>
                  <p className="font-medium text-[#F4F5F7] mt-0.5 truncate">
                    {currentCar.color || t('unspecified')}
                  </p>
                </div>
                <div>
                  <span className="text-[#707887]">{t('efficiency')}</span>
                  <p className="font-medium text-[#F4F5F7] mt-0.5 truncate">
                    {currentCar.fuelConsumption || t('notListed')}
                  </p>
                </div>
              </div>

              {currentCar.sourceUrl && (
                <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-3">
                  <span className="text-xs text-[#707887] truncate">{currentCar.sourceUrl}</span>
                  <a
                    href={currentCar.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-medium text-[#F4F5F7] hover:text-amber-400 inline-flex items-center gap-1 shrink-0 transition-colors"
                  >
                    <span>{t('source')}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}
            </div>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#F4F5F7]">{t('groupLeaders')}</h3>
              {isGroupAdmin && (
                <button
                  type="button"
                  onClick={onGoToListings}
                  className="text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors"
                >
                  {t('seeAllCount', { count: listings.length })}
                </button>
              )}
            </div>

            <div className="divide-y divide-white/[0.06]">
              {sortedLeaders.map((car) => {
                const myWant =
                  (optimisticVotes[car.id] ?? votesByListing[car.id]?.decision) === 'want';
                const isInactive = car.isActive === false;
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => onOpenDetail(car)}
                    className={`w-full py-3 flex items-center gap-3.5 text-left hover:bg-white/[0.03] px-2 -mx-2 rounded-xl transition-colors ${
                      isInactive ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#14171D] shrink-0">
                      <CarImage
                        src={car.images[0]}
                        alt={car.title}
                        className={`w-full h-full object-cover ${isInactive ? 'grayscale' : ''}`}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {myWant && (
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                        )}
                        <p className="text-sm font-medium text-[#F4F5F7] truncate">
                          {car.title}
                        </p>
                        {isInactive && (
                          <span className="text-[10px] font-semibold text-rose-200 bg-rose-950/90 border border-rose-500/30 px-1.5 py-0.5 rounded shrink-0">
                            Sold / removed
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#A1A8B3] tabular-nums mt-0.5">
                        {formatPrice(car.price, car.currency, t('priceOnRequest'))} · {tEngine(car.engineType)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="tabular-nums text-sm font-semibold text-[#F4F5F7]">
                        {car.voteScore}
                      </span>
                      <p className="text-[11px] text-[#707887]">
                        {Math.abs(car.voteScore) === 1 ? t('ptSingular') : t('ptPlural')}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
