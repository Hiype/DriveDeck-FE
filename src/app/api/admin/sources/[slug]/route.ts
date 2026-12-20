import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requireSiteAdmin } from '@/src/lib/server/entitlements';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  enabled: z.boolean(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const guard = await requireSiteAdmin(req);
  if (!guard.ok) return guard.response;

  const { slug } = await context.params;
  const cleanSlug = slug.trim();
  if (!cleanSlug || cleanSlug.length > 60) {
    return NextResponse.json({ error: 'Invalid source slug.' }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const updated = await getDb()
    .update(schema.scraperSources)
    .set({ enabled: parsed.data.enabled, updatedAt: new Date() })
    .where(eq(schema.scraperSources.slug, cleanSlug))
    .returning({ slug: schema.scraperSources.slug, enabled: schema.scraperSources.enabled });

  if (updated.length === 0) {
    return NextResponse.json({ error: 'Source not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true, source: updated[0] });
}
