import * as cheerio from 'cheerio';
import { GoogleGenAI } from '@google/genai';

export function getGenAiClient(): GoogleGenAI | null {
  if (!process.env.GEMINI_API_KEY) return null;
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export const CAR_EXTRACTION_SCHEMA = {
  type: 'object',
  properties: {
    extractionSucceeded: {
      type: 'boolean',
      description: 'True if real vehicle listing details were found; false if blocked, captcha, or no car data.',
    },
    title: { type: 'string', description: 'Concise vehicle title, e.g. 2022 Porsche Taycan Cross Turismo 4S' },
    make: { type: 'string', description: 'Manufacturer / brand name, e.g. Porsche' },
    model: { type: 'string', description: 'Model name, e.g. Taycan Cross Turismo' },
    year: { type: 'integer', description: 'Model year between 1900 and 2035' },
    price: { type: 'number', description: 'Numeric asking price without currency symbol, or 0 if unknown' },
    currency: { type: 'string', description: '3-letter currency code or symbol such as EUR, USD, GBP' },
    engineType: {
      type: 'string',
      enum: ['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other'],
      description: 'Normalized fuel / powertrain category',
    },
    transmission: {
      type: 'string',
      enum: ['Automatic', 'Manual'],
      description: 'Normalized gearbox type',
    },
    mileageKm: { type: 'integer', description: 'Odometer mileage converted to kilometers as an integer' },
    color: { type: 'string', description: 'Exterior color, e.g. Forest Green Metallic' },
    fuelConsumption: {
      type: 'string',
      description: 'Fuel economy or electric consumption/range, e.g. 6.8 L/100km or 450 km WLTP',
    },
    description: { type: 'string', description: 'Clean summary of the seller description and condition' },
    images: {
      type: 'array',
      items: { type: 'string' },
      description: 'Array of high-resolution vehicle photo URLs from the listing',
    },
    categorizedFeatures: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: {
            type: 'string',
            description: 'Feature category such as Performance, Safety, Comfort & Tech, Exterior, Interior',
          },
          items: {
            type: 'array',
            items: { type: 'string' },
            description: 'Specific features in this category',
          },
        },
        required: ['category', 'items'],
      },
      description: 'Vehicle equipment and features grouped into clean categories',
    },
  },
  required: [
    'extractionSucceeded',
    'title',
    'make',
    'model',
    'year',
    'price',
    'currency',
    'engineType',
    'transmission',
    'mileageKm',
    'color',
    'fuelConsumption',
    'description',
    'images',
    'categorizedFeatures',
  ],
};

export function isSafeExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      /^127\./.test(host) ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function normalizeUrl(candidate: string, base: URL): string | null {
  try {
    if (!candidate || candidate.startsWith('data:') || candidate.startsWith('blob:')) return null;
    const resolved = new URL(candidate.trim(), base);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return null;
    const lower = resolved.href.toLowerCase();
    if (
      lower.includes('favicon') ||
      lower.includes('logo') ||
      lower.includes('sprite') ||
      lower.includes('avatar') ||
      lower.includes('pixel') ||
      lower.includes('1x1') ||
      lower.includes('.svg') ||
      lower.includes('doubleclick') ||
      lower.includes('analytics')
    ) {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

export function extractHtmlSignals(html: string, baseUrl: URL) {
  const $ = cheerio.load(html);
  const images = new Set<string>();

  const addImg = (raw?: string | null) => {
    if (!raw) return;
    const norm = normalizeUrl(raw, baseUrl);
    if (norm) images.add(norm);
  };

  $('meta[property="og:image"], meta[name="twitter:image"], meta[property="og:image:url"]').each((_, el) => {
    addImg($(el).attr('content'));
  });

  const jsonLdBlocks: string[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).text().trim();
    if (raw) {
      jsonLdBlocks.push(raw.slice(0, 8000));
      try {
        const parsed = JSON.parse(raw);
        const scan = (node: unknown) => {
          if (!node || typeof node !== 'object') return;
          if (Array.isArray(node)) {
            node.forEach(scan);
            return;
          }
          const rec = node as Record<string, unknown>;
          if (typeof rec.image === 'string') addImg(rec.image);
          if (Array.isArray(rec.image)) {
            rec.image.forEach((img) => {
              if (typeof img === 'string') addImg(img);
              else if (img && typeof img === 'object' && typeof (img as Record<string, unknown>).url === 'string') {
                addImg((img as Record<string, unknown>).url as string);
              }
            });
          }
          Object.values(rec).forEach((v) => {
            if (typeof v === 'object') scan(v);
          });
        };
        scan(parsed);
      } catch {
        // Ignore malformed JSON-LD
      }
    }
  });

  $('img, source').each((_, el) => {
    const attrs = ['src', 'data-src', 'data-lazy', 'data-original', 'data-url'];
    for (const attr of attrs) {
      addImg($(el).attr(attr));
    }
    const srcset = $(el).attr('srcset') || $(el).attr('data-srcset');
    if (srcset) {
      const parts = srcset.split(',').map((s) => s.trim().split(/\s+/)[0]);
      if (parts.length > 0) addImg(parts[parts.length - 1]);
    }
  });

  const urlMatches = html.match(/https?:\/\/[^"'\s<>]+\.(?:jpg|jpeg|png|webp)(?:\?[^"'\s<>]*)?/gi) ?? [];
  for (const m of urlMatches.slice(0, 60)) {
    addImg(m);
  }

  $('script, style, noscript, svg, iframe').remove();
  const titleText = $('title').text().trim();
  const metaDesc = $('meta[name="description"], meta[property="og:description"]').first().attr('content') || '';
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 22000);

  return {
    titleText,
    metaDesc,
    jsonLd: jsonLdBlocks.join('\n').slice(0, 10000),
    bodyText,
    candidateImages: Array.from(images).slice(0, 20),
  };
}

export function sanitizeExtractedPayload(
  raw: Record<string, unknown>,
  sourceUrl: string,
  fallbackImages: string[]
) {
  const validEngines = new Set(['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other']);
  const validTrans = new Set(['Automatic', 'Manual']);

  const rawImages = Array.isArray(raw.images)
    ? raw.images.filter((u): u is string => typeof u === 'string' && u.startsWith('http'))
    : [];
  const mergedImages = Array.from(new Set([...rawImages, ...fallbackImages])).slice(0, 20);

  const rawCats = Array.isArray(raw.categorizedFeatures) ? raw.categorizedFeatures : [];
  const categorizedFeatures = rawCats
    .filter((c): c is { category: string; items: string[] } => Boolean(c && typeof c === 'object'))
    .slice(0, 15)
    .map((c) => ({
      category: String(c.category || 'Features').slice(0, 48),
      items: Array.isArray(c.items)
        ? c.items.map((item) => String(item).trim()).filter(Boolean).slice(0, 20)
        : [],
    }))
    .filter((c) => c.items.length > 0);

  const yearNum = Number(raw.year);
  const priceNum = Number(raw.price);
  const mileageNum = Number(raw.mileageKm);

  return {
    extractionSucceeded: Boolean(raw.extractionSucceeded),
    title: String(raw.title || 'Vehicle Listing').trim().slice(0, 180),
    make: String(raw.make || '').trim().slice(0, 80),
    model: String(raw.model || '').trim().slice(0, 80),
    year: Number.isFinite(yearNum) && yearNum >= 1900 && yearNum <= 2035 ? Math.round(yearNum) : 2022,
    price: Number.isFinite(priceNum) && priceNum >= 0 ? priceNum : 0,
    currency: String(raw.currency || 'EUR').trim().slice(0, 12) || 'EUR',
    engineType: validEngines.has(String(raw.engineType)) ? String(raw.engineType) : 'Other',
    transmission: validTrans.has(String(raw.transmission)) ? String(raw.transmission) : 'Automatic',
    mileageKm: Number.isFinite(mileageNum) && mileageNum >= 0 ? Math.round(mileageNum) : 0,
    color: String(raw.color || 'Unspecified').trim().slice(0, 60) || 'Unspecified',
    fuelConsumption: String(raw.fuelConsumption || 'Not listed').trim().slice(0, 80) || 'Not listed',
    description: String(raw.description || '').trim().slice(0, 5000),
    images: mergedImages,
    categorizedFeatures,
    sourceUrl: sourceUrl.slice(0, 2000),
  };
}

export function parseJsonSafe(text?: string): Record<string, unknown> | null {
  if (!text) return null;
  const cleaned = text.trim().replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}
