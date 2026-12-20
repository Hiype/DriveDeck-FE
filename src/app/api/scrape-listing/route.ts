import { NextResponse } from 'next/server';
import {
  CAR_EXTRACTION_SCHEMA,
  extractHtmlSignals,
  getGenAiClient,
  isSafeExternalUrl,
  parseJsonSafe,
  sanitizeExtractedPayload,
} from '@/src/lib/server/listingScraper';

import { requireSession } from '@/src/lib/server/sessionGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authResult = await requireSession(req, { requireVerifiedEmail: true });
  if (!authResult.ok) return authResult.response;

  let body: { url?: unknown } = {};
  try {
    body = (await req.json()) as { url?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const rawUrl = typeof body?.url === 'string' ? body.url : '';
  const parsedUrl = isSafeExternalUrl(rawUrl);
  if (!parsedUrl) {
    return NextResponse.json(
      { error: 'Please provide a valid public http(s) car listing URL.' },
      { status: 400 }
    );
  }

  const ai = getGenAiClient();
  if (!ai) {
    return NextResponse.json(
      { error: 'Gemini API key is not configured on the server.' },
      { status: 500 }
    );
  }

  let htmlSignals: ReturnType<typeof extractHtmlSignals> | null = null;
  let htmlBlocked = false;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const response = await fetch(parsedUrl.href, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    clearTimeout(timer);

    if (response.ok) {
      const html = await response.text();
      const looksLikeBotWall =
        html.length < 1200 ||
        /cf-browser-verification|captcha|access denied|enable javascript and cookies/i.test(
          html.slice(0, 4000)
        );
      if (!looksLikeBotWall) {
        htmlSignals = extractHtmlSignals(html, parsedUrl);
      } else {
        htmlBlocked = true;
      }
    } else {
      htmlBlocked = true;
    }
  } catch {
    htmlBlocked = true;
  }

  if (htmlSignals && !htmlBlocked && htmlSignals.bodyText.length > 150) {
    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        system_instruction:
          'You extract structured vehicle advertisement data from scraped webpage text, JSON-LD, and candidate image URLs. ' +
          'Convert miles to kilometers (1 mile = 1.60934 km) if mileage is in miles. ' +
          'Group vehicle features logically (e.g., Performance, Safety, Comfort & Tech, Exterior, Interior). ' +
          'If the text is a captcha, block page, or not a vehicle listing, set extractionSucceeded to false.',
        input:
          `Listing URL: ${parsedUrl.href}\n` +
          `Page Title: ${htmlSignals.titleText}\n` +
          `Meta Description: ${htmlSignals.metaDesc}\n` +
          `JSON-LD:\n${htmlSignals.jsonLd}\n\n` +
          `Candidate Images:\n${htmlSignals.candidateImages.join('\n')}\n\n` +
          `Page Text:\n${htmlSignals.bodyText}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: CAR_EXTRACTION_SCHEMA,
        },
      });

      const parsed = parseJsonSafe(interaction.output_text);
      if (parsed && parsed.extractionSucceeded) {
        const clean = sanitizeExtractedPayload(parsed, parsedUrl.href, htmlSignals.candidateImages);
        if (clean.title && (clean.price > 0 || clean.make || clean.images.length > 0)) {
          return NextResponse.json({
            ok: true,
            needsScreenshot: false,
            listing: { ...clean, extractionMethod: 'html' },
          });
        }
      }
    } catch (err) {
      console.error('Stage 1 Gemini extraction error:', err);
    }
  }

  try {
    const groundingInteraction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      tools: [{ type: 'url_context' }, { type: 'google_search' }],
      system_instruction:
        'Inspect the provided car listing URL and search for its public vehicle listing details. ' +
        'Extract accurate price, year, mileage in km, engineType, transmission, color, fuelConsumption, description, image URLs, and categorized features. ' +
        'If the page cannot be read or details cannot be verified, set extractionSucceeded to false.',
      input:
        `Extract all vehicle listing details from this car ad URL: ${parsedUrl.href}\n` +
        (htmlSignals?.candidateImages?.length
          ? `Known candidate image URLs:\n${htmlSignals.candidateImages.join('\n')}`
          : ''),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAR_EXTRACTION_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(groundingInteraction.output_text);
    if (parsed && parsed.extractionSucceeded) {
      const clean = sanitizeExtractedPayload(
        parsed,
        parsedUrl.href,
        htmlSignals?.candidateImages ?? []
      );
      if (clean.title && (clean.make || clean.price > 0)) {
        return NextResponse.json({
          ok: true,
          needsScreenshot: false,
          listing: { ...clean, extractionMethod: 'gemini-grounding' },
        });
      }
    }
  } catch (err) {
    console.error('Stage 2 Gemini grounding fallback error:', err);
  }

  return NextResponse.json({
    ok: false,
    needsScreenshot: true,
    message:
      'This listing site blocked automated access. Upload 1 to 4 screenshots of the ad so Gemini can read the specs and photos directly.',
    partialImages: htmlSignals?.candidateImages ?? [],
  });
}
