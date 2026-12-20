'use client';

import React, { useState } from 'react';
import { Bookmark, Loader2, RotateCcw, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type {
  EngineType,
  MarketFilterCriteria,
  MarketFilterOptions,
  MarketFilterPreset,
  MarketSortOption,
  SellerType,
  TransmissionType,
} from '../types';

interface AllCarsFilterDrawerProps {
  open: boolean;
  onClose: () => void;
  filters: MarketFilterCriteria;
  onChangeFilters: (next: MarketFilterCriteria) => void;
  onResetFilters: () => void;
  options: MarketFilterOptions | null;
  liveCount: number | null;
  counting: boolean;
  presets: MarketFilterPreset[];
  onSavePreset: (name: string) => Promise<void>;
  onDeletePreset: (id: string) => Promise<void>;
}

const ENGINE_TYPES: EngineType[] = [
  'Petrol',
  'Diesel',
  'Hybrid',
  'Plug-in Hybrid',
  'Electric',
  'Other',
];

const TRANSMISSIONS: TransmissionType[] = ['Automatic', 'Manual'];

const SELLER_TYPES: Array<{ id: SellerType; label: string }> = [
  { id: 'private', label: 'Private seller' },
  { id: 'dealer', label: 'Dealer / Lot' },
];

const SORT_OPTIONS: Array<{ id: MarketSortOption; label: string }> = [
  { id: 'newest', label: 'Newest listed' },
  { id: 'price_asc', label: 'Price: Low to high' },
  { id: 'price_desc', label: 'Price: High to low' },
  { id: 'year_desc', label: 'Newest year' },
  { id: 'mileage_asc', label: 'Lowest mileage' },
  { id: 'power_desc', label: 'Highest power' },
];

function toggleItem<T extends string>(list: T[] | undefined, value: T): T[] | undefined {
  const current = list ?? [];
  const next = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value];
  return next.length > 0 ? next : undefined;
}

function parseOptionalNum(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : undefined;
}

export const AllCarsFilterDrawer: React.FC<AllCarsFilterDrawerProps> = ({
  open,
  onClose,
  filters,
  onChangeFilters,
  onResetFilters,
  options,
  liveCount,
  counting,
  presets,
  onSavePreset,
  onDeletePreset,
}) => {
  const [presetName, setPresetName] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);

  if (!open) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = presetName.trim();
    if (!clean) return;
    setSavingPreset(true);
    try {
      await onSavePreset(clean);
      setPresetName('');
    } finally {
      setSavingPreset(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center md:justify-end bg-black/70 backdrop-blur-xs">
      <div className="w-full md:w-[440px] max-h-[90dvh] md:h-dvh md:max-h-dvh bg-[#0F131A] border-t md:border-t-0 md:border-l border-white/[0.1] rounded-t-3xl md:rounded-none flex flex-col overflow-hidden pb-safe md:pb-0">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal className="w-4 h-4 text-sky-300 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7]">
                Filter All cars
              </h2>
              <p className="text-xs text-[#A1A8B3] tabular-nums">
                {counting ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="w-3 h-3 animate-spin" /> Counting matches...
                  </span>
                ) : liveCount !== null ? (
                  `${liveCount.toLocaleString('en-US')} cars match`
                ) : (
                  'Ultimate filters'
                )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onResetFilters}
              className="min-h-[36px] px-2.5 rounded-lg text-xs font-medium text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.06] inline-flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close filters"
              className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#A1A8B3] hover:text-[#F4F5F7] hover:bg-white/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable filter body */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-5 py-4 space-y-5 text-sm">
          {/* Saved searches */}
          <div className="space-y-2.5 pb-4 border-b border-white/[0.06]">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#8C95A6] flex items-center gap-1.5">
              <Bookmark className="w-3.5 h-3.5 text-sky-300" />
              <span>Saved searches</span>
            </label>
            <form onSubmit={(e) => void handleSave(e)} className="flex gap-2">
              <input
                type="text"
                value={presetName}
                onChange={(e) => setPresetName(e.target.value)}
                placeholder="Save current filters as..."
                maxLength={50}
                className="flex-1 min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7787] focus:outline-none focus:border-sky-400/50"
              />
              <button
                type="submit"
                disabled={savingPreset || !presetName.trim()}
                className="min-h-[40px] px-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-[#07131D] text-xs font-bold disabled:opacity-40"
              >
                {savingPreset ? '...' : 'Save'}
              </button>
            </form>
            {presets.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {presets.map((preset) => (
                  <div
                    key={preset.id}
                    className="inline-flex items-center rounded-lg bg-[#161B24] border border-white/[0.08] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => onChangeFilters(preset.filters)}
                      className="px-2.5 py-1.5 text-xs text-[#F4F5F7] hover:bg-white/[0.06]"
                    >
                      {preset.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePreset(preset.id)}
                      aria-label={`Delete preset ${preset.name}`}
                      className="px-2 py-1.5 text-[#7E8796] hover:text-rose-300 hover:bg-white/[0.06]"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Search & Sort */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Keyword</span>
              <input
                type="text"
                value={filters.query || ''}
                onChange={(e) =>
                  onChangeFilters({ ...filters, query: e.target.value || undefined })
                }
                placeholder="e.g. X5, Octavia, hybrid"
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7787] focus:outline-none focus:border-sky-400/50"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Sort by</span>
              <select
                value={filters.sort || 'newest'}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    sort: e.target.value as MarketSortOption,
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7] focus:outline-none focus:border-sky-400/50"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Price, Year, Mileage */}
          <div className="space-y-3">
            <div>
              <span className="text-xs font-medium text-[#A1A8B3] block mb-1.5">
                Price (EUR)
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Min €"
                  value={filters.priceMin ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, priceMin: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Max €"
                  value={filters.priceMax ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, priceMax: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
              </div>
            </div>

            <div>
              <span className="text-xs font-medium text-[#A1A8B3] block mb-1.5">Year</span>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="From year"
                  value={filters.yearMin ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, yearMin: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="To year"
                  value={filters.yearMax ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, yearMax: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
              </div>
            </div>

            <div>
              <span className="text-xs font-medium text-[#A1A8B3] block mb-1.5">
                Mileage (km)
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Min km"
                  value={filters.mileageMin ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, mileageMin: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Max km"
                  value={filters.mileageMax ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, mileageMax: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
              </div>
            </div>
          </div>

          {/* Power & Engine displacement */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <span className="text-xs font-medium text-[#A1A8B3] block mb-1.5">
                Power (kW)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Min"
                  value={filters.powerKwMin ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, powerKwMin: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-2.5 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Max"
                  value={filters.powerKwMax ?? ''}
                  onChange={(e) =>
                    onChangeFilters({ ...filters, powerKwMax: parseOptionalNum(e.target.value) })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-2.5 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
              </div>
            </div>

            <div>
              <span className="text-xs font-medium text-[#A1A8B3] block mb-1.5">
                Engine size (L)
              </span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  placeholder="Min"
                  value={filters.displacementLMin ?? ''}
                  onChange={(e) =>
                    onChangeFilters({
                      ...filters,
                      displacementLMin: parseOptionalNum(e.target.value),
                    })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-2.5 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
                <input
                  type="number"
                  step="0.1"
                  inputMode="decimal"
                  placeholder="Max"
                  value={filters.displacementLMax ?? ''}
                  onChange={(e) =>
                    onChangeFilters({
                      ...filters,
                      displacementLMax: parseOptionalNum(e.target.value),
                    })
                  }
                  className="min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-2.5 text-xs tabular-nums text-[#F4F5F7] placeholder:text-[#6E7787]"
                />
              </div>
            </div>
          </div>

          {/* Fuel / Engine Type */}
          <div className="space-y-2">
            <span className="text-xs font-medium text-[#A1A8B3] block">Fuel / engine</span>
            <div className="flex flex-wrap gap-1.5">
              {ENGINE_TYPES.map((type) => {
                const active = filters.engineTypes?.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      onChangeFilters({
                        ...filters,
                        engineTypes: toggleItem(filters.engineTypes, type),
                      })
                    }
                    className={`min-h-[34px] px-3 rounded-lg border text-xs font-medium transition-colors ${
                      active
                        ? 'bg-sky-400/20 border-sky-400/50 text-sky-200'
                        : 'bg-[#161B24] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Gearbox & Seller type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#A1A8B3] block">Gearbox</span>
              <div className="flex gap-1.5">
                {TRANSMISSIONS.map((tr) => {
                  const active = filters.transmissions?.includes(tr);
                  return (
                    <button
                      key={tr}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          transmissions: toggleItem(filters.transmissions, tr),
                        })
                      }
                      className={`flex-1 min-h-[34px] px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                        active
                          ? 'bg-sky-400/20 border-sky-400/50 text-sky-200'
                          : 'bg-[#161B24] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {tr}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs font-medium text-[#A1A8B3] block">Seller type</span>
              <div className="flex gap-1.5">
                {SELLER_TYPES.map((st) => {
                  const active = filters.sellerTypes?.includes(st.id);
                  return (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          sellerTypes: toggleItem(filters.sellerTypes, st.id),
                        })
                      }
                      className={`flex-1 min-h-[34px] px-2 rounded-lg border text-xs font-medium transition-colors ${
                        active
                          ? 'bg-sky-400/20 border-sky-400/50 text-sky-200'
                          : 'bg-[#161B24] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {st.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Sources */}
          {options && options.sources.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-[#A1A8B3] block">Sites & dealers</span>
              <div className="flex flex-wrap gap-1.5">
                {options.sources.map((src) => {
                  const active = filters.sources?.includes(src.slug);
                  return (
                    <button
                      key={src.slug}
                      type="button"
                      onClick={() =>
                        onChangeFilters({
                          ...filters,
                          sources: toggleItem(filters.sources, src.slug),
                        })
                      }
                      className={`min-h-[34px] px-2.5 rounded-lg border text-xs font-medium transition-colors ${
                        active
                          ? 'bg-sky-400/20 border-sky-400/50 text-sky-200'
                          : 'bg-[#161B24] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
                      }`}
                    >
                      {src.displayName}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Make & Model */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Make</span>
              <select
                value={filters.makes?.[0] || ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    makes: e.target.value ? [e.target.value] : undefined,
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7]"
              >
                <option value="">Any make</option>
                {(options?.makes || []).map((make) => (
                  <option key={make} value={make}>
                    {make}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Model</span>
              <input
                type="text"
                value={filters.model || ''}
                onChange={(e) =>
                  onChangeFilters({ ...filters, model: e.target.value || undefined })
                }
                placeholder="Any model"
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7787]"
              />
            </label>
          </div>

          {/* Body Style, Drivetrain, Color, City */}
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Body style</span>
              <select
                value={filters.bodyStyles?.[0] || ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    bodyStyles: e.target.value ? [e.target.value] : undefined,
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7]"
              >
                <option value="">Any</option>
                {(options?.bodyStyles || []).map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Drivetrain</span>
              <select
                value={filters.drivetrains?.[0] || ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    drivetrains: e.target.value ? [e.target.value] : undefined,
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7]"
              >
                <option value="">Any</option>
                {(options?.drivetrains || []).map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Color</span>
              <select
                value={filters.colors?.[0] || ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    colors: e.target.value ? [e.target.value] : undefined,
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7]"
              >
                <option value="">Any</option>
                {(options?.colors || []).map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">City</span>
              <select
                value={filters.cities?.[0] || ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    cities: e.target.value ? [e.target.value] : undefined,
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7]"
              >
                <option value="">Any</option>
                {(options?.cities || []).map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Equipment keyword & posted window */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Equipment keyword</span>
              <input
                type="text"
                value={filters.featuresQuery || ''}
                onChange={(e) =>
                  onChangeFilters({ ...filters, featuresQuery: e.target.value || undefined })
                }
                placeholder="e.g. CarPlay, LED, heated"
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7] placeholder:text-[#6E7787]"
              />
            </label>
            <label className="space-y-1.5 block">
              <span className="text-xs font-medium text-[#A1A8B3]">Posted within</span>
              <select
                value={filters.postedWithinDays ?? ''}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    postedWithinDays: parseOptionalNum(e.target.value),
                  })
                }
                className="w-full min-h-[40px] rounded-xl bg-[#161B24] border border-white/[0.09] px-3 text-xs text-[#F4F5F7]"
              >
                <option value="">Any time</option>
                <option value="1">Last 24 hours</option>
                <option value="3">Last 3 days</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
              </select>
            </label>
          </div>

          {/* Boolean toggles */}
          <div className="space-y-2.5 pt-1">
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <span className="text-xs text-[#D6DAE2]">Has valid technical inspection (TA)</span>
              <input
                type="checkbox"
                checked={Boolean(filters.hasTaValid)}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    hasTaValid: e.target.checked ? true : undefined,
                  })
                }
                className="w-4 h-4 accent-sky-400"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <span className="text-xs text-[#D6DAE2]">Price drops only</span>
              <input
                type="checkbox"
                checked={Boolean(filters.onlyPriceDrops)}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    onlyPriceDrops: e.target.checked ? true : undefined,
                  })
                }
                className="w-4 h-4 accent-sky-400"
              />
            </label>
            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <span className="text-xs text-[#D6DAE2]">VIN listed</span>
              <input
                type="checkbox"
                checked={Boolean(filters.hasVin)}
                onChange={(e) =>
                  onChangeFilters({
                    ...filters,
                    hasVin: e.target.checked ? true : undefined,
                  })
                }
                className="w-4 h-4 accent-sky-400"
              />
            </label>
          </div>
        </div>

        {/* Footer CTA */}
        <div className="p-4 border-t border-white/[0.08] bg-[#0B0E14] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[46px] w-full rounded-xl bg-sky-400 hover:bg-sky-300 text-[#07131D] text-sm font-bold transition-colors tabular-nums"
          >
            {liveCount !== null
              ? `Show ${liveCount.toLocaleString('en-US')} cars`
              : 'Apply filters'}
          </button>
        </div>
      </div>
    </div>
  );
};
