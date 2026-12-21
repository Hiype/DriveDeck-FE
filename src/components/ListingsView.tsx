import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowUpDown,
  Check,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import type {
  CarListing,
  EngineType,
  ListingVote,
  TransmissionType,
} from '../types';
import {
  filterAndSortListings,
  formatPrice,
  type SortOption,
  type VoteFilterOption,
} from '../lib/deckUtils';
import { CarImage } from './CarImage';
import { useI18n } from '../i18n';

interface ListingsViewProps {
  listings: CarListing[];
  votesByListing: Record<string, ListingVote>;
  searchQuery: string;
  voteFilter: VoteFilterOption;
  sortBy: SortOption;
  onSearchQueryChange: (value: string) => void;
  onVoteFilterChange: (value: VoteFilterOption) => void;
  onSortChange: (value: SortOption) => void;
  onSelectListing: (listing: CarListing) => void;
  onOpenAddListing: () => void;
}

const ENGINE_OPTIONS: Array<EngineType | 'All'> = [
  'All',
  'Petrol',
  'Diesel',
  'Hybrid',
  'Plug-in Hybrid',
  'Electric',
  'Other',
];

const TRANSMISSION_OPTIONS: Array<TransmissionType | 'All'> = [
  'All',
  'Automatic',
  'Manual',
];

type QuickPreset = 'all' | 'want' | 'unvoted' | 'electric' | 'automatic';

export const ListingsView: React.FC<ListingsViewProps> = ({
  listings,
  votesByListing,
  searchQuery,
  voteFilter,
  sortBy,
  onSearchQueryChange,
  onVoteFilterChange,
  onSortChange,
  onSelectListing,
  onOpenAddListing,
}) => {
  const { t, tEngine, tTransmission } = useI18n();
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [transmission, setTransmission] = useState<TransmissionType | 'All'>('All');
  const [engineType, setEngineType] = useState<EngineType | 'All'>('All');
  const [colorFilter, setColorFilter] = useState<string>('All');

  const [minYear, setMinYear] = useState<string>('');
  const [maxYear, setMaxYear] = useState<string>('');
  const [minPrice, setMinPrice] = useState<string>('');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [maxMileage, setMaxMileage] = useState<string>('');


  const availableColors = useMemo(() => {
    const set = new Set<string>();
    listings.forEach((l) => {
      if (l.color && l.color !== 'Unspecified') set.add(l.color);
    });
    return ['All', ...Array.from(set).sort()];
  }, [listings]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (transmission !== 'All') count++;
    if (engineType !== 'All') count++;
    if (colorFilter !== 'All') count++;
    if (voteFilter !== 'all') count++;
    if (minYear || maxYear) count++;
    if (minPrice || maxPrice) count++;
    if (maxMileage) count++;
    return count;
  }, [
    transmission,
    engineType,
    colorFilter,
    voteFilter,
    minYear,
    maxYear,
    minPrice,
    maxPrice,
    maxMileage,
  ]);

  const resetFilters = () => {
    onSearchQueryChange('');
    setTransmission('All');
    setEngineType('All');
    setColorFilter('All');
    onVoteFilterChange('all');
    setMinYear('');
    setMaxYear('');
    setMinPrice('');
    setMaxPrice('');
    setMaxMileage('');
  };

  const activeQuickPreset: QuickPreset | null = useMemo(() => {
    if (
      transmission === 'All' &&
      engineType === 'All' &&
      colorFilter === 'All' &&
      voteFilter === 'all' &&
      !minYear &&
      !maxYear &&
      !minPrice &&
      !maxPrice &&
      !maxMileage
    ) {
      return 'all';
    }
    if (voteFilter === 'want' && engineType === 'All' && transmission === 'All') return 'want';
    if (voteFilter === 'unvoted' && engineType === 'All' && transmission === 'All') return 'unvoted';
    if (engineType === 'Electric' && voteFilter === 'all' && transmission === 'All') return 'electric';
    if (transmission === 'Automatic' && engineType === 'All' && voteFilter === 'all') return 'automatic';
    return null;
  }, [transmission, engineType, colorFilter, voteFilter, minYear, maxYear, minPrice, maxPrice, maxMileage]);

  const applyQuickPreset = (preset: QuickPreset) => {
    setColorFilter('All');
    setMinYear('');
    setMaxYear('');
    setMinPrice('');
    setMaxPrice('');
    setMaxMileage('');
    if (preset === 'all') {
      setTransmission('All');
      setEngineType('All');
      onVoteFilterChange('all');
    } else if (preset === 'want') {
      setTransmission('All');
      setEngineType('All');
      onVoteFilterChange('want');
    } else if (preset === 'unvoted') {
      setTransmission('All');
      setEngineType('All');
      onVoteFilterChange('unvoted');
    } else if (preset === 'electric') {
      setTransmission('All');
      setEngineType('Electric');
      onVoteFilterChange('all');
    } else if (preset === 'automatic') {
      setTransmission('Automatic');
      setEngineType('All');
      onVoteFilterChange('all');
    }
  };

  const filteredAndSorted = useMemo(
    () =>
      filterAndSortListings(
        listings,
        votesByListing,
        {
          searchQuery,
          transmission,
          engineType,
          colorFilter,
          voteFilter,
          minYear,
          maxYear,
          minPrice,
          maxPrice,
          maxMileage,
        },
        sortBy
      ),
    [
      listings,
      votesByListing,
      searchQuery,
      transmission,
      engineType,
      colorFilter,
      voteFilter,
      minYear,
      maxYear,
      minPrice,
      maxPrice,
      maxMileage,
      sortBy,
    ]
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#F4F5F7]">
            {t('groupListingsTitle')}
          </h1>
          <p className="text-sm text-[#A1A8B3] mt-0.5">
            {t('groupListingsSubtitle')}
          </p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-3">
          <p className="text-xs font-mono tabular-nums text-[#707887]">
            {listings.length === 1
              ? t('showingCountOfTotalOne', { shown: filteredAndSorted.length, total: listings.length })
              : t('showingCountOfTotal', { shown: filteredAndSorted.length, total: listings.length })}
          </p>
          <button
            type="button"
            onClick={onOpenAddListing}
            className="min-h-[42px] px-3.5 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>{t('addCar')}</span>
          </button>
        </div>
      </div>

      {/* Quick Filter Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('filters')}>
        {(
          [
            { id: 'all', label: t('presetAll', { count: listings.length }) },
            { id: 'want', label: t('presetTopPicks') },
            { id: 'unvoted', label: t('presetNotSwiped') },
            { id: 'electric', label: t('engineElectric') },
            { id: 'automatic', label: t('transAutomatic') },
          ] as Array<{ id: QuickPreset; label: string }>
        ).map((tab) => {
          const active = activeQuickPreset === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => applyQuickPreset(tab.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#F4F5F7] text-[#0B0D11]'
                  : 'bg-[#14171D] border border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search, Filter Toggle & Sort Controls */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#707887] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              aria-label={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder={t('searchPlaceholder')}
              className="w-full min-h-[44px] pl-10 pr-9 rounded-xl bg-[#14171D] border border-white/[0.08] text-sm text-[#F4F5F7] placeholder:text-[#707887] focus:outline-none focus:border-amber-400/60"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#A1A8B3] hover:text-[#F4F5F7]"
                aria-label={t('clearSearch')}
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`min-h-[44px] px-4 rounded-xl text-sm font-medium flex items-center gap-2 transition-colors whitespace-nowrap border ${
                filtersOpen || activeFilterCount > 0
                  ? 'bg-[#1B1F27] border-amber-500/45 text-[#F4F5F7]'
                  : 'bg-[#14171D] border-white/[0.08] text-[#A1A8B3] hover:text-[#F4F5F7]'
              }`}
            >
              <SlidersHorizontal className="w-4 h-4 text-amber-400" />
              <span>
                {activeFilterCount > 0
                  ? t('filtersCount', { count: activeFilterCount })
                  : t('filters')}
              </span>
            </button>

            <div className="relative flex items-center">
              <ArrowUpDown className="w-4 h-4 text-amber-400 absolute left-3 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                aria-label={t('sortListings')}
                className="min-h-[44px] pl-9 pr-4 rounded-xl bg-[#14171D] border border-white/[0.08] text-sm text-[#F4F5F7] focus:outline-none focus:border-amber-400/60"
              >
                <option value="votes">{t('sortVotes')}</option>
                <option value="price-asc">{t('sortPriceAsc')}</option>
                <option value="price-desc">{t('sortPriceDesc')}</option>
                <option value="year-desc">{t('sortYearDesc')}</option>
                <option value="year-asc">{t('sortYearAsc')}</option>
                <option value="mileage-asc">{t('sortMileageAsc')}</option>
                <option value="newest">Newest</option>
              </select>
            </div>
          </div>
        </div>

        {/* Expandable Multi-Criteria Filter Panel */}
        {filtersOpen && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#A1A8B3]">{t('transmission')}</span>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#0B0D11] border border-white/[0.06]">
                {TRANSMISSION_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setTransmission(opt)}
                    className={`min-h-[36px] px-2 rounded-lg text-xs font-medium transition-colors truncate ${
                      transmission === opt
                        ? 'bg-[#F4F5F7] text-[#0B0D11] font-semibold'
                        : 'text-[#A1A8B3] hover:text-[#F4F5F7]'
                    }`}
                  >
                    {opt === 'All' ? t('all') : tTransmission(opt)}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="filter-engine" className="text-xs font-medium text-[#A1A8B3]">
                {t('engineType')}
              </label>
              <select
                id="filter-engine"
                value={engineType}
                onChange={(e) => setEngineType(e.target.value as EngineType | 'All')}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
              >
                {ENGINE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt === 'All' ? t('allEngineTypes') : tEngine(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="filter-color" className="text-xs font-medium text-[#A1A8B3]">
                {t('color')}
              </label>
              <select
                id="filter-color"
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
              >
                {availableColors.map((c) => (
                  <option key={c} value={c}>
                    {c === 'All' ? t('allColors') : c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="filter-vote" className="text-xs font-medium text-[#A1A8B3]">
                {t('myVote')}
              </label>
              <select
                id="filter-vote"
                value={voteFilter}
                onChange={(e) => onVoteFilterChange(e.target.value as VoteFilterOption)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm text-[#F4F5F7]"
              >
                <option value="all">{t('allVotes')}</option>
                <option value="want">{t('wantOnly')}</option>
                <option value="like">{t('likedOnly')}</option>
                <option value="unvoted">{t('unvotedOnly')}</option>
                <option value="pass">{t('passedOnly')}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#A1A8B3]">{t('yearRange')}</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label={`${t('yearRange')} ${t('min')}`}
                  placeholder={t('min')}
                  value={minYear}
                  onChange={(e) => setMinYear(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                />
                <input
                  type="number"
                  aria-label={`${t('yearRange')} ${t('max')}`}
                  placeholder={t('max')}
                  value={maxYear}
                  onChange={(e) => setMaxYear(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[#A1A8B3]">{t('priceRange')}</span>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  aria-label={`${t('priceRange')} ${t('min')}`}
                  placeholder={t('min')}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                />
                <input
                  type="number"
                  aria-label={`${t('priceRange')} ${t('max')}`}
                  placeholder={t('max')}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="filter-mileage" className="text-xs font-medium text-[#A1A8B3]">
                {t('maxMileageKm')}
              </label>
              <input
                id="filter-mileage"
                type="number"
                placeholder="100000"
                value={maxMileage}
                onChange={(e) => setMaxMileage(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D11] border border-white/[0.08] text-sm tabular-nums text-[#F4F5F7]"
              />
            </div>

            <div className="flex items-end">
              <button
                type="button"
                onClick={resetFilters}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#1B1F27] hover:bg-[#222732] border border-white/[0.08] text-xs font-semibold text-[#F4F5F7] flex items-center justify-center gap-2 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t('resetFilters')}</span>
              </button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Results Grid */}
      {filteredAndSorted.length === 0 ? (
        <div className="rounded-2xl bg-[#14171D] border border-white/[0.08] p-10 text-center space-y-3">
          <p className="text-base font-semibold text-[#F4F5F7]">{t('noMatchingCars')}</p>
          <p className="text-sm text-[#A1A8B3]">
            {t('noMatchingCarsDesc')}
          </p>
          {activeFilterCount > 0 || searchQuery ? (
            <button
              type="button"
              onClick={resetFilters}
              className="min-h-[44px] px-4 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold transition-colors"
            >
              {t('clearFilters')}
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredAndSorted.map((car) => {
            const myDecision = votesByListing[car.id]?.decision;
            const isWant = myDecision === 'want';
            const isInactive = car.isActive === false;
            return (
              <motion.button
                key={car.id}
                layout
                type="button"
                onClick={() => onSelectListing(car)}
                className={`group text-left rounded-2xl overflow-hidden border transition-colors flex flex-col ${
                  isWant
                    ? 'bg-[#181B22] border-amber-500/45 hover:border-amber-400/70'
                    : 'bg-[#14171D] border-white/[0.08] hover:border-white/[0.16]'
                } ${isInactive ? 'opacity-70' : ''}`}
              >
                <div className="relative aspect-[16/10] w-full bg-[#0B0D11] overflow-hidden">
                  <CarImage
                    src={car.images[0]}
                    alt={car.title}
                    className={`w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300 ${
                      isInactive ? 'grayscale' : ''
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-black/50 pointer-events-none" />

                  <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
                    <div>
                      <div className="tabular-nums text-lg font-bold text-white">
                        {formatPrice(car.price, car.currency, t('priceOnRequest'))}
                      </div>
                      <div className="text-xs font-medium text-[#D1D5DB]">
                        {tEngine(car.engineType)}
                      </div>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      {isInactive && (
                        <div className="flex items-center gap-1 bg-rose-950/90 border border-rose-500/30 text-rose-200 px-2.5 py-1 rounded-lg text-xs font-semibold shadow">
                          Sold / removed
                        </div>
                      )}
                      {isWant && (
                        <div className="flex items-center gap-1 bg-amber-500 text-[#0B0D11] px-2.5 py-1 rounded-lg text-xs font-bold shadow">
                          <Star className="w-3.5 h-3.5 fill-[#0B0D11]" />
                          <span>{t('topPick')}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="font-[var(--font-display)] text-base font-semibold text-[#F4F5F7] line-clamp-1">
                      {car.title}
                    </h3>
                    <p className="text-xs text-[#A1A8B3] tabular-nums mt-1">
                      {car.year} · {car.mileageKm.toLocaleString()} km · {tTransmission(car.transmission)} · {car.color}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-xs">
                    <span className="tabular-nums font-semibold text-[#F4F5F7]">
                      {car.voteScore} {Math.abs(car.voteScore) === 1 ? t('ptSingular') : t('ptPlural')}
                      <span className="text-[#707887] font-normal">
                        {' '}· {t('wantCountLabel', { count: car.wantCount })} · {t('likeCountLabel', { count: car.likeCount })}
                      </span>
                    </span>
                    <span className="text-[#A1A8B3] flex items-center gap-1 shrink-0">
                      {myDecision === 'want' && (
                        <>
                          <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span className="text-amber-400 font-medium">{t('statusWant')}</span>
                        </>
                      )}
                      {myDecision === 'like' && (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span className="text-emerald-400 font-medium">{t('statusLiked')}</span>
                        </>
                      )}
                      {myDecision === 'pass' && (
                        <>
                          <X className="w-3.5 h-3.5 text-rose-400" />
                          <span className="text-rose-400 font-medium">{t('statusPassed')}</span>
                        </>
                      )}
                      {!myDecision && <span>{t('statusUnvoted')}</span>}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
};
