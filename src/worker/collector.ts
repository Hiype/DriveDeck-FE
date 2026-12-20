import 'dotenv/config';
import { asc, eq } from 'drizzle-orm';
import { Client } from 'pg';
import { ensureDatabaseReady, getDb, getPool, schema } from '@/src/db';
import {
  createScheduledRun,
  executeCollectorRun,
  touchWorkerHeartbeat,
} from '@/src/lib/collector/runner';

const CHANNEL_NAME = 'drivedeck_collector_jobs';
const POLL_INTERVAL_MS = 15_000;
const HEARTBEAT_INTERVAL_MS = 60_000;

let isProcessingQueue = false;
let shuttingDown = false;

function resolveIntervalMs(): number {
  const rawHours = Number(process.env.COLLECTOR_INTERVAL_HOURS || '6');
  const clampedHours = Number.isFinite(rawHours) && rawHours >= 1 && rawHours <= 48 ? rawHours : 6;
  return clampedHours * 60 * 60 * 1000;
}

async function processQueuedRuns(): Promise<void> {
  if (isProcessingQueue || shuttingDown) return;
  isProcessingQueue = true;

  try {
    const db = getDb();
    while (!shuttingDown) {
      const [nextRun] = await db
        .select({
          id: schema.scraperRuns.id,
          sourceSlug: schema.scraperRuns.sourceSlug,
        })
        .from(schema.scraperRuns)
        .where(eq(schema.scraperRuns.status, 'queued'))
        .orderBy(asc(schema.scraperRuns.createdAt))
        .limit(1);

      if (!nextRun) break;

      console.log(`[collector-worker] Starting run ${nextRun.id} (${nextRun.sourceSlug})`);
      await executeCollectorRun({
        runId: nextRun.id,
        sourceSlug: nextRun.sourceSlug,
      });
    }
  } catch (err) {
    console.error('[collector-worker] Queue processing error:', err);
  } finally {
    isProcessingQueue = false;
  }
}

async function main(): Promise<void> {
  if (process.env.COLLECTOR_ENABLED === 'false') {
    console.log('[collector-worker] Disabled via COLLECTOR_ENABLED=false. Standing by.');
  }

  await ensureDatabaseReady();
  await touchWorkerHeartbeat();

  const intervalMs = resolveIntervalMs();
  const intervalHours = Math.round((intervalMs / 3_600_000) * 10) / 10;
  console.log(
    `[collector-worker] Ready. Scheduled sync interval: every ${intervalHours}h. Listening on ${CHANNEL_NAME}.`
  );

  // Dedicated LISTEN connection for instant Admin "Sync Now" triggers
  let listener: Client | null = null;
  const connectListener = async () => {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString || shuttingDown) return;

    const client = new Client({ connectionString });
    client.on('notification', (msg) => {
      if (msg.channel === CHANNEL_NAME) {
        void processQueuedRuns();
      }
    });
    client.on('error', (err) => {
      console.warn('[collector-worker] LISTEN connection error:', err.message);
    });
    client.on('end', () => {
      if (!shuttingDown) {
        setTimeout(() => void connectListener(), 5_000);
      }
    });

    try {
      await client.connect();
      await client.query(`LISTEN ${CHANNEL_NAME}`);
      listener = client;
    } catch (err) {
      console.warn('[collector-worker] Unable to connect LISTEN client:', err);
      setTimeout(() => void connectListener(), 5_000);
    }
  };
  await connectListener();

  const pollTimer = setInterval(() => {
    void processQueuedRuns();
  }, POLL_INTERVAL_MS);

  const heartbeatTimer = setInterval(() => {
    void touchWorkerHeartbeat().catch(() => {});
  }, HEARTBEAT_INTERVAL_MS);

  let scheduleTimer: NodeJS.Timeout | null = null;
  if (process.env.COLLECTOR_ENABLED !== 'false') {
    // Queue an initial scheduled sync shortly after boot if DB has no recent completed runs
    setTimeout(() => {
      void (async () => {
        try {
          const [lastCompleted] = await getDb()
            .select({ finishedAt: schema.scraperRuns.finishedAt })
            .from(schema.scraperRuns)
            .where(eq(schema.scraperRuns.status, 'completed'))
            .orderBy(asc(schema.scraperRuns.finishedAt))
            .limit(1);

          const ageMs = lastCompleted?.finishedAt
            ? Date.now() - lastCompleted.finishedAt.getTime()
            : Infinity;

          if (ageMs >= intervalMs) {
            await createScheduledRun();
            await processQueuedRuns();
          }
        } catch (err) {
          console.error('[collector-worker] Initial schedule check failed:', err);
        }
      })();
    }, 5_000);

    scheduleTimer = setInterval(() => {
      void (async () => {
        try {
          await createScheduledRun();
          await processQueuedRuns();
        } catch (err) {
          console.error('[collector-worker] Scheduled sync enqueue failed:', err);
        }
      })();
    }, intervalMs);
  }

  // Drain any queued runs left over before restart
  void processQueuedRuns();

  const shutdown = async () => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log('[collector-worker] Shutting down gracefully...');
    clearInterval(pollTimer);
    clearInterval(heartbeatTimer);
    if (scheduleTimer) clearInterval(scheduleTimer);
    if (listener) await listener.end().catch(() => {});
    await getPool().end().catch(() => {});
    process.exit(0);
  };

  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((err) => {
  console.error('[collector-worker] Fatal startup error:', err);
  process.exit(1);
});
