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

export function extractSsComExternalId(urlStr: string): string {
  const match = urlStr.match(/\/([a-z0-9]+)\.html(?:[?#]|$)/i);
  if (match) return match[1].toLowerCase();
  return computeCanonicalUrlHash(urlStr).slice(0, 16);
}

/**
 * Programmatically extracts listing links and row metrics from an SS.COM cars index HTML page.
 * Zero AI calls.
 */
export function parseSsComIndexHtml(
  html: string,
  baseUrl = 'https://www.ss.com/lv/transport/cars/today/'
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
    if (!url || seen.has(url)) return;
    seen.add(url);

    const externalId = extractSsComExternalId(url);
    const summary = cleanText(anchor.text(), 180);
    const thumbRaw = tr.find('img.isfoto, td.msga2 img').first().attr('src');
    const thumbUrl = thumbRaw ? normalizeSafeHttpUrl(thumbRaw, baseUrl) : null;

    // Columns typically: [checkbox, thumb, summary, (make/model or year), engine, mileage, price]
    const metricCells = tr
      .find('td.msga2-o, td.msga2-r')
      .map((__, td) => cleanText($(td).text(), 80))
      .get();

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
  const $ = cheerio.load(html);
  const safeUrl = normalizeSafeHttpUrl(sourceUrl) || sourceUrl;
  const externalId = extractSsComExternalId(safeUrl);

  const specs = new Map<string, string>();
  $('table.options_list tr, #tdo_8, td.ads_opt_name').each((_, el) => {
    const node = $(el);
    if (node.is('tr')) {
      const label = cleanText(node.find('td.ads_opt_name').first().text(), 80)
        .replace(/:$/, '')
        .toLowerCase();
      const val = cleanText(node.find('td.ads_opt').first().text(), 220);
      if (label && val) specs.set(label, val);
    }
  });

  const makeModelRaw =
    getSpec(specs, ['marka', 'make', 'auto']) ||
    cleanText($('#tdo_31').text(), 100) ||
    `${fallback?.makeHint || ''} ${fallback?.modelHint || ''}`.trim();

  const { make, model } = splitMakeModel(makeModelRaw, fallback?.makeHint, fallback?.modelHint);

  const yearRaw =
    getSpec(specs, ['izlaiduma gads', 'gads', 'year']) || cleanText($('#tdo_18').text(), 20);
  const year = parseYear(yearRaw) || fallback?.year || 0;

  const engineRaw =
    getSpec(specs, ['motors', 'engine', 'dzinējs']) ||
    cleanText($('#tdo_15').text(), 80) ||
    fallback?.engineHint ||
    '';

  const gearboxRaw =
    getSpec(specs, ['ātr.kārba', 'ātrumkārba', 'kārba', 'gearbox', 'transmission']) ||
    cleanText($('#tdo_35').text(), 60);

  const mileageRaw =
    getSpec(specs, ['nobraukums', 'mileage']) || cleanText($('#tdo_16').text(), 40);
  const mileageKm = parseMileageKm(mileageRaw) || fallback?.mileageKm || 0;

  const colorRaw =
    getSpec(specs, ['krāsa', 'color']) || cleanText($('#tdo_17').text(), 50);

  const bodyRaw =
    getSpec(specs, ['virsbūves tips', 'virsbūve', 'body']) || cleanText($('#tdo_32').text(), 60);

  const taRaw =
    getSpec(specs, ['tehniskā apskate', 'ta']) || cleanText($('#tdo_223').text(), 40);

  const priceRaw =
    cleanText($('#tdo_8').text(), 60) ||
    getSpec(specs, ['cena', 'price']) ||
    cleanText($('.ads_price').first().text(), 60);
  const priceEur = parsePriceEur(priceRaw) || fallback?.priceEur || 0;

  const cityRaw =
    getSpec(specs, ['pilsēta', 'atrašanās vieta', 'vieta', 'city']) ||
    cleanText($('#tdo_20').text(), 80);

  const vinRaw =
    getSpec(specs, ['vin', 'šasijas nr', 'vin kods']) || cleanText($('#tdo_34').text(), 40);

  const descriptionRaw = cleanText($('#msg_div_msg').clone().find('table').remove().end().text(), 2200);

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

  const images = dedupeImages(rawImages.filter(Boolean), 12);

  // Check equipment/features listed in options or description
  const featureLines: string[] = [];
  $('.ads_opt_name').each((_, el) => {
    const key = cleanText($(el).text(), 80).replace(/:$/, '');
    const val = cleanText($(el).next('td').text(), 120);
    if (val && /^(ir|jā|yes)$/i.test(val) && key) {
      featureLines.push(key);
    }
  });

  const categorizedFeatures =
    featureLines.length > 0 ? [{ category: 'Equipment', items: featureLines.slice(0, 24) }] : [];

  const sellerText = `${descriptionRaw} ${cleanText($('.ads_contacts').text(), 200)}`.toLowerCase();
  const sellerType =
    /autosalons|sia\s|autoplacis|auto tirdzniec|dīler|dealer/i.test(sellerText)
      ? 'dealer'
      : 'private';

  const title = cleanText(
    [year > 0 ? String(year) : '', make, model, engineRaw ? engineRaw.split(' ')[0] : '']
      .filter(Boolean)
      .join(' '),
    140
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
    city: cleanText(cityRaw, 60) || null,
    sellerType,
    taValidUntil: normalizeTaValidity(taRaw),
    fuelConsumption: 'Not listed',
    images,
    categorizedFeatures,
    description: descriptionRaw || fallback?.summary || '',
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
  const cleaned = cleanText(raw, 100);
  if (!cleaned) {
    return { make: makeHint || '', model: modelHint || '' };
  }
  if (makeHint && cleaned.toLowerCase().startsWith(makeHint.toLowerCase())) {
    return {
      make: makeHint,
      model: cleanText(cleaned.slice(makeHint.length), 60) || modelHint || '',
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
