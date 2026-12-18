import type { CarListing, ScrapedListingDraft } from '../types';

export type DuplicateMatchType = 'exact-url' | 'likely-same-car';

export interface DuplicateMatch {
  matchType: DuplicateMatchType;
  listing: CarListing;
}

const TRACKING_PARAM_PATTERNS = [
  /^utm_/i,
  /^fbclid$/i,
  /^gclid$/i,
  /^dclid$/i,
  /^msclkid$/i,
  /^yclid$/i,
  /^mc_cid$/i,
  /^mc_eid$/i,
  /^ref$/i,
  /^ref_src$/i,
  /^referrer$/i,
  /^source$/i,
  /^share$/i,
  /^shared_from$/i,
  /^tracking$/i,
  /^campaign$/i,
  /^click_id$/i,
  /^igsh$/i,
];

const YEAR_TOKEN_RE = /^(19|20)\d{2}$/;

function isTrackingParam(key: string): boolean {
  return TRACKING_PARAM_PATTERNS.some((re) => re.test(key));
}

export function normalizeListingUrl(rawUrl?: string | null): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';

  const withProtocol = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : /^[a-z0-9.-]+\.[a-z]{2,}(\/|\?|#|$)/i.test(trimmed)
      ? `https://${trimmed}`
      : '';

  if (!withProtocol) return '';

  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return '';
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return '';
  }

  const host = parsed.hostname.toLowerCase().replace(/^(www\.|m\.)/, '');
  if (!host) return '';

  const rawPath = parsed.pathname.replace(/\/+$/, '');
  const path = rawPath || '';

  const keptParams: Array<[string, string]> = [];
  parsed.searchParams.forEach((value, key) => {
    if (!isTrackingParam(key)) {
      keptParams.push([key, value]);
    }
  });
  keptParams.sort((a, b) =>
    a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])
  );

  const search =
    keptParams.length > 0
      ? `?${keptParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`
      : '';

  return `${host}${path}${search}`;
}

export function findDuplicateByUrl(
  rawUrl: string | null | undefined,
  existingListings: CarListing[]
): CarListing | null {
  const normalizedTarget = normalizeListingUrl(rawUrl);
  if (!normalizedTarget) return null;

  for (const listing of existingListings) {
    const normalizedExisting = normalizeListingUrl(listing.sourceUrl);
    if (normalizedExisting && normalizedExisting === normalizedTarget) {
      return listing;
    }
  }
  return null;
}

function tokenizeVehicleText(text?: string | null): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !YEAR_TOKEN_RE.test(token));
}

function hasStrongVehicleMatch(
  candidate: Pick<ScrapedListingDraft, 'title' | 'make' | 'model'>,
  existing: CarListing
): boolean {
  const cMake = (candidate.make || '').trim().toLowerCase();
  const eMake = (existing.make || '').trim().toLowerCase();
  const cModelTokens = tokenizeVehicleText(candidate.model);
  const eModelTokens = tokenizeVehicleText(existing.model);

  if (cMake && eMake) {
    if (cMake !== eMake) return false;
    if (cModelTokens.length > 0 && eModelTokens.length > 0) {
      const eSet = new Set(eModelTokens);
      const overlap = cModelTokens.filter((t) => eSet.has(t)).length;
      const minLen = Math.min(cModelTokens.length, eModelTokens.length);
      if (overlap >= 1 && overlap / minLen >= 0.5) {
        return true;
      }
    }
  }

  const cTitleTokens = tokenizeVehicleText(candidate.title);
  const eTitleTokens = tokenizeVehicleText(existing.title);
  if (cTitleTokens.length < 2 || eTitleTokens.length < 2) return false;

  const eTitleSet = new Set(eTitleTokens);
  const shared = cTitleTokens.filter((t) => eTitleSet.has(t)).length;
  const minTitleLen = Math.min(cTitleTokens.length, eTitleTokens.length);

  return shared >= 2 && shared / minTitleLen >= 0.65;
}

export type DuplicateCandidate = Pick<
  ScrapedListingDraft,
  'title' | 'make' | 'model' | 'year' | 'price' | 'mileageKm' | 'sourceUrl' | 'engineType' | 'transmission'
>;

export function findDuplicateListing(
  candidate: DuplicateCandidate,
  existingListings: CarListing[]
): DuplicateMatch | null {
  const urlMatch = findDuplicateByUrl(candidate.sourceUrl, existingListings);
  if (urlMatch) {
    return { matchType: 'exact-url', listing: urlMatch };
  }

  const cYear = Number(candidate.year);
  if (!Number.isFinite(cYear) || cYear < 1900) return null;

  for (const existing of existingListings) {
    if (existing.year !== cYear) continue;
    if (!hasStrongVehicleMatch(candidate, existing)) continue;

    const cMileage = Number(candidate.mileageKm);
    const eMileage = Number(existing.mileageKm);
    const closeMileage =
      Number.isFinite(cMileage) &&
      Number.isFinite(eMileage) &&
      cMileage > 0 &&
      eMileage > 0 &&
      Math.abs(cMileage - eMileage) <= 1500;

    const cPrice = Number(candidate.price);
    const ePrice = Number(existing.price);
    const closePrice =
      Number.isFinite(cPrice) &&
      Number.isFinite(ePrice) &&
      cPrice > 0 &&
      ePrice > 0 &&
      Math.abs(cPrice - ePrice) <= Math.max(250, ePrice * 0.02);

    const samePowertrain =
      candidate.engineType === existing.engineType &&
      candidate.transmission === existing.transmission;

    if (closeMileage || (closePrice && samePowertrain)) {
      return { matchType: 'likely-same-car', listing: existing };
    }
  }

  return null;
}
