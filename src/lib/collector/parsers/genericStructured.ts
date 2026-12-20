import * as cheerio from 'cheerio';
import {
  cleanText,
  computeCanonicalUrlHash,
  dedupeImages,
  isHostAllowed,
  normalizeBodyStyle,
  normalizeColor,
  normalizeDrivetrain,
  normalizeEngineType,
  normalizeSafeHttpUrl,
  normalizeTaValidity,
  normalizeTransmission,
  normalizeVin,
  parseDisplacementL,
  parseMileageKm,
  parsePowerKw,
  parsePriceEur,
  parseYear,
  type CollectorSourceDefinition,
  type ParsedMarketListing,
} from '../types';

interface JsonLdNode {
  '@type'?: string | string[];
  name?: string;
  brand?: string | { name?: string };
  manufacturer?: string | { name?: string };
  model?: string;
  url?: string;
  image?: string | string[] | { url?: string }[];
  description?: string;
  sku?: string;
  vehicleIdentificationNumber?: string;
  vehicleModelDate?: string | number;
  modelDate?: string | number;
  releaseDate?: string;
  color?: string;
  bodyType?: string;
  fuelType?: string;
  vehicleTransmission?: string;
  driveWheelConfiguration?: string;
  mileageFromOdometer?: number | string | { value?: number | string };
  vehicleEngine?:
    | {
        engineDisplacement?: number | string | { value?: number | string };
        enginePower?: number | string | { value?: number | string };
        fuelType?: string;
      }
    | Array<{
        engineDisplacement?: number | string | { value?: number | string };
        enginePower?: number | string | { value?: number | string };
        fuelType?: string;
      }>;
  offers?:
    | {
        price?: number | string;
        priceCurrency?: string;
        url?: string;
      }
    | Array<{
        price?: number | string;
        priceCurrency?: string;
        url?: string;
      }>;
  itemListElement?: Array<{
    url?: string;
    item?: JsonLdNode | string;
  }>;
  '@graph'?: JsonLdNode[];
}

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function isVehicleType(rawType?: string | string[]): boolean {
  const types = asArray(rawType).map((t) => t.toLowerCase());
  return types.some(
    (t) => t === 'car' || t === 'vehicle' || t === 'automobile' || t === 'product'
  );
}

function extractStringValue(val: unknown): string {
  if (typeof val === 'string') return val;
  if (typeof val === 'number' && Number.isFinite(val)) return String(val);
  if (val && typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    if (typeof rec.value === 'string' || typeof rec.value === 'number') {
      return String(rec.value);
    }
    if (typeof rec.name === 'string') return rec.name;
    if (typeof rec.url === 'string') return rec.url;
  }
  return '';
}

function collectVehicleNodes(root: unknown, out: JsonLdNode[]): void {
  if (!root || typeof root !== 'object') return;
  if (Array.isArray(root)) {
    for (const item of root) collectVehicleNodes(item, out);
    return;
  }
  const node = root as JsonLdNode;
  if (isVehicleType(node['@type'])) {
    out.push(node);
  }
  if (Array.isArray(node['@graph'])) {
    for (const child of node['@graph']) collectVehicleNodes(child, out);
  }
  if (Array.isArray(node.itemListElement)) {
    for (const el of node.itemListElement) {
      if (el.item && typeof el.item === 'object') {
        collectVehicleNodes(el.item, out);
      }
    }
  }
}

/**
 * Programmatically extracts structured vehicle listings from JSON-LD embedded in HTML.
 * Works across Moller Auto, Inchcape, BRC, Bravoauto, Longo, Mobile24, Auto24, etc. Zero AI.
 */
export function parseStructuredListingsFromHtml(
  html: string,
  pageUrl: string,
  source: CollectorSourceDefinition
): ParsedMarketListing[] {
  const $ = cheerio.load(html);
  const results: ParsedMarketListing[] = [];
  const seen = new Set<string>();

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      const nodes: JsonLdNode[] = [];
      collectVehicleNodes(parsed, nodes);
      for (const node of nodes) {
        const listing = convertJsonLdNode(node, pageUrl, source);
        if (!listing || seen.has(listing.canonicalUrlHash)) continue;
        seen.add(listing.canonicalUrlHash);
        results.push(listing);
      }
    } catch {
      // Ignore malformed JSON-LD blocks
    }
  });

  if (results.length === 0) {
    const fallback = parseSinglePageMetaFallback($, pageUrl, source);
    if (fallback) results.push(fallback);
  }

  return results;
}

/**
 * Extracts likely vehicle detail page links from a dealer/reseller catalog HTML page.
 */
export function extractDetailLinksFromCatalogHtml(
  html: string,
  pageUrl: string,
  source: CollectorSourceDefinition
): string[] {
  const $ = cheerio.load(html);
  const links = new Set<string>();

  const detailPatterns = [
    /\/auto\/[^/?#]+/i,
    /\/car\/[^/?#]+/i,
    /\/automobil[a-z]*\/[^/?#]+/i,
    /\/lietoti\/[^/?#]+\/[^/?#]+/i,
    /\/vehicle\/[^/?#]+/i,
    /\/offer\/[^/?#]+/i,
    /\/katalogs\/[^/?#]+/i,
    /\/used\/[^/?#]+/i,
    /\/sludinajumi\/[^/?#]+/i,
    /-\d{5,}(?:\.html|\/|$)/i,
  ];

  $('a[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    const abs = normalizeSafeHttpUrl(href, pageUrl);
    if (!abs || !isHostAllowed(abs, source.allowedHosts)) return;
    const parsed = new URL(abs);
    if (parsed.pathname.length < 6) return;
    if (/\.(?:pdf|jpg|jpeg|png|webp|css|js|svg)$/i.test(parsed.pathname)) return;
    if (/login|register|kontakti|contact|privacy|cookies|terms|finance|lizings|blog|news|about/i.test(parsed.pathname)) {
      return;
    }
    if (detailPatterns.some((re) => re.test(parsed.pathname))) {
      links.add(abs);
    }
  });

  return Array.from(links).slice(0, source.maxDetailsPerRun);
}

function convertJsonLdNode(
  node: JsonLdNode,
  pageUrl: string,
  source: CollectorSourceDefinition
): ParsedMarketListing | null {
  const offer = asArray(node.offers)[0];
  const priceEur = parsePriceEur(offer?.price);
  if (priceEur <= 0) return null;

  const url =
    normalizeSafeHttpUrl(node.url || offer?.url || pageUrl, pageUrl) || pageUrl;
  const canonicalUrlHash = computeCanonicalUrlHash(url);

  const brand = cleanText(
    extractStringValue(node.brand) || extractStringValue(node.manufacturer),
    60
  );
  const model = cleanText(node.model, 60);
  const rawName = cleanText(node.name, Number.POSITIVE_INFINITY);
  const year = parseYear(node.vehicleModelDate || node.modelDate || node.releaseDate || rawName);

  const engineObj = asArray(node.vehicleEngine)[0];
  const fuelRaw = extractStringValue(node.fuelType || engineObj?.fuelType);
  const displacementRaw = extractStringValue(engineObj?.engineDisplacement);
  const powerRaw = extractStringValue(engineObj?.enginePower);

  const mileageKm = parseMileageKm(extractStringValue(node.mileageFromOdometer));

  const rawImages = (Array.isArray(node.image) ? node.image : node.image ? [node.image] : [])
    .map((img) => (typeof img === 'string' ? img : extractStringValue(img)))
    .map((u) => normalizeSafeHttpUrl(u, pageUrl) || '')
    .filter(Boolean);

  const externalId =
    cleanText(node.sku, 80) ||
    cleanText(node.vehicleIdentificationNumber, 40) ||
    canonicalUrlHash.slice(0, 16);

  const make = brand || rawName.split(/\s+/)[0] || '';
  const resolvedModel = model || (brand && rawName.toLowerCase().startsWith(brand.toLowerCase()) ? cleanText(rawName.slice(brand.length), 60) : '');

  if (!make) return null;

  const title =
    rawName ||
    cleanText(
      [year > 0 ? String(year) : '', make, resolvedModel].filter(Boolean).join(' '),
      Number.POSITIVE_INFINITY
    );

  return {
    sourceSlug: source.slug,
    externalId,
    sourceUrl: url,
    canonicalUrlHash,
    vin: normalizeVin(node.vehicleIdentificationNumber),
    title,
    make,
    model: resolvedModel,
    year,
    priceEur,
    engineType: normalizeEngineType(`${fuelRaw} ${rawName}`),
    engineDisplacementL: parseDisplacementL(`${displacementRaw} ${rawName}`),
    powerKw: parsePowerKw(`${powerRaw} ${node.description || ''}`),
    transmission: normalizeTransmission(`${node.vehicleTransmission || ''} ${node.description || ''}`),
    drivetrain: normalizeDrivetrain(`${node.driveWheelConfiguration || ''} ${rawName}`),
    bodyStyle: normalizeBodyStyle(`${node.bodyType || ''} ${rawName}`),
    mileageKm,
    color: normalizeColor(node.color),
    city: 'Rīga',
    sellerType: source.category === 'dealer' || source.category === 'used_lot' ? 'dealer' : 'unknown',
    taValidUntil: null,
    fuelConsumption: 'Not listed',
    images: dedupeImages(rawImages),
    categorizedFeatures: [],
    description: cleanText(node.description, Number.POSITIVE_INFINITY),
  };
}

function parseSinglePageMetaFallback(
  $: cheerio.CheerioAPI,
  pageUrl: string,
  source: CollectorSourceDefinition
): ParsedMarketListing | null {
  const fullText = Number.POSITIVE_INFINITY;
  const ogTitle = cleanText(
    $('meta[property="og:title"]').attr('content') || $('h1').first().text(),
    fullText
  );
  const ogImage = $('meta[property="og:image"]').attr('content');
  const ogDesc = cleanText(
    $('meta[property="og:description"]').attr('content') || $('meta[name="description"]').attr('content'),
    fullText
  );
  const priceMeta =
    $('meta[property="product:price:amount"]').attr('content') ||
    $('[itemprop="price"]').attr('content') ||
    $('[class*="price"]').first().text();
  const priceEur = parsePriceEur(priceMeta);
  if (priceEur <= 0 || !ogTitle) return null;

  const year = parseYear(`${ogTitle} ${ogDesc}`);
  const mileageMatch = `${ogTitle} ${ogDesc}`.match(/(\d[\d\s]{1,7})\s*km/i);
  const taMatch = ogDesc.match(/(?:TA|tehniskā apskate)[^0-9]*(\d{2}[./-]\d{4}|\d{4}[./-]\d{2})/i);
  const parts = ogTitle.split(/\s+/);
  const canonicalUrlHash = computeCanonicalUrlHash(pageUrl);

  return {
    sourceSlug: source.slug,
    externalId: canonicalUrlHash.slice(0, 16),
    sourceUrl: pageUrl,
    canonicalUrlHash,
    vin: null,
    title: ogTitle,
    make: parts[0] || '',
    model: parts.slice(1, 3).join(' '),
    year,
    priceEur,
    engineType: normalizeEngineType(`${ogTitle} ${ogDesc}`),
    engineDisplacementL: parseDisplacementL(`${ogTitle} ${ogDesc}`),
    powerKw: parsePowerKw(`${ogTitle} ${ogDesc}`),
    transmission: normalizeTransmission(`${ogTitle} ${ogDesc}`),
    drivetrain: normalizeDrivetrain(`${ogTitle} ${ogDesc}`),
    bodyStyle: normalizeBodyStyle(`${ogTitle} ${ogDesc}`),
    mileageKm: mileageMatch ? parseMileageKm(mileageMatch[1]) : 0,
    color: normalizeColor(ogDesc),
    city: null,
    sellerType: source.category === 'dealer' || source.category === 'used_lot' ? 'dealer' : 'unknown',
    taValidUntil: taMatch ? normalizeTaValidity(taMatch[1]) : null,
    fuelConsumption: 'Not listed',
    images: ogImage ? dedupeImages([normalizeSafeHttpUrl(ogImage, pageUrl) || ''].filter(Boolean)) : [],
    categorizedFeatures: [],
    description: ogDesc,
  };
}
