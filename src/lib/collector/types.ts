import crypto from 'node:crypto';
import type {
  CategorizedFeatureGroup,
  EngineType,
  ExtractionMode,
  MarketSourceCategory,
  SellerType,
  TransmissionType,
} from '../../types';

export interface CollectorSourceDefinition {
  slug: string;
  displayName: string;
  baseUrl: string;
  seedUrls: string[];
  /**
   * Complete set of entry pages that together cover the source's entire catalog.
   * When present, full sweeps start from every entry page and follow pagination.
   */
  fullScanUrls?: string[];
  allowedHosts: string[];
  category: MarketSourceCategory;
  extractionMode: ExtractionMode;
  maxPages: number;
  maxDetailsPerRun: number;
}

export interface ParsedMarketListing {
  sourceSlug: string;
  externalId: string;
  sourceUrl: string;
  canonicalUrlHash: string;
  vin: string | null;
  title: string;
  make: string;
  model: string;
  year: number;
  priceEur: number;
  engineType: EngineType;
  engineDisplacementL: number | null;
  powerKw: number | null;
  transmission: TransmissionType;
  drivetrain: string | null;
  bodyStyle: string | null;
  mileageKm: number;
  color: string;
  city: string | null;
  sellerType: SellerType;
  taValidUntil: string | null;
  fuelConsumption: string;
  images: string[];
  categorizedFeatures: CategorizedFeatureGroup[];
  description: string;
  ssComCreatedAt?: string | null;
}

export interface CollectorProgressStats {
  currentEntry?: string;
  entryComplete?: boolean;
  entriesDone: number;
  entriesTotal: number;
  indexPages: number;
  indexed: number;
  unique: number;
  ingested: number;
  duplicateSkipped: number;
  perkuSkipped: number;
  inactiveSkipped: number;
  invalidSkipped: number;
  fetchErrors: number;
  indexErrors: number;
}

export interface CollectSourceOptions {
  fullScan?: boolean;
  onBatch?: (batch: ParsedMarketListing[]) => Promise<void>;
  onProgress?: (stats: CollectorProgressStats) => void;
  progressIntervalMs?: number;
}

export interface SourceCollectionResult {
  sourceSlug: string;
  /** Listings collected in memory. Empty when everything was streamed via onBatch. */
  fetched: ParsedMarketListing[];
  /** Total number of parsed listings, including batches already persisted via onBatch. */
  fetchedCount?: number;
  completeScan: boolean;
  error?: string;
  scanStartedAt?: Date;
  progress?: CollectorProgressStats;
}

export function normalizeSafeHttpUrl(rawUrl: string, base?: string): string | null {
  try {
    const parsed = base ? new URL(rawUrl, base) : new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isHostAllowed(urlStr: string, allowedHosts: string[]): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase().replace(/^www\./, '');
    return allowedHosts.some((allowed) => {
      const clean = allowed.toLowerCase().replace(/^www\./, '');
      return host === clean || host.endsWith(`.${clean}`);
    });
  } catch {
    return false;
  }
}

export function computeCanonicalUrlHash(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    parsed.hash = '';
    // Strip common tracking query params so duplicates collapse cleanly
    const trackingParams = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid', 'ref'];
    for (const p of trackingParams) parsed.searchParams.delete(p);
    parsed.searchParams.sort();
    const normalized = `${parsed.hostname.toLowerCase().replace(/^www\./, '')}${parsed.pathname.replace(/\/+$/, '')}${parsed.search}`;
    return crypto.createHash('sha256').update(normalized).digest('hex').slice(0, 32);
  } catch {
    return crypto.createHash('sha256').update(urlStr.trim().toLowerCase()).digest('hex').slice(0, 32);
  }
}

export function cleanText(value: string | undefined | null, maxLen = 400): string {
  if (!value) return '';
  const cleaned = value.replace(/\s+/g, ' ').trim();
  if (!Number.isFinite(maxLen)) return cleaned;
  return cleaned.slice(0, maxLen);
}

export function parseNumericInt(raw: string | undefined | null): number {
  if (!raw) return 0;
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const num = Number.parseInt(digits, 10);
  return Number.isFinite(num) ? num : 0;
}

export function parsePriceEur(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 100 && raw <= 2_000_000 ? Math.round(raw) : 0;
  }
  if (!raw) return 0;
  const stripped = raw.replace(/\u00a0/g, ' ').replace(/€|eur/gi, '').trim();
  // Remove spaces and thousands separators before decimals
  const normalized = stripped.replace(/[^\d.,]/g, '');
  if (!normalized) return 0;
  let candidate = normalized;
  if (/\.\d{2}$/.test(normalized) || /,\d{2}$/.test(normalized)) {
    candidate = normalized.slice(0, -3).replace(/[.,]/g, '');
  } else {
    candidate = normalized.replace(/[.,]/g, '');
  }
  const value = Number.parseInt(candidate, 10);
  if (!Number.isFinite(value) || value < 100 || value > 2_000_000) return 0;
  return value;
}

export function parseYear(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return raw >= 1950 && raw <= new Date().getFullYear() + 1 ? Math.round(raw) : 0;
  }
  if (!raw) return 0;
  const match = raw.match(/\b(19[6-9]\d|20[0-3]\d)\b/);
  if (!match) return 0;
  const yr = Number.parseInt(match[1], 10);
  return yr >= 1950 && yr <= new Date().getFullYear() + 1 ? yr : 0;
}

export function parseMileageKm(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 0 && raw <= 2_500_000 ? Math.round(raw) : 0;
  }
  if (!raw) return 0;
  const text = raw.toLowerCase();
  if (text.includes('tūkst') || text.includes('t.km')) {
    const numMatch = text.match(/(\d+(?:[.,]\d+)?)/);
    if (numMatch) {
      const val = Number.parseFloat(numMatch[1].replace(',', '.'));
      if (Number.isFinite(val)) return Math.round(val * 1000);
    }
  }
  const digits = parseNumericInt(raw);
  return digits >= 0 && digits <= 2_500_000 ? digits : 0;
}

export function normalizeEngineType(raw: string | undefined | null): EngineType {
  const s = (raw || '').toLowerCase();
  if (!s) return 'Other';
  if (s.includes('plug-in') || s.includes('phev') || s.includes('spraud') || s.includes('uzlādējam')) {
    return 'Plug-in Hybrid';
  }
  if (s.includes('hibr') || s.includes('hybrid')) return 'Hybrid';
  if (s.includes('elektr') || s.includes('electric') || s.includes('ev') || s.includes('bev')) {
    return 'Electric';
  }
  if (s.includes('dīz') || s.includes('diz') || s.includes('diesel') || s.includes('tdi') || s.includes('cdi')) {
    return 'Diesel';
  }
  if (s.includes('benz') || s.includes('petrol') || s.includes('gasoline') || s.includes('tsi') || s.includes('tfsi') || s.includes('lpg') || s.includes('gāze')) {
    return 'Petrol';
  }
  return 'Other';
}

export function parseDisplacementL(raw: string | undefined | null): number | null {
  if (!raw) return null;
  const match = raw.match(/\b([0-7][.,]\d)\b/);
  if (match) {
    const val = Number.parseFloat(match[1].replace(',', '.'));
    if (Number.isFinite(val) && val >= 0.5 && val <= 8.5) return Math.round(val * 10) / 10;
  }
  const ccMatch = raw.match(/\b([6-9]\d{2}|[1-7]\d{3})\s*(?:cm3|cm³|cc)(?=$|[\s.,;)/])/i);
  if (ccMatch) {
    const cc = Number.parseInt(ccMatch[1], 10);
    if (Number.isFinite(cc) && cc >= 500 && cc <= 8500) {
      return Math.round((cc / 1000) * 10) / 10;
    }
  }
  return null;
}

export function parsePowerKw(raw: string | number | undefined | null): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw >= 20 && raw <= 1500 ? Math.round(raw) : null;
  }
  if (!raw) return null;
  const kwMatch = raw.match(/(\d{2,4})\s*k\s*w/i);
  if (kwMatch) {
    const kw = Number.parseInt(kwMatch[1], 10);
    if (kw >= 20 && kw <= 1500) return kw;
  }
  const hpMatch = raw.match(/(\d{2,4})\s*(?:zs|hp|ps|ag)\b/i);
  if (hpMatch) {
    const hp = Number.parseInt(hpMatch[1], 10);
    if (hp >= 30 && hp <= 2000) return Math.round(hp * 0.7355);
  }
  return null;
}

export function normalizeTransmission(raw: string | undefined | null): TransmissionType {
  const s = (raw || '').toLowerCase();
  if (
    s.includes('manu') ||
    s.includes('mehā') ||
    s.includes('meha') ||
    s.includes('man.') ||
    s.includes('manual')
  ) {
    return 'Manual';
  }
  return 'Automatic';
}

export function normalizeDrivetrain(raw: string | undefined | null): string | null {
  const s = (raw || '').toLowerCase();
  if (!s) return null;
  if (
    s.includes('4x4') ||
    s.includes('awd') ||
    s.includes('quattro') ||
    s.includes('xdrive') ||
    s.includes('4matic') ||
    s.includes('pilnpiedzi') ||
    s.includes('all-wheel')
  ) {
    return 'AWD / 4x4';
  }
  if (s.includes('rwd') || s.includes('aizmugur') || s.includes('rear')) return 'RWD';
  if (s.includes('fwd') || s.includes('priekš') || s.includes('prieks') || s.includes('front')) return 'FWD';
  return null;
}

export function normalizeBodyStyle(raw: string | undefined | null): string | null {
  const s = (raw || '').toLowerCase();
  if (!s) return null;
  if (s.includes('apvidus') || s.includes('suv') || s.includes('crossover') || s.includes('džip')) return 'SUV';
  if (s.includes('univers') || s.includes('wagon') || s.includes('estate') || s.includes('touring') || s.includes('avant')) return 'Wagon';
  if (s.includes('hečb') || s.includes('hatch')) return 'Hatchback';
  if (s.includes('sedan') || s.includes('sedā')) return 'Sedan';
  if (s.includes('kupej') || s.includes('coupe')) return 'Coupe';
  if (s.includes('kabri') || s.includes('cabrio') || s.includes('convertible')) return 'Convertible';
  if (s.includes('miniven') || s.includes('mpv') || s.includes('van') || s.includes('furgon')) return 'MPV / Van';
  if (s.includes('pikap') || s.includes('pickup')) return 'Pickup';
  return cleanText(raw, 40) || null;
}

export function normalizeColor(raw: string | undefined | null): string {
  const s = (raw || '').toLowerCase();
  if (!s) return 'Unspecified';
  if (s.includes('meln') || s.includes('black')) return 'Black';
  if (s.includes('balt') || s.includes('white')) return 'White';
  if (s.includes('sudrab') || s.includes('silver')) return 'Silver';
  if (s.includes('pelēk') || s.includes('pelek') || s.includes('grey') || s.includes('gray')) return 'Grey';
  if (s.includes('zil') || s.includes('blue')) return 'Blue';
  if (s.includes('sark') || s.includes('red')) return 'Red';
  if (s.includes('zaļ') || s.includes('zal') || s.includes('green')) return 'Green';
  if (s.includes('brūn') || s.includes('brun') || s.includes('brown')) return 'Brown';
  if (s.includes('bēš') || s.includes('bes') || s.includes('beige')) return 'Beige';
  if (s.includes('dzelten') || s.includes('yellow')) return 'Yellow';
  if (s.includes('oranž') || s.includes('orange')) return 'Orange';
  return cleanText(raw, 30) || 'Unspecified';
}

export function normalizeTaValidity(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const cleaned = cleanText(raw, 40);
  if (!cleaned || cleaned === '-' || cleaned.toLowerCase() === 'nav') return null;
  const mmyyyy = cleaned.match(/\b(0?[1-9]|1[0-2])[./-](\d{4})\b/);
  if (mmyyyy) {
    return `${mmyyyy[1].padStart(2, '0')}.${mmyyyy[2]}`;
  }
  const yyyyMm = cleaned.match(/\b(\d{4})[./-](0?[1-9]|1[0-2])\b/);
  if (yyyyMm) {
    return `${yyyyMm[2].padStart(2, '0')}.${yyyyMm[1]}`;
  }
  return cleaned;
}

export function normalizeVin(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const upper = raw.toUpperCase().replace(/[^A-HJ-NPR-Z0-9]/g, '');
  if (upper.length === 17) return upper;
  return null;
}

export function dedupeImages(urls: string[], maxCount?: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const url of urls) {
    const safe = normalizeSafeHttpUrl(url);
    if (!safe || seen.has(safe)) continue;
    if (/logo|icon|sprite|placeholder|favicon|avatar/i.test(safe)) continue;
    seen.add(safe);
    out.push(safe);
    if (typeof maxCount === 'number' && out.length >= maxCount) break;
  }
  return out;
}

export function buildMarketListingId(sourceSlug: string, externalId: string): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${sourceSlug}:${externalId}`)
    .digest('hex')
    .slice(0, 24);
  return `mkt_${hash}`;
}
