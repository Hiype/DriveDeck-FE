import { NextResponse } from 'next/server';
import { getAuthProviderFlags } from '@/src/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getAuthProviderFlags());
}
