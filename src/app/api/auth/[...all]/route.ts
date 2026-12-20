import { NextResponse } from 'next/server';
import { toNextJsHandler } from 'better-auth/next-js';
import { ensureDatabaseReady } from '@/src/db';
import { getAuth } from '@/src/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function handle(req: Request, method: 'GET' | 'POST') {
  try {
    await ensureDatabaseReady();
  } catch (err) {
    console.error('[auth] Database initialization error:', err);
    return NextResponse.json(
      { error: 'Database is not ready. Please check PostgreSQL connection.' },
      { status: 503 }
    );
  }

  const handlers = toNextJsHandler(getAuth());
  return handlers[method](req);
}

export async function GET(req: Request) {
  return handle(req, 'GET');
}

export async function POST(req: Request) {
  return handle(req, 'POST');
}
