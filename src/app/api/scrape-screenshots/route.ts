import { NextResponse } from 'next/server';
import {
  CAR_EXTRACTION_SCHEMA,
  getGenAiClient,
  parseJsonSafe,
  sanitizeExtractedPayload,
} from '@/src/lib/server/listingScraper';

import { requireSession } from '@/src/lib/server/sessionGuard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const authResult = await requireSession(req, { requireVerifiedEmail: true });
  if (!authResult.ok) return authResult.response;

  let body: { screenshots?: unknown; sourceUrl?: unknown } = {};
  try {
    body = (await req.json()) as { screenshots?: unknown; sourceUrl?: unknown };
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const screenshots = Array.isArray(body?.screenshots) ? body.screenshots : [];
  const sourceUrl = typeof body?.sourceUrl === 'string' ? body.sourceUrl.trim() : '';

  if (screenshots.length === 0 || screenshots.length > 4) {
    return NextResponse.json(
      { error: 'Please upload between 1 and 4 screenshots.' },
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

  try {
    const imageBlocks = screenshots
      .filter(
        (s: unknown): s is { data: string; mimeType: string } =>
          Boolean(s && typeof s === 'object' && typeof (s as Record<string, unknown>).data === 'string')
      )
      .map((s: { data: string; mimeType: string }) => ({
        type: 'image' as const,
        mime_type: s.mimeType || 'image/jpeg',
        data: s.data,
      }));

    if (imageBlocks.length === 0) {
      return NextResponse.json({ error: 'Invalid screenshot payload.' }, { status: 400 });
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction:
        'You read car advertisement screenshots and extract complete structured vehicle specifications. ' +
        'Convert miles to kilometers if mileage is shown in miles. ' +
        'Group all visible equipment/options into categorizedFeatures. ' +
        'If no vehicle listing details are visible, set extractionSucceeded to false.',
      input: [
        ...imageBlocks,
        {
          type: 'text',
          text: `Extract the car listing details from these screenshots.${sourceUrl ? ` Original listing URL: ${sourceUrl}` : ''}`,
        },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CAR_EXTRACTION_SCHEMA,
      },
    });

    const parsed = parseJsonSafe(interaction.output_text);
    if (!parsed || !parsed.extractionSucceeded) {
      return NextResponse.json(
        {
          error:
            'Could not read car specifications from those screenshots. Try clearer captures showing price and specs.',
        },
        { status: 422 }
      );
    }

    const clean = sanitizeExtractedPayload(parsed, sourceUrl, []);
    return NextResponse.json({
      ok: true,
      listing: { ...clean, extractionMethod: 'screenshot' },
    });
  } catch (err) {
    console.error('Screenshot extraction error:', err);
    return NextResponse.json(
      { error: 'Failed to analyze screenshots with Gemini.' },
      { status: 500 }
    );
  }
}
