import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Link2,
  Loader2,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CarListing,
  EngineType,
  ScrapedListingDraft,
  TransmissionType,
} from '../types';
import { createEditableDraftFromListing } from '../lib/listingUtils';
import { CarImage } from './CarImage';
import { useI18n } from '../i18n';

interface EditListingModalProps {
  listing: CarListing | null;
  onClose: () => void;
  onSaveEdit: (listingId: string, updatedDraft: ScrapedListingDraft) => Promise<void>;
}

const CURRENCY_SUGGESTIONS = [
  'EUR',
  'USD',
  'GBP',
  'PLN',
  'CHF',
  'SEK',
  'DKK',
  'NOK',
  'CZK',
  'HUF',
  'RON',
  'BGN',
];

export const EditListingModal: React.FC<EditListingModalProps> = ({
  listing,
  onClose,
  onSaveEdit,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [draft, setDraft] = useState<ScrapedListingDraft | null>(null);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newFeatureByCat, setNewFeatureByCat] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (listing) {
      setDraft(createEditableDraftFromListing(listing));
      setNewImageUrl('');
      setNewCategoryName('');
      setNewFeatureByCat({});
      setError(null);
    } else {
      setDraft(null);
    }
  }, [listing]);

  useEffect(() => {
    if (!listing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [listing, onClose]);

  if (!listing || !draft) return null;

  const handleAddImage = () => {
    const clean = newImageUrl.trim();
    if (!clean || draft.images.length >= 20) return;
    if (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('/')) {
      setDraft((d) => (d ? { ...d, images: [...d.images, clean] } : d));
      setNewImageUrl('');
    }
  };

  const handleAddCategory = () => {
    const clean = newCategoryName.trim().slice(0, 48);
    if (!clean || draft.categorizedFeatures.length >= 15) return;
    setDraft((d) =>
      d
        ? {
            ...d,
            categorizedFeatures: [
              ...d.categorizedFeatures,
              { category: clean, items: [] },
            ],
          }
        : d
    );
    setNewCategoryName('');
  };

  const handleAddFeatureItem = (catIdx: number) => {
    const raw = (newFeatureByCat[catIdx] || '').trim().slice(0, 80);
    if (!raw) return;
    setDraft((d) => {
      if (!d) return d;
      const next = d.categorizedFeatures.map((group, idx) => {
        if (idx !== catIdx || group.items.length >= 20) return group;
        return { ...group, items: [...group.items, raw] };
      });
      return { ...d, categorizedFeatures: next };
    });
    setNewFeatureByCat((prev) => ({ ...prev, [catIdx]: '' }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.title.trim()) {
      setError(t('errEnterTitle'));
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSaveEdit(listing.id, draft);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errSaveListing'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center"
        role="dialog"
        aria-modal="true"
        aria-label={t('editListingTitle')}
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
          transition={{ type: 'spring', stiffness: 330, damping: 32 }}
          className="relative z-10 w-full sm:max-w-2xl max-h-[92dvh] bg-[#14171D] border border-white/[0.1] rounded-t-3xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl pb-safe sm:pb-0"
        >
          <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#F4F5F7]">{t('editListingTitle')}</h2>
              <p className="text-xs text-[#A1A8B3]">{t('editListingSubtitle')}</p>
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

          <form
            id="edit-listing-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5"
          >
            {error && (
              <div className="rounded-xl bg-rose-950/60 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-200">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            {/* Photos */}
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#A1A8B3]">
                {t('photosCount', { count: draft.images.length })}
              </span>
              {draft.images.length > 0 && (
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {draft.images.map((img, i) => (
                    <div
                      key={`${img}-${i}`}
                      className="relative w-28 h-20 rounded-xl overflow-hidden bg-[#0B0D11] shrink-0 border border-white/[0.08]"
                    >
                      <CarImage
                        src={img}
                        alt={draft.title || 'Car photo'}
                        className="w-full h-full object-cover"
                      />
                      {i > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((d) => {
                              if (!d) return d;
                              const next = [...d.images];
                              const [chosen] = next.splice(i, 1);
                              next.unshift(chosen);
                              return { ...d, images: next };
                            })
                          }
                          className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/80 hover:bg-amber-400 hover:text-[#0B0D11] text-[10px] font-semibold text-white inline-flex items-center gap-0.5 transition-colors"
                          title={t('setAsCover')}
                        >
                          <Star className="w-2.5 h-2.5" />
                          <span>{t('setAsCover')}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((d) =>
                            d
                              ? { ...d, images: d.images.filter((_, idx) => idx !== i) }
                              : d
                          )
                        }
                        className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/80 hover:bg-rose-600 text-white flex items-center justify-center transition-colors"
                        aria-label={`${t('deleteLabel')} photo ${i + 1}`}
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
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddImage();
                    }
                  }}
                  placeholder={t('addPhotoPlaceholder')}
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-xs text-[#F4F5F7]"
                />
                <button
                  type="button"
                  onClick={handleAddImage}
                  className="min-h-[42px] px-3.5 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('addBtn')}</span>
                </button>
              </div>
            </div>

            {/* Core Vehicle Details */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="edit-title" className="text-xs text-[#A1A8B3]">
                  {t('titleLabel')}
                </label>
                <input
                  id="edit-title"
                  required
                  maxLength={180}
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft((d) => (d ? { ...d, title: e.target.value } : d))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-make" className="text-xs text-[#A1A8B3]">
                  {t('makeLabel')}
                </label>
                <input
                  id="edit-make"
                  maxLength={80}
                  type="text"
                  value={draft.make}
                  onChange={(e) => setDraft((d) => (d ? { ...d, make: e.target.value } : d))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-model" className="text-xs text-[#A1A8B3]">
                  {t('modelLabel')}
                </label>
                <input
                  id="edit-model"
                  maxLength={80}
                  type="text"
                  value={draft.model}
                  onChange={(e) => setDraft((d) => (d ? { ...d, model: e.target.value } : d))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-price" className="text-xs text-[#A1A8B3]">
                  {t('priceLabel', { currency: draft.currency || 'EUR' })}
                </label>
                <input
                  id="edit-price"
                  type="number"
                  min={0}
                  max={50000000}
                  value={draft.price}
                  onChange={(e) =>
                    setDraft((d) => (d ? { ...d, price: Number(e.target.value) } : d))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor="edit-currency" className="text-xs text-[#A1A8B3]">
                    {t('currencyLabel')}
                  </label>
                  <input
                    id="edit-currency"
                    list="edit-currency-list"
                    maxLength={12}
                    type="text"
                    value={draft.currency}
                    onChange={(e) =>
                      setDraft((d) =>
                        d ? { ...d, currency: e.target.value.toUpperCase() } : d
                      )
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                  />
                  <datalist id="edit-currency-list">
                    {CURRENCY_SUGGESTIONS.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label htmlFor="edit-year" className="text-xs text-[#A1A8B3]">
                    {t('yearLabel')}
                  </label>
                  <input
                    id="edit-year"
                    type="number"
                    min={1900}
                    max={2035}
                    value={draft.year}
                    onChange={(e) =>
                      setDraft((d) => (d ? { ...d, year: Number(e.target.value) } : d))
                    }
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-engine" className="text-xs text-[#A1A8B3]">
                  {t('engineType')}
                </label>
                <select
                  id="edit-engine"
                  value={draft.engineType}
                  onChange={(e) =>
                    setDraft((d) =>
                      d ? { ...d, engineType: e.target.value as EngineType } : d
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                >
                  {(
                    ['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other'] as EngineType[]
                  ).map((eng) => (
                    <option key={eng} value={eng}>
                      {tEngine(eng)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-transmission" className="text-xs text-[#A1A8B3]">
                  {t('transmission')}
                </label>
                <select
                  id="edit-transmission"
                  value={draft.transmission}
                  onChange={(e) =>
                    setDraft((d) =>
                      d
                        ? { ...d, transmission: e.target.value as TransmissionType }
                        : d
                    )
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                >
                  <option value="Automatic">{tTransmission('Automatic')}</option>
                  <option value="Manual">{tTransmission('Manual')}</option>
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-mileage" className="text-xs text-[#A1A8B3]">
                  {t('mileage')} (km)
                </label>
                <input
                  id="edit-mileage"
                  type="number"
                  min={0}
                  max={5000000}
                  value={draft.mileageKm}
                  onChange={(e) =>
                    setDraft((d) => (d ? { ...d, mileageKm: Number(e.target.value) } : d))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="edit-color" className="text-xs text-[#A1A8B3]">
                  {t('color')}
                </label>
                <input
                  id="edit-color"
                  maxLength={60}
                  type="text"
                  value={draft.color}
                  onChange={(e) => setDraft((d) => (d ? { ...d, color: e.target.value } : d))}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="edit-consumption" className="text-xs text-[#A1A8B3]">
                  {t('consumption')}
                </label>
                <input
                  id="edit-consumption"
                  maxLength={80}
                  type="text"
                  value={draft.fuelConsumption}
                  onChange={(e) =>
                    setDraft((d) => (d ? { ...d, fuelConsumption: e.target.value } : d))
                  }
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="edit-source-url" className="text-xs text-[#A1A8B3]">
                  {t('sourceUrlLabel')}
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-[#707887] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="edit-source-url"
                    maxLength={2000}
                    type="url"
                    value={draft.sourceUrl}
                    onChange={(e) =>
                      setDraft((d) => (d ? { ...d, sourceUrl: e.target.value } : d))
                    }
                    placeholder="https://..."
                    className="w-full min-h-[42px] pl-9 pr-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
                  />
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1">
                <label htmlFor="edit-description" className="text-xs text-[#A1A8B3]">
                  {t('description')}
                </label>
                <textarea
                  id="edit-description"
                  maxLength={5000}
                  rows={4}
                  value={draft.description}
                  onChange={(e) =>
                    setDraft((d) => (d ? { ...d, description: e.target.value } : d))
                  }
                  className="w-full p-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
                />
              </div>
            </div>

            {/* Categorized Features & Equipment */}
            <div className="space-y-3 pt-2 border-t border-white/[0.06]">
              <h3 className="text-xs font-semibold text-[#F4F5F7]">
                {t('featuresEquipment')}
              </h3>

              {draft.categorizedFeatures.map((group, catIdx) => (
                <div
                  key={catIdx}
                  className="rounded-xl bg-[#0B0D11] border border-white/[0.08] p-3.5 space-y-3"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={48}
                      aria-label={`${t('categoryPlaceholder')} ${catIdx + 1}`}
                      value={group.category}
                      onChange={(e) =>
                        setDraft((d) => {
                          if (!d) return d;
                          const next = d.categorizedFeatures.map((g, idx) =>
                            idx === catIdx ? { ...g, category: e.target.value } : g
                          );
                          return { ...d, categorizedFeatures: next };
                        })
                      }
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#14171D] border border-white/[0.08] text-xs font-semibold text-amber-300 focus:outline-none focus:border-amber-400/60"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((d) =>
                          d
                            ? {
                                ...d,
                                categorizedFeatures: d.categorizedFeatures.filter(
                                  (_, idx) => idx !== catIdx
                                ),
                              }
                            : d
                        )
                      }
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#14171D] border border-white/[0.08] hover:bg-rose-950/60 text-rose-300"
                      aria-label={`${t('deleteLabel')} ${group.category}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {group.items.length > 0 && (
                    <div className="space-y-1.5">
                      {group.items.map((item, itemIdx) => (
                        <div
                          key={itemIdx}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[#14171D] border border-white/[0.06] px-2.5 py-1.5"
                        >
                          <input
                            type="text"
                            maxLength={80}
                            aria-label={`${group.category} feature ${itemIdx + 1}`}
                            value={item}
                            onChange={(e) =>
                              setDraft((d) => {
                                if (!d) return d;
                                const next = d.categorizedFeatures.map((g, idx) => {
                                  if (idx !== catIdx) return g;
                                  const nextItems = g.items.map((it, ii) =>
                                    ii === itemIdx ? e.target.value : it
                                  );
                                  return { ...g, items: nextItems };
                                });
                                return { ...d, categorizedFeatures: next };
                              })
                            }
                            className="flex-1 bg-transparent text-xs text-[#D1D5DB] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((d) => {
                                if (!d) return d;
                                const next = d.categorizedFeatures.map((g, idx) =>
                                  idx === catIdx
                                    ? {
                                        ...g,
                                        items: g.items.filter((_, ii) => ii !== itemIdx),
                                      }
                                    : g
                                );
                                return { ...d, categorizedFeatures: next };
                              })
                            }
                            className="p-1 rounded text-[#707887] hover:text-rose-300"
                            aria-label={`${t('deleteLabel')} ${item}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex gap-2">
                    <input
                      type="text"
                      maxLength={80}
                      aria-label={`${group.category} ${t('addFeaturePlaceholder')}`}
                      value={newFeatureByCat[catIdx] || ''}
                      onChange={(e) =>
                        setNewFeatureByCat((prev) => ({
                          ...prev,
                          [catIdx]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddFeatureItem(catIdx);
                        }
                      }}
                      placeholder={t('addFeaturePlaceholder')}
                      className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#14171D] border border-white/[0.08] text-xs text-[#F4F5F7] placeholder:text-[#707887]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddFeatureItem(catIdx)}
                      className="min-h-[38px] px-3 rounded-lg bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('addBtn')}</span>
                    </button>
                  </div>
                </div>
              ))}

              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={48}
                  aria-label={t('categoryPlaceholder')}
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddCategory();
                    }
                  }}
                  placeholder={t('categoryPlaceholder')}
                  className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-xs text-[#F4F5F7] placeholder:text-[#707887]"
                />
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-medium text-[#F4F5F7] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('addCategoryBtn')}</span>
                </button>
              </div>
            </div>
          </form>

          <div className="p-4 bg-[#0B0D11] border-t border-white/[0.08] flex items-center gap-3 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] px-4 rounded-xl bg-[#1B1F27] border border-white/[0.08] text-sm font-medium text-[#F4F5F7]"
            >
              {t('cancel')}
            </button>
            <button
              type="submit"
              form="edit-listing-form"
              disabled={saving}
              className="flex-1 min-h-[46px] rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{t('saveChanges')}</span>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
