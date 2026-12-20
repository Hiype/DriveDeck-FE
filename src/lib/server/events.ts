import { Client } from 'pg';
import { sql } from 'drizzle-orm';
import { getDatabaseUrl, getDb } from '@/src/db';

export type GroupEventType =
  | 'group:updated'
  | 'member:updated'
  | 'member:removed'
  | 'listing:created'
  | 'listing:updated'
  | 'listing:deleted'
  | 'vote:updated';

export interface GroupEventPayload {
  groupId: string;
  type: GroupEventType;
  entityId?: string;
  actorId?: string;
  ts: number;
}

const CHANNEL = 'drivedeck_events';

type Listener = (event: GroupEventPayload) => void;

const globalForEvents = globalThis as typeof globalThis & {
  __drivedeckEventListeners?: Map<string, Set<Listener>>;
  __drivedeckListenClient?: Client | null;
  __drivedeckListenConnecting?: boolean;
  __drivedeckListenRetryTimer?: ReturnType<typeof setTimeout> | null;
};

function getListenersMap(): Map<string, Set<Listener>> {
  if (!globalForEvents.__drivedeckEventListeners) {
    globalForEvents.__drivedeckEventListeners = new Map();
  }
  return globalForEvents.__drivedeckEventListeners;
}

function dispatchEvent(payload: GroupEventPayload): void {
  const listeners = getListenersMap().get(payload.groupId);
  if (!listeners || listeners.size === 0) return;
  for (const listener of listeners) {
    try {
      listener(payload);
    } catch {
      // Never let a disconnected listener interrupt dispatch
    }
  }
}

function scheduleReconnect(): void {
  if (globalForEvents.__drivedeckListenRetryTimer) return;
  if (getListenersMap().size === 0) return;
  globalForEvents.__drivedeckListenRetryTimer = setTimeout(() => {
    globalForEvents.__drivedeckListenRetryTimer = null;
    void ensureListenerConnected();
  }, 2000);
}

async function ensureListenerConnected(): Promise<void> {
  if (globalForEvents.__drivedeckListenClient || globalForEvents.__drivedeckListenConnecting) {
    return;
  }
  const connectionString = getDatabaseUrl();
  if (!connectionString) return;

  globalForEvents.__drivedeckListenConnecting = true;
  const client = new Client({ connectionString });

  client.on('notification', (msg) => {
    if (msg.channel !== CHANNEL || !msg.payload) return;
    try {
      const parsed = JSON.parse(msg.payload) as GroupEventPayload;
      if (parsed && typeof parsed.groupId === 'string' && typeof parsed.type === 'string') {
        dispatchEvent(parsed);
      }
    } catch {
      // Ignore malformed notification payloads
    }
  });

  client.on('error', () => {
    if (globalForEvents.__drivedeckListenClient === client) {
      globalForEvents.__drivedeckListenClient = null;
    }
    client.end().catch(() => {});
    scheduleReconnect();
  });

  client.on('end', () => {
    if (globalForEvents.__drivedeckListenClient === client) {
      globalForEvents.__drivedeckListenClient = null;
    }
    scheduleReconnect();
  });

  try {
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    globalForEvents.__drivedeckListenClient = client;
  } catch {
    client.end().catch(() => {});
    scheduleReconnect();
  } finally {
    globalForEvents.__drivedeckListenConnecting = false;
  }
}

export function subscribeToGroupEvents(groupId: string, listener: Listener): () => void {
  const map = getListenersMap();
  let set = map.get(groupId);
  if (!set) {
    set = new Set();
    map.set(groupId, set);
  }
  set.add(listener);

  void ensureListenerConnected();

  return () => {
    const current = map.get(groupId);
    if (!current) return;
    current.delete(listener);
    if (current.size === 0) {
      map.delete(groupId);
    }
  };
}

/**
 * Emits a lightweight PostgreSQL NOTIFY event so all connected SSE clients in the group
 * reconcile state immediately without requiring Redis or an external broker.
 */
export async function emitGroupEvent(
  event: Omit<GroupEventPayload, 'ts'>,
  executor?: { execute: (q: ReturnType<typeof sql>) => Promise<unknown> }
): Promise<void> {
  const payload: GroupEventPayload = {
    ...event,
    ts: Date.now(),
  };
  const serialized = JSON.stringify(payload);
  try {
    const target = executor ?? getDb();
    await target.execute(sql`SELECT pg_notify(${CHANNEL}, ${serialized})`);
  } catch (err) {
    console.error('[events] Failed to emit pg_notify:', err);
  }
}
