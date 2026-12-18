import type { CarListing, EngineType, ScrapedListingDraft, TransmissionType } from '../types';

const VALID_ENGINES = new Set<EngineType>([
  'Petrol',
  'Diesel',
  'Hybrid',
  'Plug-in Hybrid',
  'Electric',
  'Other',
]);

const VALID_TRANS = new Set<TransmissionType>(['Automatic', 'Manual']);

export function clampListingPayload(draft: ScrapedListingDraft) {
  const images = (draft.images || [])
    .filter((u) => typeof u === 'string' && u.trim().length > 0 && u.length <= 2000)
    .map((u) => u.trim())
    .slice(0, 20);

  const categorizedFeatures = (draft.categorizedFeatures || [])
    .filter((g) => g && g.category && Array.isArray(g.items) && g.items.length > 0)
    .slice(0, 15)
    .map((g) => ({
      category: String(g.category).trim().slice(0, 48),
      items: g.items.map((i) => String(i).trim().slice(0, 80)).filter(Boolean).slice(0, 20),
    }))
    .filter((g) => g.category.length > 0 && g.items.length > 0);

  const year = Math.min(2035, Math.max(1900, Math.round(Number(draft.year) || 2022)));
  const price = Math.min(50000000, Math.max(0, Number(draft.price) || 0));
  const mileageKm = Math.min(5000000, Math.max(0, Math.round(Number(draft.mileageKm) || 0)));

  return {
    title: (draft.title || 'Untitled Vehicle').trim().slice(0, 180) || 'Untitled Vehicle',
    make: (draft.make || '').trim().slice(0, 80),
    model: (draft.model || '').trim().slice(0, 80),
    year,
    price,
    currency: (draft.currency || 'EUR').trim().slice(0, 12) || 'EUR',
    engineType: VALID_ENGINES.has(draft.engineType) ? draft.engineType : ('Other' as const),
    transmission: VALID_TRANS.has(draft.transmission) ? draft.transmission : ('Automatic' as const),
    mileageKm,
    color: (draft.color || 'Unspecified').trim().slice(0, 60) || 'Unspecified',
    fuelConsumption: (draft.fuelConsumption || 'Not listed').trim().slice(0, 80) || 'Not listed',
    description: (draft.description || '').trim().slice(0, 5000),
    images,
    categorizedFeatures,
    sourceUrl: (draft.sourceUrl || '').trim().slice(0, 2000),
  };
}

export function createEditableDraftFromListing(listing: CarListing): ScrapedListingDraft {
  return {
    title: listing.title || '',
    make: listing.make || '',
    model: listing.model || '',
    year: listing.year || 2022,
    price: listing.price ?? 0,
    currency: listing.currency || 'EUR',
    engineType: listing.engineType || 'Other',
    transmission: listing.transmission || 'Automatic',
    mileageKm: listing.mileageKm ?? 0,
    color: listing.color || '',
    fuelConsumption: listing.fuelConsumption || '',
    description: listing.description || '',
    images: [...(listing.images || [])],
    categorizedFeatures: (listing.categorizedFeatures || []).map((g) => ({
      category: g.category,
      items: [...g.items],
    })),
    sourceUrl: listing.sourceUrl || '',
  };
}

export function applyEditedDraftToListing(
  existing: CarListing,
  draft: ScrapedListingDraft
): CarListing {
  const clamped = clampListingPayload(draft);
  return {
    ...existing,
    ...clamped,
  };
}
