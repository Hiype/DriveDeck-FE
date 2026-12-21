import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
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
  Info,
  Loader2,
  LogIn,
  RotateCcw,
  Star,
  Undo2,
  X,
} from 'lucide-react';
import type { CarListing, ListingVote, VoteDecision } from '../types';
import { SAMPLE_LISTINGS } from '../lib/sampleData';
import {
  computeVoteDelta,
  formatPrice,
  getAdjacentPhotoIndex,
  sortLeaderboard,
} from '../lib/deckUtils';
import { triggerPhotoHaptic } from '../lib/haptics';
import { BrandMark } from './BrandMark';
import { CarImage } from './CarImage';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import { CarDetailModal } from './CarDetailModal';
import { LanguageSwitcher } from './LanguageSwitcher';
import type { AuthModalMode } from './AuthModal';
import { useI18n } from '../i18n';

interface LandingPreviewProps {
  signingIn: boolean;
  authError: string | null;
  googleEnabled?: boolean;
  facebookEnabled?: boolean;
  onGoogleLogin: () => void;
  onFacebookLogin: () => void;
  onOpenAuth: (mode: AuthModalMode) => void;
}

const BASE_PREVIEW_SCORES: Record<string, { score: number; want: number; like: number; pass: number }> = {
  'preview-0': { score: 4, want: 1, like: 1, pass: 0 },
  'preview-1': { score: 2, want: 0, like: 2, pass: 0 },
  'preview-2': { score: 3, want: 1, like: 0, pass: 1 },
  'preview-3': { score: 1, want: 0, like: 1, pass: 1 },
};

function createPreviewStackVariants(
  exitDirsRef: React.MutableRefObject<Record<string, VoteDecision>>
) {
  return {
    enter: {
      scale: 0.92,
      y: 20,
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
      y: 10,
      opacity: 0.85,
      transition: {
        type: 'spring' as const,
        stiffness: 380,
        damping: 32,
        mass: 0.8,
      },
    },
    third: {
      scale: 0.92,
      y: 18,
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

interface PreviewDeckCardProps {
  car: CarListing;
  stackIndex: number;
  variants: ReturnType<typeof createPreviewStackVariants>;
  onSwipeDecision: (car: CarListing, decision: VoteDecision) => void;
  onInspect: (car: CarListing) => void;
}

const PreviewDeckCard: React.FC<PreviewDeckCardProps> = ({
  car,
  stackIndex,
  variants,
  onSwipeDecision,
  onInspect,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [photoIdx, setPhotoIdx] = useState(0);
  const draggingRef = useRef(false);
  const isTop = stackIndex === 0;
  const images = car.images.length ? car.images : [''];
  const safePhotoIdx = photoIdx < images.length ? photoIdx : 0;

  const handlePreviousPhoto = () => {
    const previousIndex = getAdjacentPhotoIndex(safePhotoIdx, 'previous', images.length);
    if (previousIndex !== safePhotoIdx) triggerPhotoHaptic();
    setPhotoIdx(previousIndex);
  };

  const handleNextPhoto = () => {
    const nextIndex = getAdjacentPhotoIndex(safePhotoIdx, 'next', images.length);
    if (nextIndex !== safePhotoIdx) triggerPhotoHaptic();
    setPhotoIdx(nextIndex);
  };

  useEffect(() => {
    setPhotoIdx(0);
  }, [car.id]);

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-240, 0, 240], [-11, 0, 11]);
  const likeOpacity = useTransform(x, [22, 100], [0, 1]);
  const passOpacity = useTransform(x, [-100, -22], [1, 0]);

  const handlePhotoZoneClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isTop || draggingRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = (e.clientX - rect.left) / rect.width;
    if (relX < 0.35 && images.length > 1) {
      handlePreviousPhoto();
    } else if (relX > 0.65 && images.length > 1) {
      handleNextPhoto();
    } else {
      onInspect(car);
    }
  };

  return (
    <motion.div
      custom={car.id}
      variants={variants}
      initial="enter"
      animate={stackIndex === 0 ? 'top' : stackIndex === 1 ? 'second' : 'third'}
      exit="exit"
      style={{
        x,
        rotate,
        zIndex: stackIndex === 0 ? 20 : stackIndex === 1 ? 10 : 5,
        pointerEvents: isTop ? 'auto' : 'none',
      }}
      drag={isTop ? 'x' : false}
      dragSnapToOrigin
      dragMomentum={false}
      onDragStart={() => {
        draggingRef.current = true;
      }}
      onDragEnd={(_, info) => {
        window.setTimeout(() => {
          draggingRef.current = false;
        }, 60);
        if (info.offset.x > 84 || info.velocity.x > 360) {
          onSwipeDecision(car, 'like');
        } else if (info.offset.x < -84 || info.velocity.x < -360) {
          onSwipeDecision(car, 'pass');
        }
      }}
      className={`absolute inset-0 rounded-xl overflow-hidden bg-[#0B0D11] border border-white/[0.08] shadow-2xl shadow-black/75 select-none will-change-transform touch-pan-y touch-card ${
        isTop ? 'cursor-grab active:cursor-grabbing' : ''
      }`}
    >
      <div onClick={handlePhotoZoneClick} className="relative w-full h-full">
        <CarImage
          src={images[safePhotoIdx]}
          alt={car.title}
          eager={stackIndex <= 1}
          className="w-full h-full object-cover pointer-events-none"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-black/60 pointer-events-none" />

        {isTop && images.length > 1 && (
          <div className="absolute top-2.5 inset-x-4 flex items-center gap-1.5 pointer-events-none">
            {images.map((_, idx) => (
              <div key={idx} className="h-[3px] flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-150 ${
                    idx === safePhotoIdx
                      ? 'bg-white w-full'
                      : idx < safePhotoIdx
                      ? 'bg-white/70 w-full'
                      : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>
        )}

        <div className="absolute top-5 left-4 right-4 flex items-start justify-between gap-3">
          <div className="pointer-events-none">
            <div className="font-[var(--font-display)] tabular-nums text-2xl font-bold text-white">
              {formatPrice(car.price, car.currency, t('priceOnRequest'))}
            </div>
            <div className="text-xs font-medium text-[#D1D5DB]">
              {tEngine(car.engineType)} · {car.color}
            </div>
          </div>

          {isTop && images.length > 1 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handlePreviousPhoto();
                }}
                disabled={safePhotoIdx === 0}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-30"
                aria-label={t('prevPhoto')}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleNextPhoto();
                }}
                disabled={safePhotoIdx === images.length - 1}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-black/55 hover:bg-black/80 text-white flex items-center justify-center transition-colors disabled:cursor-not-allowed disabled:opacity-30"
                aria-label={t('nextPhoto')}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {isTop && (
          <>
            <motion.div
              style={{ opacity: likeOpacity }}
              className="absolute top-20 left-5 bg-emerald-600/95 text-white px-3.5 py-1 rounded-xl font-[var(--font-display)] text-base font-bold tracking-wide -rotate-12 pointer-events-none shadow-lg"
            >
              {t('stampLike')}
            </motion.div>
            <motion.div
              style={{ opacity: passOpacity }}
              className="absolute top-20 right-5 bg-rose-600/95 text-white px-3.5 py-1 rounded-xl font-[var(--font-display)] text-base font-bold tracking-wide rotate-12 pointer-events-none shadow-lg"
            >
              {t('stampPass')}
            </motion.div>
          </>
        )}

        <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-3">
          <div className="min-w-0 pointer-events-none">
            <h2 className="font-[var(--font-display)] text-lg sm:text-xl font-bold text-white truncate">
              {car.title}
            </h2>
            <p className="text-xs text-white/80 tabular-nums mt-0.5">
              {car.year} · {car.mileageKm.toLocaleString()} km · {tTransmission(car.transmission)}
            </p>
          </div>

          {isTop && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onInspect(car);
              }}
              className="min-h-[38px] px-3 rounded-lg bg-black/60 hover:bg-black/85 border border-white/15 text-xs font-medium text-white flex items-center gap-1.5 shrink-0 transition-colors"
            >
              <Info className="w-3.5 h-3.5" />
              <span>{t('specsShort')}</span>
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
};

export const LandingPreview: React.FC<LandingPreviewProps> = ({
  signingIn,
  authError,
  googleEnabled = false,
  facebookEnabled = false,
  onGoogleLogin,
  onFacebookLogin,
  onOpenAuth,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [previewVotes, setPreviewVotes] = useState<Record<string, VoteDecision>>({});
  const [historyIds, setHistoryIds] = useState<string[]>([]);
  const [wantBurstKey, setWantBurstKey] = useState<number | null>(null);
  const [inspectCar, setInspectCar] = useState<CarListing | null>(null);
  const exitDirsRef = useRef<Record<string, VoteDecision>>({});
  const stackVariants = useMemo(() => createPreviewStackVariants(exitDirsRef), []);

  useEffect(() => {
    if (wantBurstKey === null) return;
    const timer = window.setTimeout(() => setWantBurstKey(null), 600);
    return () => window.clearTimeout(timer);
  }, [wantBurstKey]);

  const previewListings: CarListing[] = useMemo(
    () =>
      SAMPLE_LISTINGS.map((sample, idx) => {
        const id = `preview-${idx}`;
        const base = BASE_PREVIEW_SCORES[id] || { score: 0, want: 0, like: 0, pass: 0 };
        const userVote = previewVotes[id];
        const delta = userVote ? computeVoteDelta(userVote) : null;
        return {
          ...sample,
          id,
          groupId: 'preview',
          addedBy: 'sample',
          addedByName: 'Alex M.',
          voteScore: base.score + (delta?.deltaScore ?? 0),
          wantCount: base.want + (delta?.deltaWant ?? 0),
          likeCount: base.like + (delta?.deltaLike ?? 0),
          passCount: base.pass + (delta?.deltaPass ?? 0),
        };
      }),
    [previewVotes]
  );

  const votesByListing: Record<string, ListingVote> = useMemo(() => {
    const map: Record<string, ListingVote> = {};
    for (const [listingId, decision] of Object.entries(previewVotes)) {
      map[listingId] = {
        id: `pv_${listingId}`,
        uid: 'visitor',
        listingId,
        groupId: 'preview',
        decision,
        weight: decision === 'want' ? 3 : decision === 'like' ? 1 : 0,
      };
    }
    return map;
  }, [previewVotes]);

  const remainingDeck = useMemo(
    () => previewListings.filter((c) => !previewVotes[c.id]),
    [previewListings, previewVotes]
  );

  const activePreviewCar = remainingDeck[0] || null;
  const visibleCards = useMemo(() => remainingDeck.slice(0, 3), [remainingDeck]);
  const leaderboard = useMemo(
    () => sortLeaderboard(previewListings, votesByListing, {}, 4),
    [previewListings, votesByListing]
  );

  const handlePreviewVote = (car: CarListing, decision: VoteDecision) => {
    exitDirsRef.current[car.id] = decision;
    if (decision === 'want') {
      setWantBurstKey(Date.now());
    }
    setHistoryIds((prev) => [...prev, car.id]);
    setPreviewVotes((prev) => ({ ...prev, [car.id]: decision }));
  };

  const handleUndoPreview = () => {
    if (historyIds.length === 0) return;
    const lastId = historyIds[historyIds.length - 1];
    setHistoryIds((prev) => prev.slice(0, -1));
    setPreviewVotes((prev) => {
      const next = { ...prev };
      delete next[lastId];
      return next;
    });
  };

  const resetPreview = () => {
    setPreviewVotes({});
    setHistoryIds([]);
  };

  return (
    <div className="min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col overflow-x-clip">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#0B0D11]/90 backdrop-blur-md pt-safe-header px-safe">
        <div className="max-w-7xl mx-auto h-16 px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-5 lg:gap-8">
          <a href="#top" className="min-w-0 shrink">
            <BrandMark />
          </a>

          <nav
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#A1A8B3]"
            aria-label="Preview navigation"
          >
            <a
              href="#live-preview"
              className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              {t('previewNavLive')}
            </a>
            <a
              href="#how-it-works"
              className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              {t('previewNavHow')}
            </a>
            <a
              href="#consensus"
              className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              {t('previewNavRankings')}
            </a>
            <a
              href="#install"
              className="hover:text-[#F4F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              {t('previewNavPwa')}
            </a>
          </nav>

          <div className="shrink-0 flex items-center gap-1.5 sm:gap-2">
            <LanguageSwitcher variant="compact" align="right" />
            <button
              type="button"
              disabled={signingIn}
              onClick={() => onOpenAuth('signin')}
              className="min-h-[40px] px-3 sm:px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs sm:text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              {signingIn ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>{t('signIn')}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split with Interactive Live Deck */}
        <section id="live-preview" className="max-w-7xl mx-auto px-3.5 sm:px-6 lg:px-8 py-8 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-4">
                <p className="text-xs font-medium tracking-wide text-amber-400">
                  {t('heroKicker')}
                </p>
                <h1
                  className="font-[var(--font-display)] font-bold tracking-tight leading-[1.06] text-[#F4F5F7]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)' }}
                >
                  {t('heroTitle')}
                </h1>
                <p className="text-base sm:text-lg text-[#A1A8B3] leading-relaxed max-w-xl">
                  {t('heroSubtitle')}
                </p>
              </div>

              {authError && (
                <div className="rounded-xl bg-rose-950/60 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
                  {authError}
                </div>
              )}

              <div className="space-y-3 pt-1">
                <div className="flex flex-col sm:flex-row gap-3">
                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={() => onOpenAuth('signup')}
                    className="min-h-[48px] px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-sm font-bold flex items-center justify-center gap-2.5 shadow-lg transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <LogIn className="w-4 h-4" />
                    )}
                    <span>{t('signInCreateAccountCta')}</span>
                  </button>

                  <PWAInstallButton variant="subtle" />
                </div>

                {(googleEnabled || facebookEnabled) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {googleEnabled && (
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={onGoogleLogin}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <span>{t('continueWithGoogle')}</span>
                      </button>
                    )}
                    {facebookEnabled && (
                      <button
                        type="button"
                        disabled={signingIn}
                        onClick={onFacebookLogin}
                        className="min-h-[38px] px-3.5 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-2 transition-colors disabled:opacity-50"
                      >
                        <span>{t('continueWithFacebook')}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#707887]">
                <span>{t('heroBullet1')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('heroBullet2')}</span>
                <span aria-hidden="true">·</span>
                <span>{t('heroBullet3')}</span>
              </div>
            </div>

            {/* Interactive Preview Deck */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-3.5 sm:p-5 space-y-4">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-[#A1A8B3] truncate">
                    {t('interactivePreviewTitle')}
                  </span>
                  <span className="tabular-nums font-mono text-[#707887] shrink-0">
                    {t('leftFraction', { remaining: remainingDeck.length, total: previewListings.length })}
                  </span>
                </div>

                {activePreviewCar ? (
                  <div className="space-y-4 relative">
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
                          <div className="px-4 py-2 rounded-2xl bg-amber-500 shadow-2xl flex items-center gap-2">
                            <Star className="w-4 h-4 text-[#0B0D11] fill-[#0B0D11]" />
                            <span className="font-[var(--font-display)] text-base font-bold tracking-tight text-[#0B0D11]">
                              {t('voteWant')}
                            </span>
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    <div className="relative h-[300px] sm:h-[340px]">
                      <AnimatePresence initial={false}>
                        {[...visibleCards].reverse().map((car) => {
                          const stackIndex = visibleCards.findIndex((c) => c.id === car.id);
                          return (
                            <PreviewDeckCard
                              key={car.id}
                              car={car}
                              stackIndex={stackIndex}
                              variants={stackVariants}
                              onSwipeDecision={handlePreviewVote}
                              onInspect={(selected) => setInspectCar(selected)}
                            />
                          );
                        })}
                      </AnimatePresence>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={historyIds.length === 0}
                        onClick={handleUndoPreview}
                        aria-label={t('undoLastSwipe')}
                        title={t('undoLastSwipe')}
                        className="min-h-[46px] min-w-[46px] rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7] flex items-center justify-center transition-colors disabled:opacity-30 shrink-0"
                      >
                        <Undo2 className="w-4 h-4" />
                      </button>
                      <div className="grid grid-cols-3 gap-2 flex-1">
                        <button
                          type="button"
                          onClick={() => handlePreviewVote(activePreviewCar, 'pass')}
                          className="min-h-[46px] rounded-xl bg-[#1B1F27] hover:bg-rose-950/60 border border-white/[0.08] hover:border-rose-500/40 text-rose-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <X className="w-4 h-4" />
                          <span>{t('votePass')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreviewVote(activePreviewCar, 'want')}
                          className="min-h-[46px] rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0B0D11] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Star className="w-4 h-4 fill-[#0B0D11]" />
                          <span>{t('voteWantShort')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePreviewVote(activePreviewCar, 'like')}
                          className="min-h-[46px] rounded-xl bg-[#1B1F27] hover:bg-emerald-950/60 border border-white/[0.08] hover:border-emerald-500/40 text-emerald-300 text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Check className="w-4 h-4" />
                          <span>{t('voteLike')}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="py-12 px-4 rounded-xl bg-[#0B0D11] border border-white/[0.06] text-center space-y-4">
                    <div className="space-y-1">
                      <p className="font-[var(--font-display)] text-lg font-semibold text-[#F4F5F7]">
                        {t('previewDeckComplete')}
                      </p>
                      <p className="text-xs text-[#A1A8B3]">
                        {t('previewDeckCompleteDesc')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2.5">
                      {historyIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleUndoPreview}
                          className="min-h-[42px] px-4 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Undo2 className="w-3.5 h-3.5" />
                          <span>{t('undoLastSwipe')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={resetPreview}
                        className="min-h-[42px] px-4 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{t('resetPreview')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenAuth('signup')}
                        className="min-h-[42px] px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs font-semibold transition-colors"
                      >
                        {t('startRealGroup')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* How It Works — Editorial 01 / 02 / 03 Grid */}
        <section id="how-it-works" className="border-t border-white/[0.07]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-10">
            <div className="max-w-2xl space-y-2">
              <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#F4F5F7]">
                {t('howTitle')}
              </h2>
              <p className="text-sm sm:text-base text-[#A1A8B3]">
                {t('howSubtitle')}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-2">
              <div className="space-y-3 border-t border-white/[0.08] pt-5">
                <span className="font-mono text-xs font-semibold text-amber-400">01</span>
                <h3 className="font-[var(--font-display)] text-lg font-semibold text-[#F4F5F7]">
                  {t('how1Title')}
                </h3>
                <p className="text-sm text-[#A1A8B3] leading-relaxed">
                  {t('how1Desc')}
                </p>
              </div>

              <div className="space-y-3 border-t border-white/[0.08] pt-5">
                <span className="font-mono text-xs font-semibold text-amber-400">02</span>
                <h3 className="font-[var(--font-display)] text-lg font-semibold text-[#F4F5F7]">
                  {t('how2Title')}
                </h3>
                <p className="text-sm text-[#A1A8B3] leading-relaxed">
                  {t('how2Desc')}
                </p>
              </div>

              <div className="space-y-3 border-t border-white/[0.08] pt-5">
                <span className="font-mono text-xs font-semibold text-amber-400">03</span>
                <h3 className="font-[var(--font-display)] text-lg font-semibold text-[#F4F5F7]">
                  {t('how3Title')}
                </h3>
                <p className="text-sm text-[#A1A8B3] leading-relaxed">
                  {t('how3Desc')}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Consensus Ranking Preview */}
        <section id="consensus" className="border-t border-white/[0.07] bg-[#0F1218]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-20 space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
                <h2 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#F4F5F7]">
                  {t('consensusTitle')}
                </h2>
                <p className="text-sm text-[#A1A8B3]">
                  {t('consensusSubtitle')}
                </p>
              </div>
              {Object.keys(previewVotes).length > 0 && (
                <button
                  type="button"
                  onClick={resetPreview}
                  className="self-start sm:self-auto min-h-[40px] px-3.5 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] inline-flex items-center gap-1.5 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t('resetPreviewVotes')}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {leaderboard.map((car) => {
                const myDecision = previewVotes[car.id];
                const isWant = myDecision === 'want';
                return (
                  <button
                    key={car.id}
                    type="button"
                    onClick={() => setInspectCar(car)}
                    className={`group text-left rounded-2xl overflow-hidden border transition-colors flex flex-col ${
                      isWant
                        ? 'bg-[#181B22] border-amber-500/45 hover:border-amber-400/70'
                        : 'bg-[#14171D] border-white/[0.08] hover:border-white/[0.16]'
                    }`}
                  >
                    <div className="relative aspect-[16/10] w-full bg-[#0B0D11] overflow-hidden">
                      <CarImage
                        src={car.images[0]}
                        alt={car.title}
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/45 pointer-events-none" />
                      <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                        <span className="tabular-nums text-base font-bold text-white">
                          {formatPrice(car.price, car.currency, t('priceOnRequest'))}
                        </span>
                        {isWant && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                            <span>{t('starred')}</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <h3 className="font-[var(--font-display)] text-sm font-semibold text-[#F4F5F7] line-clamp-1">
                          {car.title}
                        </h3>
                        <p className="text-xs text-[#A1A8B3] tabular-nums mt-1">
                          {car.year} · {car.mileageKm.toLocaleString()} km · {tEngine(car.engineType)}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-xs">
                        <span className="tabular-nums font-semibold text-[#F4F5F7]">
                          {car.voteScore} {Math.abs(car.voteScore) === 1 ? t('groupPt') : t('groupPts')}
                        </span>
                        <span className="tabular-nums text-[#707887]">
                          {t('wantCountLabel', { count: car.wantCount })} · {t('likeCountLabel', { count: car.likeCount })}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Mobile PWA Conversion Section */}
        <section id="install" className="border-t border-white/[0.07]">
          <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14 sm:py-16 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="max-w-xl space-y-2">
              <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
                {t('ctaTitle')}
              </h2>
              <p className="text-sm text-[#A1A8B3]">
                {t('ctaSubtitle')}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={signingIn}
                onClick={() => onOpenAuth('signup')}
                className="min-h-[46px] px-5 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold flex items-center gap-2 transition-colors whitespace-nowrap"
              >
                <LogIn className="w-4 h-4" />
                <span>{t('signInCreateAccountCta')}</span>
              </button>
              <PWAInstallButton />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/[0.07] py-6 px-5 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#707887]">
          <BrandMark />
          <div className="flex flex-wrap items-center justify-center gap-6">
            <a href="#live-preview" className="hover:text-[#F4F5F7] transition-colors">
              {t('footerPreview')}
            </a>
            <a href="#how-it-works" className="hover:text-[#F4F5F7] transition-colors">
              {t('footerWorkflow')}
            </a>
            <a href="#consensus" className="hover:text-[#F4F5F7] transition-colors">
              {t('footerRankings')}
            </a>
            <Link href="/legal" className="hover:text-[#F4F5F7] transition-colors">
              Legal · Privacy · Terms
            </Link>
          </div>
        </div>
      </footer>

      <CarDetailModal
        listing={inspectCar}
        myVote={inspectCar ? votesByListing[inspectCar.id] : undefined}
        canDelete={false}
        onClose={() => setInspectCar(null)}
        onVote={async (car, decision) => {
          handlePreviewVote(car, decision);
        }}
        onDelete={async () => {}}
      />

      <OfflineIndicator />
    </div>
  );
};
