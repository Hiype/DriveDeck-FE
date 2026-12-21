import * as cheerio from 'cheerio';
import {
  cleanText,
  computeCanonicalUrlHash,
  dedupeImages,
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
  type ParsedMarketListing,
} from '../types';

export interface SsComIndexRow {
  externalId: string;
  url: string;
  summary: string;
  makeHint: string;
  modelHint: string;
  year: number;
  engineHint: string;
  mileageKm: number;
  priceEur: number;
  thumbUrl: string | null;
}

export interface SsComIndexParseStats {
  perkuSkipped?: number;
  duplicatesSkipped?: number;
}

function normalizeSsComMatchText(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * SS.COM "wanted to buy" ads use "Pērku" (or "Perku") as the price. They are not
 * sell listings and must never enter the market catalog.
 */
export function isSsComPerkuPrice(raw: string | null | undefined): boolean {
  if (!raw) return false;
  const normalized = normalizeSsComMatchText(raw).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  return /\bperku\b/.test(normalized) ||
    /\b(?:pec|par) pieprasijum\w*\b/.test(normalized) ||
    /\bprice on request\b/.test(normalized) ||
    /\bprice upon request\b/.test(normalized);
}

function extractSsComDescription($: cheerio.CheerioAPI): string {
  const description = $('#msg_div_msg').clone().find('table').remove().end();
  description.find('br').replaceWith('\n');
  description.find('p, div').each((_, el) => {
    const node = $(el);
    if (node.parent().closest('#msg_div_msg').length) node.append('\n\n');
  });
  return (description.text() || '')
    .replace(/\r/g, '')
    .replace(/[\t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Detects the SS.COM archived/expired listing notice:
 * "Rādīšanas termiņš ir beidzies, sludinājums atrodas arhīvā"
 */
export function isSsComListingInactive(html: string): boolean {
  if (!html) return false;
  const $ = cheerio.load(html);
  $('script, style').remove();
  const textOnly = $('body').text() || $.root().text();
  const normalized = normalizeSsComMatchText(textOnly).replace(/\s+/g, ' ');
  return /radisanas termins ir beidzies[\s,.]+sludinajums atrodas arhiva/.test(normalized);
}

export function extractSsComExternalId(urlStr: string): string {
  const match = urlStr.match(/\/([a-z0-9]+)\.html(?:[?#]|$)/i);
  if (match) return match[1].toLowerCase();
  return computeCanonicalUrlHash(urlStr).slice(0, 16);
}

/**
 * Finds the next pagination URL on an SS.COM index page (pageN.html -> pageN+1.html).
 * Returns null on the last page.
 */
export function extractSsComNextPageUrl(
  html: string,
  currentUrl: string
): string | null {
  let currentPage = 1;
  try {
    const match = new URL(currentUrl).pathname.match(/\/page(\d+)\.html(?:[?#]|$)/i);
    if (match) currentPage = Number.parseInt(match[1], 10);
  } catch {
    return null;
  }

  const $ = cheerio.load(html);
  let nextPageUrl: string | null = null;
  $('a.navi[href]').each((_, el) => {
    const href = $(el).attr('href');
    if (!href) return;
    const abs = normalizeSafeHttpUrl(href, currentUrl);
    if (!abs) return;
    try {
      const match = new URL(abs).pathname.match(/\/page(\d+)\.html(?:[?#]|$)/i);
      if (match && Number.parseInt(match[1], 10) === currentPage + 1) {
        nextPageUrl = abs;
      }
    } catch {
      // ignore malformed pagination links
    }
  });
  return nextPageUrl;
}

/**
 * Programmatically extracts listing links and row metrics from an SS.COM cars index HTML page.
 * Zero AI calls.
 */
export function parseSsComIndexHtml(
  html: string,
  baseUrl = 'https://www.ss.com/lv/transport/cars/today/',
  stats?: SsComIndexParseStats
): SsComIndexRow[] {
  const $ = cheerio.load(html);
  const rows: SsComIndexRow[] = [];
  const seen = new Set<string>();

  $('tr[id^="tr_"]').each((_, el) => {
    const tr = $(el);
    const idAttr = tr.attr('id') || '';
    if (idAttr === 'tr_bnr' || !/^tr_\d+/.test(idAttr)) return;

    const anchor = tr.find('a.am, a.a1, td.msg2 a').first();
    const href = anchor.attr('href');
    if (!href || !href.includes('/msg/')) return;

    const url = normalizeSafeHttpUrl(href, baseUrl);
    if (!url) return;

    const externalId = extractSsComExternalId(url);
    const summary = cleanText(anchor.text(), Number.POSITIVE_INFINITY);
    const thumbRaw = tr.find('img.isfoto, td.msga2 img').first().attr('src');
    const thumbUrl = thumbRaw ? normalizeSafeHttpUrl(thumbRaw, baseUrl) : null;

    // Columns typically: [checkbox, thumb, summary, (make/model or year), engine, mileage, price]
    const metricCells = tr
      .find('td.msga2-o, td.msga2-r')
      .map((__, td) => cleanText($(td).text(), Number.POSITIVE_INFINITY))
      .get();

    if (metricCells.some((cell) => isSsComPerkuPrice(cell))) {
      if (stats) stats.perkuSkipped = (stats.perkuSkipped || 0) + 1;
      return;
    }

    if (seen.has(url)) {
      if (stats) stats.duplicatesSkipped = (stats.duplicatesSkipped || 0) + 1;
      return;
    }
    seen.add(url);

    let year = 0;
    let engineHint = '';
    let mileageKm = 0;
    let priceEur = 0;

    for (const cell of metricCells) {
      if (!priceEur && /€|\beur\b/i.test(cell)) {
        priceEur = parsePriceEur(cell);
        continue;
      }
      if (!year && /^\d{4}$/.test(cell)) {
        year = parseYear(cell);
        continue;
      }
      if (!mileageKm && (cell.toLowerCase().includes('tūkst') || /km/i.test(cell))) {
        mileageKm = parseMileageKm(cell);
        continue;
      }
      if (!engineHint && (/\d[.,]\d/.test(cell) || /elektr|dīz|benz|hibr/i.test(cell))) {
        engineHint = cell;
      }
    }

    const pathSegments = new URL(url).pathname.split('/').filter(Boolean);
    const carsIdx = pathSegments.indexOf('cars');
    const makeHint =
      carsIdx >= 0 && pathSegments[carsIdx + 1] && pathSegments[carsIdx + 1] !== 'today'
        ? titleCaseSlug(pathSegments[carsIdx + 1])
        : '';
    const modelHint =
      carsIdx >= 0 && pathSegments[carsIdx + 2] && pathSegments[carsIdx + 2] !== 'sell'
        ? titleCaseSlug(pathSegments[carsIdx + 2])
        : '';

    rows.push({
      externalId,
      url,
      summary,
      makeHint,
      modelHint,
      year,
      engineHint,
      mileageKm,
      priceEur,
      thumbUrl,
    });
  });

  return rows;
}

/**
 * Programmatically parses an SS.COM car detail page HTML into a structured market listing.
 * Zero AI calls.
 */
export function parseSsComDetailHtml(
  html: string,
  sourceUrl: string,
  fallback?: Partial<SsComIndexRow>
): ParsedMarketListing | null {
  if (isSsComListingInactive(html)) return null;

  const $ = cheerio.load(html);
  const safeUrl = normalizeSafeHttpUrl(sourceUrl) || sourceUrl;
  const externalId = extractSsComExternalId(safeUrl);

  const specs = new Map<string, string>();
  const fullText = Number.POSITIVE_INFINITY;
  $('table.options_list tr, #tdo_8, td.ads_opt_name').each((_, el) => {
    const node = $(el);
    if (node.is('tr')) {
      const label = cleanText(node.find('td.ads_opt_name').first().text(), fullText)
        .replace(/:$/, '')
        .toLowerCase();
      const val = cleanText(node.find('td.ads_opt').first().text(), fullText);
      if (label && val) specs.set(label, val);
    }
  });

  const makeModelRaw =
    getSpec(specs, ['marka', 'make', 'auto']) ||
    cleanText($('#tdo_31').text(), fullText) ||
    `${fallback?.makeHint || ''} ${fallback?.modelHint || ''}`.trim();

  const parsedMakeModel = splitMakeModel(makeModelRaw, fallback?.makeHint, fallback?.modelHint);
  const make = parsedMakeModel.make;
  const model = getSpec(specs, ['modelis', 'model']) || parsedMakeModel.model;

  const yearRaw =
    getSpec(specs, ['izlaiduma gads', 'gads', 'year']) || cleanText($('#tdo_18').text(), fullText);
  const year = parseYear(yearRaw) || fallback?.year || 0;

  const engineRaw =
    getSpec(specs, ['motors', 'engine', 'dzinējs']) ||
    cleanText($('#tdo_15').text(), fullText) ||
    fallback?.engineHint ||
    '';

  const gearboxRaw =
    getSpec(specs, ['ātr.kārba', 'ātrumkārba', 'kārba', 'gearbox', 'transmission']) ||
    cleanText($('#tdo_35').text(), fullText);

  const mileageRaw =
    getSpec(specs, ['nobraukums', 'mileage']) || cleanText($('#tdo_16').text(), fullText);
  const mileageKm = parseMileageKm(mileageRaw) || fallback?.mileageKm || 0;

  const colorRaw =
    getSpec(specs, ['krāsa', 'color']) || cleanText($('#tdo_17').text(), fullText);

  const bodyRaw =
    getSpec(specs, ['virsbūves tips', 'virsbūve', 'body']) || cleanText($('#tdo_32').text(), fullText);

  const taRaw =
    getSpec(specs, ['tehniskā apskate', 'ta']) || cleanText($('#tdo_223').text(), fullText);

  const priceRaw =
    cleanText($('#tdo_8').text(), fullText) ||
    getSpec(specs, ['cena', 'price']) ||
    cleanText($('.ads_price').first().text(), fullText);
  if (isSsComPerkuPrice(priceRaw)) return null;
  const priceEur = parsePriceEur(priceRaw) || fallback?.priceEur || 0;

  const cityRaw =
    getSpec(specs, ['pilsēta', 'atrašanās vieta', 'vieta', 'city']) ||
    cleanText($('#tdo_20').text(), fullText);

  const vinRaw =
    getSpec(specs, ['vin', 'šasijas nr', 'vin kods']) || cleanText($('#tdo_34').text(), fullText);

  const descriptionRaw = extractSsComDescription($);

  // Detect images from gallery links (full size .jpg) falling back to img tags
  const rawImages: string[] = [];
  $('.pic_dv_thumbnail a[href], #foto_div a[href]').each((_, a) => {
    const href = $(a).attr('href');
    if (href && /\.(?:jpe?g|png|webp)(?:[?#]|$)/i.test(href)) {
      rawImages.push(normalizeSafeHttpUrl(href, safeUrl) || '');
    }
  });
  if (rawImages.length === 0) {
    $('#foto_div img, .pic_dv_thumbnail img').each((_, img) => {
      const src = $(img).attr('src');
      if (src) rawImages.push(normalizeSafeHttpUrl(src.replace('.th2.', '.800.'), safeUrl) || '');
    });
  }
  if (rawImages.length === 0 && fallback?.thumbUrl) {
    rawImages.push(fallback.thumbUrl.replace('.th2.', '.800.'));
  }

  const images = dedupeImages(rawImages.filter(Boolean));

  // Check equipment/features listed in options or description
  const featureLines: string[] = [];
  $('.ads_opt_name').each((_, el) => {
    const key = cleanText($(el).text(), fullText).replace(/:$/, '');
    const val = cleanText($(el).next('td').text(), fullText);
    if (val && /^(ir|jā|yes)$/i.test(val) && key) {
      featureLines.push(key);
    }
  });

  const categorizedFeatures: ParsedMarketListing['categorizedFeatures'] =
    featureLines.length > 0 ? [{ category: 'Equipment', items: featureLines }] : [];

  const sellerText = `${descriptionRaw} ${cleanText($('.ads_contacts').text(), fullText)}`.toLowerCase();
  const sellerType =
    /autosalons|sia\s|autoplacis|auto tirdzniec|dīler|dealer/i.test(sellerText)
      ? 'dealer'
      : 'private';

  const title = cleanText(
    [year > 0 ? String(year) : '', make, model, engineRaw ? engineRaw.split(' ')[0] : '']
      .filter(Boolean)
      .join(' '),
    fullText
  ) || fallback?.summary || 'Car Listing';

  if (priceEur <= 0 && !make) return null;

  return {
    sourceSlug: 'ss.com',
    externalId,
    sourceUrl: safeUrl,
    canonicalUrlHash: computeCanonicalUrlHash(safeUrl),
    vin: normalizeVin(vinRaw),
    title,
    make: make || 'Unknown',
    model: model || '',
    year,
    priceEur,
    engineType: normalizeEngineType(engineRaw),
    engineDisplacementL: parseDisplacementL(engineRaw),
    powerKw: parsePowerKw(`${engineRaw} ${gearboxRaw} ${descriptionRaw}`),
    transmission: normalizeTransmission(gearboxRaw),
    drivetrain: normalizeDrivetrain(`${engineRaw} ${bodyRaw} ${descriptionRaw}`),
    bodyStyle: normalizeBodyStyle(bodyRaw),
    mileageKm,
    color: normalizeColor(colorRaw),
    city: cleanText(cityRaw, fullText) || null,
    sellerType,
    taValidUntil: normalizeTaValidity(taRaw),
    fuelConsumption: 'Not listed',
    images,
    categorizedFeatures,
    description: descriptionRaw || fallback?.summary || '',
    ssComCreatedAt: extractSsComCreatedAt($),
  };
}

function getSpec(map: Map<string, string>, keys: string[]): string {
  for (const key of keys) {
    const exact = map.get(key);
    if (exact) return exact;
    for (const [k, v] of map.entries()) {
      if (k.includes(key)) return v;
    }
  }
  return '';
}

function splitMakeModel(
  raw: string,
  makeHint?: string,
  modelHint?: string
): { make: string; model: string } {
  const cleaned = cleanText(raw, Number.POSITIVE_INFINITY);
  if (!cleaned) {
    return { make: makeHint || '', model: modelHint || '' };
  }
  if (makeHint && cleaned.toLowerCase().startsWith(makeHint.toLowerCase())) {
    return {
      make: makeHint,
      model:
        cleanText(cleaned.slice(makeHint.length), Number.POSITIVE_INFINITY) || modelHint || '',
    };
  }
  const parts = cleaned.split(/\s+/);
  return {
    make: parts[0] || makeHint || '',
    model: parts.slice(1).join(' ') || modelHint || '',
  };
}

function titleCaseSlug(slug: string): string {
  return decodeURIComponent(slug)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
    .trim();
}

/**
 * Best-effort extraction of the date an ss.com listing was first created/published.
 * ss.com markup varies, so this scans the visible text for a date near common
 * creation/publish labels and returns an ISO string, or null when not detectable.
 * Selector should be confirmed against a live ss.com detail page.
 */
function extractSsComCreatedAt($: cheerio.CheerioAPI): string | null {
  const text = $('body')
    .text()
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const keywords = [
    'sludinājums',
    'sludinajums',
    'ievadīts',
    'ievaditis',
    'publicēts',
    'publicets',
    'pievienots',
    'datums',
    'created',
    'published',
    'posted',
  ];

  const lower = text.toLowerCase();
  const hasKeyword = keywords.some((k) => lower.includes(k));
  if (!hasKeyword) return null;

  // Match DD.MM.YYYY, DD.MM.YY, YYYY-MM-DD
  const dateRegex = /(\d{1,2})\.(\d{1,2})\.(\d{2,4})|(\d{4})-(\d{1,2})-(\d{1,2})/g;
  let match: RegExpExecArray | null;
  while ((match = dateRegex.exec(text)) !== null) {
    let year: number;
    let month: number;
    let day: number;
    if (match[4] !== undefined) {
      // YYYY-MM-DD
      year = Number.parseInt(match[4], 10);
      month = Number.parseInt(match[5], 10);
      day = Number.parseInt(match[6], 10);
    } else {
      day = Number.parseInt(match[1], 10);
      month = Number.parseInt(match[2], 10);
      year = Number.parseInt(match[3], 10);
      if (year < 100) year += 2000;
    }
    if (
      year >= 1900 &&
      year <= 2100 &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31
    ) {
      return new Date(Date.UTC(year, month - 1, day)).toISOString();
    }
  }
  return null;
}
