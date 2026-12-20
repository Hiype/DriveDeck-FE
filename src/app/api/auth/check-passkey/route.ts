import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  email: z.string().trim().email().max(320),
});

// Lightweight in-memory rate limit per client IP (20 requests / minute)
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;
const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = ipBuckets.get(ip);
  if (!bucket || bucket.resetAt <= now) {
    ipBuckets.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    if (ipBuckets.size > 2000) {
      for (const [k, v] of ipBuckets) {
        if (v.resetAt <= now) ipBuckets.delete(k);
      }
    }
    return true;
  }
  if (bucket.count >= MAX_REQUESTS) return false;
  bucket.count += 1;
  return true;
}

export async function POST(req: Request) {
  const forwarded = req.headers.get('x-forwarded-for');
  const clientIp = (forwarded?.split(',')[0] || req.headers.get('x-real-ip') || 'local').trim();
  if (!checkRateLimit(clientIp)) {
    return NextResponse.json({ hasPasskey: false }, { status: 429 });
  }

  let parsedBody: z.infer<typeof bodySchema>;
  try {
    parsedBody = bodySchema.parse(await req.json());
  } catch {
    return NextResponse.json({ hasPasskey: false }, { status: 400 });
  }

  try {
    await ensureDatabaseReady();
    const email = parsedBody.email.toLowerCase();

    const [row] = await getDb()
      .select({ id: schema.passkey.id })
      .from(schema.user)
      .innerJoin(schema.passkey, eq(schema.passkey.userId, schema.user.id))
      .where(eq(schema.user.email, email))
      .limit(1);

    return NextResponse.json({ hasPasskey: Boolean(row) });
  } catch (err) {
    console.error('[auth/check-passkey] Lookup failed:', err);
    return NextResponse.json({ hasPasskey: false });
  }
}
