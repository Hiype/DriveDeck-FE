import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Fuel,
  Gauge,
  Palette,
  Pencil,
  Settings2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { CarListing, ListingVote, VoteDecision } from '../types';
import { formatPrice } from '../lib/deckUtils';
import { CarImage } from './CarImage';
import { PriceChangeGraph } from './PriceChangeGraph';
import { useI18n } from '../i18n';

interface CarDetailModalProps {
  listing: CarListing | null;
  myVote?: ListingVote;
  canDelete: boolean;
  canEdit?: boolean;
  disableEscape?: boolean;
  onClose: () => void;
  onVote: (listing: CarListing, decision: VoteDecision) => Promise<void>;
  onEdit?: (listing: CarListing) => void;
  onDelete: (listingId: string) => Promise<void>;
}

export const CarDetailModal: React.FC<CarDetailModalProps> = ({
  listing,
  myVote,
  canDelete,
  canEdit = false,
  disableEscape = false,
  onClose,
  onVote,
  onEdit,
  onDelete,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [photoIdx, setPhotoIdx] = useState(0);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [priceHistory, setPriceHistory] = useState<{ priceEur: number; recordedAt: string }[]>([]);
  const [marketStats, setMarketStats] = useState<{
    ssComCreatedAt: string | null;
    uniqueViews: number;
    totalViews: number;
    likeCount: number;
    wantCount: number;
  } | null>(null);
  const [marketDataLoading, setMarketDataLoading] = useState(false);

  useEffect(() => {
    setPhotoIdx(0);
    setConfirmDelete(false);
  }, [listing?.id]);

  useEffect(() => {
    let cancelled = false;
    async function loadMarketData() {
      if (!listing?.sourceMarketListingId) {
        setPriceHistory([]);
        setMarketStats(null);
        return;
      }
      setMarketDataLoading(true);
      try {
        const base = `/api/market/listings/${encodeURIComponent(listing.sourceMarketListingId)}`;
        const [statsRes, histRes] = await Promise.all([
          fetch(`${base}/stats`),
          fetch(`${base}/price-history`),
        ]);
        if (cancelled) return;
        const statsJson = await statsRes.json();
        const histJson = await histRes.json();
        if (statsJson.ok) setMarketStats(statsJson);
        if (histJson.ok) setPriceHistory(histJson.points ?? []);
      } catch {
        // Non-fatal: market enrichment is optional.
      } finally {
        if (!cancelled) setMarketDataLoading(false);
      }
    }
    loadMarketData();
    return () => {
      cancelled = true;
    };
  }, [listing?.sourceMarketListingId]);

  async function recordView(viewType: 'description' | 'next_image') {
    if (!listing?.sourceMarketListingId) return;
    try {
      await fetch('/api/market/listings/view', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          viewType,
          listingId: listing.sourceMarketListingId,
          listingType: 'market',
        }),
      });
    } catch {
      // Non-fatal.
    }
  }

  useEffect(() => {
    if (!listing || disableEscape) return;
    recordView('description');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [listing, disableEscape, onClose]);

  if (!listing) return null;

  const images = listing.images.length > 0 ? listing.images : [''];
  const isInactive = listing.isActive === false;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label={listing.title}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm"
        />

        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 32 }}
          className={`relative z-10 w-full sm:max-w-3xl max-h-[92dvh] bg-[#14171D] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl pb-safe sm:pb-0 ${
            isInactive ? 'opacity-85' : ''
          }`}
        >
          {/* Photo Header */}
          <div className="relative h-64 sm:h-80 bg-[#0B0D11] shrink-0">
            <CarImage
              src={images[photoIdx]}
              alt={listing.title}
              className={`w-full h-full object-cover ${isInactive ? 'grayscale' : ''}`}
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#14171D] via-transparent to-black/60 pointer-events-none" />

            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/60 hover:bg-black/85 border border-white/15 text-white transition-colors"
              aria-label={t('closeDetails')}
            >
              <X className="w-5 h-5" />
            </button>

            <div className="absolute top-4 left-4 flex flex-wrap items-center gap-2 sm:gap-3 pr-14">
              <span className="tabular-nums text-lg sm:text-xl font-bold text-white bg-black/60 px-3 py-1.5 rounded-xl backdrop-blur-sm">
                {formatPrice(listing.price, listing.currency, t('priceOnRequest'))}
              </span>
              <span className="text-xs font-medium text-[#D1D5DB] bg-black/60 px-3 py-2 rounded-xl backdrop-blur-sm">
                {tEngine(listing.engineType)}
              </span>
              {isInactive && (
                <span className="text-xs font-semibold text-rose-200 bg-rose-950/90 border border-rose-500/30 px-2.5 py-1.5 rounded-xl">
                  Sold / removed
                </span>
              )}
            </div>

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setPhotoIdx((i) => (i > 0 ? i - 1 : images.length - 1))}
                  className="absolute left-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-white transition-colors"
                  aria-label={t('prevPhoto')}
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPhotoIdx((i) => (i < images.length - 1 ? i + 1 : 0));
                    recordView('next_image');
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-black/55 hover:bg-black/80 text-white transition-colors"
                  aria-label={t('nextPhoto')}
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <div className="absolute bottom-3 right-4 tabular-nums font-mono text-xs bg-black/65 text-white px-2.5 py-1 rounded-lg">
                  {photoIdx + 1} / {images.length}
                </div>
              </>
            )}
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain p-5 sm:p-7 space-y-6">
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {images.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setPhotoIdx(i)}
                    aria-label={`View photo ${i + 1}`}
                    className={`w-16 h-12 rounded-lg overflow-hidden shrink-0 transition-opacity ${
                      i === photoIdx
                        ? 'ring-2 ring-amber-400 opacity-100'
                        : 'opacity-50 hover:opacity-85'
                    }`}
                  >
                    <CarImage
                      src={img}
                      alt={`${listing.title} photo ${i + 1}`}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Title & Vote Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-[var(--font-display)] text-2xl font-bold text-[#F4F5F7]">
                  {listing.title}
                </h2>
                {(listing.make || listing.model) && (
                  <p className="text-xs font-medium text-amber-300/90 mt-0.5 tabular-nums">
                    {[listing.year, listing.make, listing.model].filter(Boolean).join(' · ')}
                  </p>
                )}
                <p className="text-xs text-[#A1A8B3] mt-1 tabular-nums">
                  {t('addedByStats', {
                    name: listing.addedByName,
                    score: listing.voteScore,
                    want: listing.wantCount,
                    like: listing.likeCount,
                  })}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onVote(listing, 'pass')}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    myVote?.decision === 'pass'
                      ? 'bg-rose-600/25 border-rose-500/50 text-rose-200'
                      : 'bg-[#1B1F27] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                  }`}
                >
                  <X className="w-4 h-4" />
                  <span>{t('votePass')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onVote(listing, 'like')}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
                    myVote?.decision === 'like'
                      ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-200'
                      : 'bg-[#1B1F27] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  <span>{t('voteLike')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onVote(listing, 'want')}
                  className={`min-h-[42px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                    myVote?.decision === 'want'
                      ? 'bg-amber-500 text-[#0B0D11]'
                      : 'bg-[#1B1F27] border border-white/[0.08] text-amber-300 hover:bg-[#222732]'
                  }`}
                >
                  <Star
                    className={`w-4 h-4 ${
                      myVote?.decision === 'want' ? 'fill-[#0B0D11]' : ''
                    }`}
                  />
                  <span>{t('voteWant')}</span>
                </button>
              </div>
            </div>

            {/* Clean specification strip */}
            <div className="rounded-xl bg-[#0B0D11] border border-white/[0.08] p-4 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-[#707887]">
                  <Gauge className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('mileage')}</span>
                </div>
                <div className="tabular-nums text-sm font-semibold text-[#F4F5F7] mt-1">
                  {listing.mileageKm.toLocaleString()} km
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs text-[#707887]">
                  <Settings2 className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('transmission')}</span>
                </div>
                <div className="text-sm font-semibold text-[#F4F5F7] mt-1">
                  {tTransmission(listing.transmission)}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs text-[#707887]">
                  <Palette className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('color')}</span>
                </div>
                <div className="text-sm font-semibold text-[#F4F5F7] mt-1 truncate">
                  {listing.color || t('unspecified')}
                </div>
              </div>

              <div>
                <div className="flex items-center gap-1.5 text-xs text-[#707887]">
                  <Fuel className="w-3.5 h-3.5 text-amber-400" />
                  <span>{t('consumption')}</span>
                </div>
                <div className="text-sm font-semibold text-[#F4F5F7] mt-1 leading-snug">
                  {listing.fuelConsumption || t('notListed')}
                </div>
              </div>
            </div>

            {/* Description */}
            {listing.description && (
              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#F4F5F7]">{t('description')}</h3>
                <p className="text-sm text-[#A1A8B3] leading-relaxed whitespace-pre-line">
                  {listing.description}
                </p>
              </div>
            )}

            {/* Categorized Features — clean unboxed equipment list (no pill badge spam) */}
              {listing.categorizedFeatures.length > 0 && (
                <div className="space-y-4 pt-2 border-t border-white/[0.06]">
                  <h3 className="text-sm font-semibold text-[#F4F5F7]">{t('featuresEquipment')}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    {listing.categorizedFeatures.map((group, idx) => (
                      <div key={idx} className="space-y-2">
                        <h4 className="text-xs font-semibold text-amber-400">{group.category}</h4>
                        <ul className="space-y-1.5 text-xs text-[#D1D5DB]">
                          {group.items.map((item, itemIdx) => (
                            <li key={itemIdx} className="flex items-start gap-2">
                              <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                              <span>{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Price change graph between description/features and the original listing link */}
              {listing.sourceMarketListingId ? (
                <PriceChangeGraph
                  points={priceHistory}
                  emptySince={marketStats?.ssComCreatedAt ?? null}
                  currency={listing.currency}
                />
              ) : null}
            </div>

            {/* Bottom Bar: Admin Edit / Delete + Link to Original Listing */}
          <div className="p-4 sm:px-6 bg-[#0B0D11] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pb-safe">
            {canEdit && onEdit && !confirmDelete && (
              <button
                type="button"
                onClick={() => onEdit(listing)}
                className="min-h-[44px] px-3.5 rounded-xl bg-[#14171D] border border-white/[0.08] hover:border-amber-400/50 hover:bg-[#1B1F27] text-amber-300 text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <Pencil className="w-4 h-4" />
                <span>{t('editListingBtn')}</span>
              </button>
            )}

            {canDelete &&
              (confirmDelete ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDelete(listing.id);
                      onClose();
                    }}
                    className="min-h-[44px] px-3.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold transition-colors"
                  >
                    {t('confirmDelete')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="min-h-[44px] px-3 rounded-xl bg-[#1B1F27] text-[#A1A8B3] text-xs font-medium"
                  >
                    {t('cancel')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#14171D] border border-white/[0.08] hover:bg-rose-950/60 text-rose-300 text-xs font-medium flex items-center gap-1.5 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{t('deleteLabel')}</span>
                </button>
              ))}

            {listing.sourceUrl ? (
              <a
                href={listing.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[46px] px-5 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
              >
                <span>{t('openOriginalListing')}</span>
                <ExternalLink className="w-4 h-4" />
              </a>
            ) : (
              <div className="flex-1 text-right text-xs text-[#707887]">
                {t('addedViaScreenshot')}
              </div>
            )}

            {/* Subtle meta row under the original listing button */}
            <div className="border-t border-white/[0.06] bg-[#0B0D11] pt-3 pb-safe">
              <div className="flex flex-wrap items-center gap-4 text-xs text-[#707887]">
                {marketStats?.ssComCreatedAt && (
                  <span>
                    ss.com listed: {new Date(marketStats.ssComCreatedAt).toLocaleDateString(
                      undefined,
                      { day: 'numeric', month: 'short', year: 'numeric' },
                    )}
                  </span>
                )}
                <span>
                  {marketStats?.uniqueViews ?? 0} unique · {marketStats?.totalViews ?? 0} total
                  views
                </span>
                <span>
                  {marketStats?.likeCount ?? listing.likeCount} likes ·{' '}
                  {marketStats?.wantCount ?? listing.wantCount} want
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
