import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import { requireUltimatePlan } from '@/src/lib/server/entitlements';
import { marketFilterSchema } from '@/src/lib/server/marketQueries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const createPresetSchema = z.object({
  name: z.string().trim().min(1).max(60),
  filters: marketFilterSchema,
});

export async function GET(req: Request) {
  const guard = await requireUltimatePlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const rows = await getDb()
    .select()
    .from(schema.marketFilterPresets)
    .where(eq(schema.marketFilterPresets.userId, guard.user.id))
    .orderBy(desc(schema.marketFilterPresets.updatedAt))
    .limit(25);

  return NextResponse.json({
    presets: rows.map((row) => ({
      id: row.id,
      name: row.name,
      filters: row.filters,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
  });
}

export async function POST(req: Request) {
  const guard = await requireUltimatePlan(req);
  if (!guard.ok || !guard.user) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = createPresetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Please provide a preset name and valid filters.' }, { status: 400 });
  }

  const id = `pst_${crypto.randomBytes(6).toString('hex')}`;
  const now = new Date();

  await getDb().insert(schema.marketFilterPresets).values({
    id,
    userId: guard.user.id,
    name: parsed.data.name,
    filters: parsed.data.filters,
    createdAt: now,
    updatedAt: now,
  });

  return NextResponse.json({
    preset: {
      id,
      name: parsed.data.name,
      filters: parsed.data.filters,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    },
  });
}
