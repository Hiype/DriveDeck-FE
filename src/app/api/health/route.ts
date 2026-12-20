import { NextResponse } from 'next/server';
import { getDatabaseUrl, pingDatabase } from '@/src/db';
import { getAuthProviderFlags } from '@/src/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const databaseConfigured = Boolean(getDatabaseUrl());
  const databaseHealthy = databaseConfigured ? await pingDatabase() : false;
  const authFlags = getAuthProviderFlags();

  const status = !databaseConfigured || databaseHealthy ? 200 : 503;

  return NextResponse.json(
    {
      ok: databaseConfigured ? databaseHealthy : true,
      env: process.env.NODE_ENV || 'development',
      framework: 'nextjs',
      databaseConfigured,
      databaseHealthy,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      smtpConfigured: authFlags.smtpEnabled,
      googleOAuthConfigured: authFlags.googleEnabled,
      facebookOAuthConfigured: authFlags.facebookEnabled,
    },
    { status }
  );
}
