import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  ImagePlus,
  Link2,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CarListing,
  EngineType,
  ScrapedListingDraft,
  TransmissionType,
} from '../types';
import { formatPrice } from '../lib/deckUtils';
import {
  findDuplicateByUrl,
  findDuplicateListing,
  type DuplicateMatch,
} from '../lib/duplicateUtils';
import { CarImage } from './CarImage';
import { useI18n } from '../i18n';

interface AddListingModalProps {
  open: boolean;
  initialUrl?: string;
  existingListings?: CarListing[];
  onClose: () => void;
  onSaveListing: (draft: ScrapedListingDraft) => Promise<void>;
  onOpenExistingListing?: (listing: CarListing) => void;
}

const EMPTY_DRAFT: ScrapedListingDraft = {
  title: '',
  make: '',
  model: '',
  year: 2022,
  price: 0,
  currency: 'EUR',
  engineType: 'Petrol',
  transmission: 'Automatic',
  mileageKm: 0,
  color: '',
  fuelConsumption: '',
  description: '',
  images: [],
  categorizedFeatures: [],
  sourceUrl: '',
};

async function fileToBase64(file: File): Promise<{ data: string; mimeType: string; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
      resolve({
        data: base64,
        mimeType: file.type || 'image/jpeg',
        dataUrl: result,
      });
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export const AddListingModal: React.FC<AddListingModalProps> = ({
  open,
  initialUrl = '',
  existingListings = [],
  onClose,
  onSaveListing,
  onOpenExistingListing,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [step, setStep] = useState<'url' | 'screenshot' | 'preview'>('url');
  const [urlInput, setUrlInput] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ScrapedListingDraft>(EMPTY_DRAFT);
  const [screenshots, setScreenshots] = useState<
    Array<{ data: string; mimeType: string; dataUrl: string; name: string }>
  >([]);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setError(null);
      setScreenshots([]);
      if (initialUrl) {
        setUrlInput(initialUrl);
        setStep('url');
      } else {
        setUrlInput('');
        setDraft(EMPTY_DRAFT);
        setStep('url');
      }
    }
  }, [open, initialUrl]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const runScrape = async (targetUrl: string) => {
    const clean = targetUrl.trim();
    if (!clean) {
      setError(t('errPasteUrl'));
      return;
    }
    setError(null);
    setLoading(true);
    setLoadingMsg(t('fetchingSpecs'));

    try {
      const res = await fetch('/api/scrape-listing', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: clean }),
      });
      const json = await res.json();

      if (!res.ok) {
        setError(json.error || t('errScrapeFailed'));
        return;
      }

      if (json.needsScreenshot) {
        setError(json.message || t('errSiteBlocked'));
        setDraft({
          ...EMPTY_DRAFT,
          sourceUrl: clean,
          images: Array.isArray(json.partialImages) ? json.partialImages : [],
        });
        setStep('screenshot');
        return;
      }

      if (json.listing) {
        setDraft(json.listing);
        setStep('preview');
      }
    } catch {
      setError(t('errScraperNetwork'));
      setDraft({ ...EMPTY_DRAFT, sourceUrl: clean });
      setStep('screenshot');
    } finally {
      setLoading(false);
    }
  };

  const urlDuplicateMatch = useMemo<DuplicateMatch | null>(() => {
    const match = findDuplicateByUrl(urlInput, existingListings);
    return match ? { matchType: 'exact-url', listing: match } : null;
  }, [urlInput, existingListings]);

  const previewDuplicateMatch = useMemo<DuplicateMatch | null>(
    () => findDuplicateListing(draft, existingListings),
    [draft, existingListings]
  );

  useEffect(() => {
    if (open && initialUrl) {
      if (findDuplicateByUrl(initialUrl, existingListings)) {
        return;
      }
      runScrape(initialUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialUrl]);

  const handleScreenshotSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4);
    e.target.value = '';
    if (files.length === 0) return;
    setError(null);
    const encoded = await Promise.all(
      files.map(async (f) => ({
        ...(await fileToBase64(f)),
        name: f.name,
      }))
    );
    setScreenshots((prev) => [...prev, ...encoded].slice(0, 4));
  };

  const runScreenshotExtraction = async () => {
    if (screenshots.length === 0) {
      setError(t('errSelectScreenshot'));
      return;
    }
    setError(null);
    setLoading(true);
    setLoadingMsg(t('readingScreenshots'));

    try {
      const res = await fetch('/api/scrape-screenshots', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceUrl: urlInput.trim(),
          screenshots: screenshots.map((s) => ({ data: s.data, mimeType: s.mimeType })),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('errReadScreenshots'));
        return;
      }
      if (json.listing) {
        setDraft(json.listing);
        setStep('preview');
      }
    } catch {
      setError(t('errProcessScreenshots'));
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setError(t('errEnterTitle'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveListing(draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errSaveListing'));
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label={t('addListingTitle')}
      >
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/75 backdrop-blur-sm"
        />

        <motion.div
          initial={{ y: '100%', opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: '100%', opacity: 0 }}
          transition={{ type: 'spring', stiffness: 330, damping: 32 }}
          className="relative z-10 w-full sm:max-w-xl max-h-[92dvh] bg-[#14171D] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl pb-safe sm:pb-0"
        >
          <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#F4F5F7]">{t('addListingTitle')}</h2>
              <p className="text-xs text-[#A1A8B3]">
                {step === 'url' && t('stepUrlDesc')}
                {step === 'screenshot' && t('stepScreenshotDesc')}
                {step === 'preview' && t('stepPreviewDesc')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.05]"
              aria-label={t('closeModal')}
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-4">
            {error && (
              <div className="rounded-xl bg-amber-950/60 border border-amber-500/30 p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" />
                <span>{error}</span>
              </div>
            )}

            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center text-center space-y-3">
                <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
                <p className="text-sm font-medium text-[#F4F5F7]">
                  {loadingMsg || t('extractingDefault')}
                </p>
                <p className="text-xs text-[#A1A8B3]">
                  {t('readingDetailsSub')}
                </p>
              </div>
            ) : step === 'url' ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="listing-url-input" className="text-xs font-medium text-[#A1A8B3]">
                    {t('carAdUrl')}
                  </label>
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-[#707887] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="listing-url-input"
                      type="url"
                      value={urlInput}
                      onChange={(e) => setUrlInput(e.target.value)}
                      placeholder="https://www.autoscout24.com/offers/..."
                      className="w-full min-h-[48px] pl-10 pr-4 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                    />
                  </div>
                </div>

                {urlDuplicateMatch && (
                  <DuplicateWarningCard
                    match={urlDuplicateMatch}
                    onViewExisting={onOpenExistingListing}
                  />
                )}

                <button
                  type="button"
                  onClick={() => runScrape(urlInput)}
                  className="w-full min-h-[48px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold transition-colors"
                >
                  {t('extractListingDetails')}
                </button>

                <div className="pt-2 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setStep('screenshot')}
                    className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-amber-400 hover:bg-white/[0.04] flex items-center gap-1.5 transition-colors"
                  >
                    <ImagePlus className="w-4 h-4" />
                    <span>{t('uploadScreenshotsInstead')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft({ ...EMPTY_DRAFT, sourceUrl: urlInput.trim() });
                      setStep('preview');
                    }}
                    className="min-h-[44px] px-3 rounded-xl text-xs font-medium text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.04] transition-colors"
                  >
                    {t('enterManually')}
                  </button>
                </div>
              </div>
            ) : step === 'screenshot' ? (
              <div className="space-y-4">
                <label className="block rounded-2xl bg-[#0B0D11] border border-dashed border-white/[0.15] hover:border-amber-400/50 p-6 text-center cursor-pointer transition-colors">
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    onChange={handleScreenshotSelect}
                    className="hidden"
                  />
                  <ImagePlus className="w-8 h-8 text-amber-400 mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#F4F5F7]">
                    {t('selectScreenshots')}
                  </p>
                  <p className="text-xs text-[#A1A8B3] mt-1">
                    {t('selectScreenshotsSub')}
                  </p>
                </label>

                {screenshots.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5">
                    {screenshots.map((shot, idx) => (
                      <div key={idx} className="relative h-28 rounded-xl overflow-hidden bg-[#0B0D11]">
                        <img
                          src={shot.dataUrl}
                          alt={shot.name}
                          className="w-full h-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setScreenshots((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/75 text-white flex items-center justify-center"
                          aria-label={t('deleteLabel')}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex gap-2.5">
                  <button
                    type="button"
                    onClick={() => setStep('url')}
                    className="min-h-[46px] px-4 rounded-xl bg-[#1B1F27] border border-white/[0.08] text-sm font-medium text-[#F4F5F7]"
                  >
                    {t('back')}
                  </button>
                  <button
                    type="button"
                    onClick={runScreenshotExtraction}
                    disabled={screenshots.length === 0}
                    className="flex-1 min-h-[46px] rounded-xl bg-[#F4F5F7] hover:bg-white disabled:opacity-40 text-[#0B0D11] text-sm font-semibold transition-colors"
                  >
                    {t('readScreenshotsBtn')}
                  </button>
                </div>
              </div>
            ) : (
              <form id="save-listing-form" onSubmit={handleSave} className="space-y-4">
                {previewDuplicateMatch && (
                  <DuplicateWarningCard
                    match={previewDuplicateMatch}
                    onViewExisting={onOpenExistingListing}
                  />
                )}

                <div className="space-y-2">
                  <span className="text-xs font-medium text-[#A1A8B3]">
                    {t('photosCount', { count: draft.images.length })}
                  </span>
                  {draft.images.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {draft.images.map((img, i) => (
                        <div key={i} className="relative w-24 h-18 rounded-xl overflow-hidden bg-[#0B0D11] shrink-0">
                          <CarImage src={img} alt={draft.title || 'Car photo'} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((d) => ({
                                ...d,
                                images: d.images.filter((_, idx) => idx !== i),
                              }))
                            }
                            className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center"
                            aria-label={t('deleteLabel')}
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="url"
                      aria-label={t('addPhotoPlaceholder')}
                      value={newImageUrl}
                      onChange={(e) => setNewImageUrl(e.target.value)}
                      placeholder={t('addPhotoPlaceholder')}
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-xs text-[#F4F5F7]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newImageUrl.trim().startsWith('http')) {
                          setDraft((d) => ({ ...d, images: [...d.images, newImageUrl.trim()] }));
                          setNewImageUrl('');
                        }
                      }}
                      className="min-h-[40px] px-3 rounded-xl bg-[#1B1F27] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('addBtn')}</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="draft-title" className="text-xs text-[#A1A8B3]">
                      {t('titleLabel')}
                    </label>
                    <input
                      id="draft-title"
                      required
                      type="text"
                      value={draft.title}
                      onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="draft-price" className="text-xs text-[#A1A8B3]">
                      {t('priceLabel', { currency: draft.currency })}
                    </label>
                    <input
                      id="draft-price"
                      type="number"
                      min={0}
                      value={draft.price}
                      onChange={(e) => setDraft((d) => ({ ...d, price: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="draft-year" className="text-xs text-[#A1A8B3]">
                      {t('yearLabel')}
                    </label>
                    <input
                      id="draft-year"
                      type="number"
                      min={1900}
                      max={2035}
                      value={draft.year}
                      onChange={(e) => setDraft((d) => ({ ...d, year: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="draft-engine" className="text-xs text-[#A1A8B3]">
                      {t('engineType')}
                    </label>
                    <select
                      id="draft-engine"
                      value={draft.engineType}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, engineType: e.target.value as EngineType }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    >
                      {(['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other'] as EngineType[]).map(
                        (eng) => (
                          <option key={eng} value={eng}>
                            {tEngine(eng)}
                          </option>
                        )
                      )}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="draft-transmission" className="text-xs text-[#A1A8B3]">
                      {t('transmission')}
                    </label>
                    <select
                      id="draft-transmission"
                      value={draft.transmission}
                      onChange={(e) =>
                        setDraft((d) => ({
                          ...d,
                          transmission: e.target.value as TransmissionType,
                        }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    >
                      <option value="Automatic">{tTransmission('Automatic')}</option>
                      <option value="Manual">{tTransmission('Manual')}</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="draft-mileage" className="text-xs text-[#A1A8B3]">
                      {t('mileage')} (km)
                    </label>
                    <input
                      id="draft-mileage"
                      type="number"
                      min={0}
                      value={draft.mileageKm}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, mileageKm: Number(e.target.value) }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                    />
                  </div>

                  <div className="space-y-1">
                    <label htmlFor="draft-color" className="text-xs text-[#A1A8B3]">
                      {t('color')}
                    </label>
                    <input
                      id="draft-color"
                      type="text"
                      value={draft.color}
                      onChange={(e) => setDraft((d) => ({ ...d, color: e.target.value }))}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="draft-consumption" className="text-xs text-[#A1A8B3]">
                      {t('consumption')}
                    </label>
                    <input
                      id="draft-consumption"
                      type="text"
                      value={draft.fuelConsumption}
                      onChange={(e) =>
                        setDraft((d) => ({ ...d, fuelConsumption: e.target.value }))
                      }
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    />
                  </div>

                  <div className="sm:col-span-2 space-y-1">
                    <label htmlFor="draft-description" className="text-xs text-[#A1A8B3]">
                      {t('description')}
                    </label>
                    <textarea
                      id="draft-description"
                      rows={3}
                      value={draft.description}
                      onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                      className="w-full p-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
                    />
                  </div>
                </div>
              </form>
            )}
          </div>

          {step === 'preview' && !loading && (
            <div className="p-4 bg-[#0B0D11] border-t border-white/[0.08] flex items-center gap-3 pb-safe">
              <button
                type="button"
                onClick={() => setStep('url')}
                className="min-h-[46px] px-4 rounded-xl bg-[#1B1F27] border border-white/[0.08] text-sm font-medium text-[#F4F5F7]"
              >
                {t('startOver')}
              </button>
              <button
                type="submit"
                form="save-listing-form"
                disabled={saving}
                className="flex-1 min-h-[46px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>{t('addToGroupDeck')}</span>
              </button>
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

interface DuplicateWarningCardProps {
  match: DuplicateMatch;
  onViewExisting?: (listing: CarListing) => void;
}

const DuplicateWarningCard: React.FC<DuplicateWarningCardProps> = ({
  match,
  onViewExisting,
}) => {
  const { t } = useI18n();
  const { listing, matchType } = match;
  const isExact = matchType === 'exact-url';

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-3.5 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-amber-200">
            {isExact ? t('duplicateUrlTitle') : t('possibleDuplicateTitle')}
          </p>
          <p className="text-xs text-amber-100/80 mt-0.5">
            {isExact
              ? t('duplicateUrlDesc', { name: listing.addedByName })
              : t('possibleDuplicateDesc', { name: listing.addedByName })}
          </p>
        </div>
      </div>

      <div className="rounded-xl bg-[#0B0D11]/90 border border-white/[0.08] p-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <div className="w-16 h-12 rounded-lg overflow-hidden bg-[#14171D] shrink-0">
            <CarImage
              src={listing.images[0] || ''}
              alt={listing.title}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-[#F4F5F7] truncate">
              {listing.title}
            </p>
            <p className="text-[11px] text-[#A1A8B3] tabular-nums mt-0.5 truncate">
              {t('duplicateVoteSummary', {
                price: formatPrice(listing.price, listing.currency, t('priceOnRequest')),
                mileage: listing.mileageKm.toLocaleString(),
                score: listing.voteScore,
              })}
            </p>
          </div>
        </div>
        {onViewExisting && (
          <button
            type="button"
            onClick={() => onViewExisting(listing)}
            className="w-full sm:w-auto min-h-[40px] sm:min-h-[38px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-[#0B0D11] text-xs font-bold shrink-0 inline-flex items-center justify-center gap-1 transition-colors"
          >
            <span>{t('viewExistingCar')}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </div>
  );
};

