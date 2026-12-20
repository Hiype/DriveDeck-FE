import { NextResponse } from 'next/server';
import { normalizeGaMeasurementId } from '@/src/lib/analytics';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const raw =
    process.env.GA_MEASUREMENT_ID ||
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID ||
    null;

  return NextResponse.json({
    measurementId: normalizeGaMeasurementId(raw),
  });
}
