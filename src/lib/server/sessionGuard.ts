import { NextResponse } from 'next/server';
import { and, eq } from 'drizzle-orm';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import { getAuth } from '@/src/lib/auth';
import type { GroupRole, UserRole } from '@/src/types';

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerified: boolean;
  role: UserRole;
}

export interface SessionGuardResult {
  ok: boolean;
  user?: AuthenticatedUser;
  response?: NextResponse;
}

export interface GroupGuardResult {
  ok: boolean;
  user?: AuthenticatedUser;
  role?: GroupRole;
  response?: NextResponse;
}

function isAdminEmailMatch(email: string): boolean {
  const raw = process.env.ADMIN_EMAILS?.trim();
  if (!raw) return false;
  const set = new Set(
    raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  return set.has(email.trim().toLowerCase());
}

export async function requireSession(
  req: Request,
  options: { requireVerifiedEmail?: boolean } = {}
): Promise<SessionGuardResult> {
  const { requireVerifiedEmail = true } = options;

  try {
    await ensureDatabaseReady();
  } catch (err) {
    console.error('[api] Database unavailable:', err);
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Database is not ready. Please try again shortly.' },
        { status: 503 }
      ),
    };
  }

  const sessionData = await getAuth().api.getSession({ headers: req.headers });
  if (!sessionData?.user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Authentication required.' }, { status: 401 }),
    };
  }

  if (requireVerifiedEmail && !sessionData.user.emailVerified) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Please verify your email address first.' },
        { status: 403 }
      ),
    };
  }

  const rawRole = (sessionData.user as { role?: string }).role;
  let role: UserRole = rawRole === 'admin' ? 'admin' : 'user';
  if (role !== 'admin' && isAdminEmailMatch(sessionData.user.email)) {
    try {
      await getDb()
        .update(schema.user)
        .set({ role: 'admin', updatedAt: new Date() })
        .where(eq(schema.user.id, sessionData.user.id));
      role = 'admin';
    } catch {
      // ignore transient role sync failure
    }
  }

  return {
    ok: true,
    user: {
      id: sessionData.user.id,
      email: sessionData.user.email,
      name: sessionData.user.name || sessionData.user.email.split('@')[0] || 'Driver',
      image: sessionData.user.image ?? null,
      emailVerified: Boolean(sessionData.user.emailVerified),
      role,
    },
  };
}

export async function getGroupMembershipRole(
  groupId: string,
  userId: string
): Promise<GroupRole | null> {
  const [row] = await getDb()
    .select({ role: schema.groupMembers.role })
    .from(schema.groupMembers)
    .where(and(eq(schema.groupMembers.groupId, groupId), eq(schema.groupMembers.userId, userId)))
    .limit(1);

  return row?.role ?? null;
}

export async function requireGroupMember(
  req: Request,
  groupId: string,
  options: { requireAdmin?: boolean } = {}
): Promise<GroupGuardResult> {
  const session = await requireSession(req, { requireVerifiedEmail: true });
  if (!session.ok || !session.user) {
    return { ok: false, response: session.response };
  }

  const cleanGroupId = groupId.trim();
  if (!cleanGroupId || cleanGroupId.length > 80) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Invalid group ID.' }, { status: 400 }),
    };
  }

  const role = await getGroupMembershipRole(cleanGroupId, session.user.id);
  if (!role) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Group access denied.' }, { status: 403 }),
    };
  }

  if (options.requireAdmin && role !== 'admin') {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Admin permission required.' }, { status: 403 }),
    };
  }

  return { ok: true, user: session.user, role };
}
