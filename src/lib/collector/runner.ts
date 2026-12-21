import crypto from 'node:crypto';
import { and, count, eq, inArray, lt } from 'drizzle-orm';
import { getDb, getPool, schema } from '../../db';
import { LATVIA_COLLECTOR_SOURCES, getCollectorSource } from './sources';
import {
  buildMarketListingId,
  isHostAllowed,
  normalizeSafeHttpUrl,
  type CollectSourceOptions,
  type CollectorProgressStats,
  type CollectorSourceDefinition,
  type ParsedMarketListing,
  type SourceCollectionResult,
} from './types';
import {
  extractSsComNextPageUrl,
  isSsComListingInactive,
  parseSsComDetailHtml,
  parseSsComIndexHtml,
  type SsComIndexParseStats,
} from './parsers/ssCom';
import {
  extractDetailLinksFromCatalogHtml,
  parseStructuredListingsFromHtml,
} from './parsers/genericStructured';
import { emitGroupEvent } from '../server/events';

const COLLECTOR_LOCK_KEY = 74829103;
const MAX_RESPONSE_BYTES = 2_500_000;
const REQUEST_TIMEOUT_MS = 12_000;
const POLITE_DELAY_MS = 1_100;
const BATCH_PERSIST_SIZE = 40;
const PROGRESS_LOG_INTERVAL_MS = 20_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getUserAgent(): string {
  return (
    process.env.COLLECTOR_USER_AGENT?.trim() ||
    'DriveDeckCatalogBot/1.0 (+https://drivedeck.local)'
  );
}

function buildFetchHeaders(): Record<string, string> {
  return {
    'User-Agent': getUserAgent(),
    Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
    'Accept-Language': 'lv,en;q=0.8',
  };
}

async function politeFetchHtml(
  url: string,
  allowedHosts: string[]
): Promise<string> {
  const safeUrl = normalizeSafeHttpUrl(url);
  if (!safeUrl || !isHostAllowed(safeUrl, allowedHosts)) {
    throw new Error(`Blocked URL outside allowlist: ${url}`);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(safeUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: buildFetchHeaders(),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} fetching ${safeUrl}`);
    }

    if (res.url && !isHostAllowed(res.url, allowedHosts)) {
      throw new Error(`Redirect left allowlist: ${res.url}`);
    }

    const contentLength = Number(res.headers.get('content-length') || '0');
    if (contentLength > MAX_RESPONSE_BYTES) {
      throw new Error(`Response too large (${contentLength} bytes)`);
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_RESPONSE_BYTES) {
      throw new Error(`Response exceeded max size (${buffer.byteLength} bytes)`);
    }

    return new TextDecoder('utf-8').decode(buffer);
  } finally {
    clearTimeout(timeout);
  }
}

function isHttpGoneError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return /^HTTP (404|410)\b/.test(message);
}

type ListingProbeResult =
  | { kind: 'inactive'; reason: 'http_gone' | 'archive' }
  | { kind: 'active' }
  | { kind: 'unknown'; reason: string };

/**
 * Re-checks an existing listing's original detail URL to decide whether it is really
 * gone. Only explicit archive notices or HTTP 404/410 count as inactive; network
 * failures and 5xx responses stay "unknown" so we never deactivate on transient errors.
 */
async function probeSsComListing(
  url: string,
  allowedHosts: string[]
): Promise<ListingProbeResult> {
  const safeUrl = normalizeSafeHttpUrl(url);
  if (!safeUrl || !isHostAllowed(safeUrl, allowedHosts)) {
    return { kind: 'unknown', reason: 'blocked_url' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const res = await fetch(safeUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: buildFetchHeaders(),
    });

    if (res.status === 404 || res.status === 410) {
      return { kind: 'inactive', reason: 'http_gone' };
    }
    if (!res.ok) {
      return { kind: 'unknown', reason: `HTTP ${res.status}` };
    }
    if (res.url && !isHostAllowed(res.url, allowedHosts)) {
      return { kind: 'unknown', reason: 'redirect_left_allowlist' };
    }

    const contentLength = Number(res.headers.get('content-length') || '0');
    if (contentLength > MAX_RESPONSE_BYTES) {
      return { kind: 'unknown', reason: 'response_too_large' };
    }

    const buffer = await res.arrayBuffer();
    if (buffer.byteLength > MAX_RESPONSE_BYTES) {
      return { kind: 'unknown', reason: 'response_too_large' };
    }

    const html = new TextDecoder('utf-8').decode(buffer);
    if (isSsComListingInactive(html)) {
      return { kind: 'inactive', reason: 'archive' };
    }
    return { kind: 'active' };
  } catch (err) {
    return {
      kind: 'unknown',
      reason: err instanceof Error ? err.message : 'network_error',
    };
  } finally {
    clearTimeout(timeout);
  }
}

async function collectSsComFullSweep(
  source: CollectorSourceDefinition,
  scanStartedAt: Date,
  options: CollectSourceOptions
): Promise<SourceCollectionResult> {
  const entries =
    source.fullScanUrls && source.fullScanUrls.length > 0
      ? source.fullScanUrls
      : [source.baseUrl];

  const fetched: ParsedMarketListing[] = [];
  const seenExternalIds = new Set<string>();
  const ingestedExternalIds = new Set<string>();
  const batch: ParsedMarketListing[] = [];

  const progress: CollectorProgressStats = {
    currentEntry: '',
    entriesDone: 0,
    entriesTotal: entries.length,
    indexPages: 0,
    indexed: 0,
    unique: 0,
    ingested: 0,
    duplicateSkipped: 0,
    perkuSkipped: 0,
    inactiveSkipped: 0,
    invalidSkipped: 0,
    fetchErrors: 0,
    indexErrors: 0,
  };

  let firstError: string | undefined;
  let completeScan = false;

  const flushBatch = async () => {
    if (batch.length === 0) return;
    if (options.onBatch) {
      const items = batch.splice(0, batch.length);
      await options.onBatch(items);
    } else {
      fetched.push(...batch.splice(0, batch.length));
    }
  };

  const progressTimer = options.onProgress
    ? setInterval(
        () => options.onProgress?.({ ...progress }),
        options.progressIntervalMs ?? PROGRESS_LOG_INTERVAL_MS
      )
    : null;

  try {
    const visitedIndexPages = new Set<string>();

    for (const entryUrl of entries) {
      progress.entryComplete = false;
      try {
        const path = new URL(entryUrl).pathname.split('/').filter(Boolean);
        const carsIndex = path.indexOf('cars');
        progress.currentEntry = carsIndex >= 0 ? path[carsIndex + 1] || 'cars' : 'cars';
      } catch {
        progress.currentEntry = 'cars';
      }
      options.onProgress?.({ ...progress });
      let pageUrl: string | null = normalizeSafeHttpUrl(entryUrl) || entryUrl;

      while (pageUrl && !visitedIndexPages.has(pageUrl)) {
        visitedIndexPages.add(pageUrl);

        let html: string;
        try {
          html = await politeFetchHtml(pageUrl, source.allowedHosts);
        } catch (err) {
          progress.indexErrors += 1;
          firstError ??=
            err instanceof Error ? err.message : `SS.COM index error on ${pageUrl}`;
          break;
        }

        progress.indexPages += 1;
        const parseStats: SsComIndexParseStats = {};
        const rows = parseSsComIndexHtml(html, pageUrl, parseStats);
        progress.perkuSkipped += parseStats.perkuSkipped || 0;
        progress.duplicateSkipped += parseStats.duplicatesSkipped || 0;

        for (const row of rows) {
          progress.indexed += 1;
          if (seenExternalIds.has(row.externalId)) {
            progress.duplicateSkipped += 1;
            continue;
          }
          seenExternalIds.add(row.externalId);
          progress.unique += 1;

          try {
            const detailHtml = await politeFetchHtml(row.url, source.allowedHosts);
            if (isSsComListingInactive(detailHtml)) {
              progress.inactiveSkipped += 1;
            } else {
              const parsed = parseSsComDetailHtml(detailHtml, row.url, row);
              if (!parsed) {
                progress.invalidSkipped += 1;
              } else if (ingestedExternalIds.has(parsed.externalId)) {
                progress.duplicateSkipped += 1;
              } else {
                ingestedExternalIds.add(parsed.externalId);
                progress.ingested += 1;
                batch.push(parsed);
                if (batch.length >= BATCH_PERSIST_SIZE) {
                  await flushBatch();
                }
              }
            }
          } catch (err) {
            if (isHttpGoneError(err)) {
              progress.inactiveSkipped += 1;
            } else {
              progress.fetchErrors += 1;
              firstError ??=
                err instanceof Error ? err.message : `SS.COM detail error on ${row.url}`;
            }
          }

          await sleep(POLITE_DELAY_MS);
        }

        await sleep(POLITE_DELAY_MS);
        pageUrl = extractSsComNextPageUrl(html, pageUrl);
      }

      progress.entriesDone += 1;
      progress.entryComplete = true;
      if (options.onProgress) {
        options.onProgress({ ...progress });
      }
    }

    await flushBatch();
    completeScan =
      progress.indexErrors === 0 &&
      progress.fetchErrors === 0 &&
      progress.unique > 0;
  } catch (err) {
    firstError ??=
      err instanceof Error ? err.message : 'Unknown SS.COM collection error';
    try {
      await flushBatch();
    } catch {
      // Ignore secondary flush errors; the original error is reported below.
    }
  } finally {
    if (progressTimer) clearInterval(progressTimer);
  }

  const error = firstError
    ? `${firstError} (indexErrors=${progress.indexErrors}, fetchErrors=${progress.fetchErrors})`.slice(
        0,
        500
      )
    : undefined;

  return {
    sourceSlug: source.slug,
    fetched,
    fetchedCount: progress.ingested,
    completeScan,
    ...(error ? { error } : {}),
    scanStartedAt,
    progress,
  };
}

async function collectFromSource(
  source: CollectorSourceDefinition,
  options: CollectSourceOptions = {}
): Promise<SourceCollectionResult> {
  const scanStartedAt = new Date();

  if (source.slug === 'ss.com') {
    return collectSsComFullSweep(source, scanStartedAt, options);
  }

  const fetched: ParsedMarketListing[] = [];
  const seenExternalIds = new Set<string>();
  let completeScan = false;
  let error: string | undefined;

  try {
    const detailLinks = new Set<string>();

    for (const seedUrl of source.seedUrls.slice(0, source.maxPages)) {
      const html = await politeFetchHtml(seedUrl, source.allowedHosts);
      const directItems = parseStructuredListingsFromHtml(html, seedUrl, source);
      for (const item of directItems) {
        if (!seenExternalIds.has(item.externalId)) {
          seenExternalIds.add(item.externalId);
          fetched.push(item);
        }
      }

      const links = extractDetailLinksFromCatalogHtml(html, seedUrl, source);
      for (const link of links) detailLinks.add(link);
      await sleep(POLITE_DELAY_MS);
    }

    const linksToVisit = Array.from(detailLinks).slice(0, source.maxDetailsPerRun);
    let detailErrors = 0;
    for (const link of linksToVisit) {
      if (fetched.length >= source.maxDetailsPerRun) break;
      try {
        const detailHtml = await politeFetchHtml(link, source.allowedHosts);
        const parsedItems = parseStructuredListingsFromHtml(detailHtml, link, source);
        for (const item of parsedItems) {
          if (!seenExternalIds.has(item.externalId)) {
            seenExternalIds.add(item.externalId);
            fetched.push(item);
          }
        }
      } catch {
        detailErrors += 1;
      }
      await sleep(POLITE_DELAY_MS);
    }

    completeScan = fetched.length > 0 && detailErrors === 0;
  } catch (err) {
    error = err instanceof Error ? err.message : 'Unknown collection error';
  }

  return {
    sourceSlug: source.slug,
    fetched,
    fetchedCount: fetched.length,
    completeScan,
    ...(error ? { error } : {}),
    scanStartedAt,
  };
}

async function persistListingsBatch(
  items: ParsedMarketListing[],
  now: Date
): Promise<{ insertedCount: number; updatedCount: number }> {
  if (items.length === 0) return { insertedCount: 0, updatedCount: 0 };

  const db = getDb();
  let insertedCount = 0;
  let updatedCount = 0;

  const ids = items.map((item) => buildMarketListingId(item.sourceSlug, item.externalId));
  const existingRows = await db
    .select({
      id: schema.marketListings.id,
      isActive: schema.marketListings.isActive,
      priceEur: schema.marketListings.priceEur,
      previousPriceEur: schema.marketListings.previousPriceEur,
    })
    .from(schema.marketListings)
    .where(inArray(schema.marketListings.id, ids));

  const existingMap = new Map(existingRows.map((row) => [row.id, row]));
  const reactivatedIds: string[] = [];

  for (const item of items) {
    const id = buildMarketListingId(item.sourceSlug, item.externalId);
    const existing = existingMap.get(id);

    if (!existing) {
      await db
        .insert(schema.marketListings)
        .values({
          id,
          sourceSlug: item.sourceSlug,
          externalId: item.externalId,
          canonicalUrlHash: item.canonicalUrlHash,
          vin: item.vin,
          title: item.title,
          make: item.make,
          model: item.model,
          year: item.year,
          priceEur: item.priceEur,
          previousPriceEur: null,
          engineType: item.engineType,
          engineDisplacementL: item.engineDisplacementL,
          powerKw: item.powerKw,
          transmission: item.transmission,
          drivetrain: item.drivetrain,
          bodyStyle: item.bodyStyle,
          mileageKm: item.mileageKm,
          color: item.color,
          city: item.city,
          sellerType: item.sellerType,
          taValidUntil: item.taValidUntil,
          fuelConsumption: item.fuelConsumption,
          images: item.images,
          categorizedFeatures: item.categorizedFeatures,
          description: item.description,
          sourceUrl: item.sourceUrl,
          isActive: true,
          firstSeenAt: now,
          lastSeenAt: now,
          removedAt: null,
          updatedAt: now,
          ssComCreatedAt: item.ssComCreatedAt ? new Date(item.ssComCreatedAt) : null,
        })
        .onConflictDoNothing();
      insertedCount += 1;

      // Seed initial price history point at first sighting.
      if (item.priceEur > 0) {
        await db.insert(schema.listingPriceHistory).values({
          id: crypto.randomUUID(),
          marketListingId: id,
          priceEur: item.priceEur,
          recordedAt: now,
        });
      }
    } else {
      const priceChanged = item.priceEur > 0 && existing.priceEur !== item.priceEur;
      const previousPriceEur = priceChanged ? existing.priceEur : existing.previousPriceEur;
      if (!existing.isActive) reactivatedIds.push(id);

      await db
        .update(schema.marketListings)
        .set({
          title: item.title,
          make: item.make,
          model: item.model,
          year: item.year || undefined,
          priceEur: item.priceEur || existing.priceEur,
          previousPriceEur,
          engineType: item.engineType,
          engineDisplacementL: item.engineDisplacementL,
          powerKw: item.powerKw,
          transmission: item.transmission,
          drivetrain: item.drivetrain,
          bodyStyle: item.bodyStyle,
          mileageKm: item.mileageKm,
          color: item.color,
          city: item.city,
          sellerType: item.sellerType,
          taValidUntil: item.taValidUntil,
          images: item.images.length > 0 ? item.images : undefined,
          categorizedFeatures:
            item.categorizedFeatures.length > 0 ? item.categorizedFeatures : undefined,
          description: item.description,
          sourceUrl: item.sourceUrl,
          isActive: true,
          lastSeenAt: now,
          removedAt: null,
          updatedAt: now,
        })
        .where(eq(schema.marketListings.id, id));
      updatedCount += 1;

      // Record the new price as a history point whenever the price changes.
      if (priceChanged && item.priceEur > 0) {
        await db.insert(schema.listingPriceHistory).values({
          id: crypto.randomUUID(),
          marketListingId: id,
          priceEur: item.priceEur,
          recordedAt: now,
        });
      }
    }
  }

  if (reactivatedIds.length > 0) {
    await syncLinkedGroupListings(reactivatedIds, true, now);
  }

  return { insertedCount, updatedCount };
}

async function syncLinkedGroupListings(
  marketListingIds: string[],
  active: boolean,
  now: Date
): Promise<number> {
  if (marketListingIds.length === 0) return 0;
  const db = getDb();

  const affected = await db
    .update(schema.listings)
    .set({
      isActive: active,
      removedAt: active ? null : now,
      updatedAt: now,
    })
    .where(
      and(
        inArray(schema.listings.sourceMarketListingId, marketListingIds),
        eq(schema.listings.isActive, !active)
      )
    )
    .returning({ id: schema.listings.id, groupId: schema.listings.groupId });

  if (affected.length > 0) {
    const groupIds = new Set(affected.map((row) => row.groupId));
    for (const groupId of groupIds) {
      await emitGroupEvent({
        groupId,
        type: 'listing:updated',
      });
    }
  }

  return affected.length;
}

async function verifyAndDeactivateSsComListings(
  source: CollectorSourceDefinition,
  scanStartedAt: Date,
  now: Date
): Promise<number> {
  const db = getDb();
  const unseen = await db
    .select({
      id: schema.marketListings.id,
      sourceUrl: schema.marketListings.sourceUrl,
    })
    .from(schema.marketListings)
    .where(
      and(
        eq(schema.marketListings.sourceSlug, source.slug),
        eq(schema.marketListings.isActive, true),
        lt(schema.marketListings.lastSeenAt, scanStartedAt)
      )
    );

  if (unseen.length === 0) return 0;

  const inactiveIds: string[] = [];
  let unknownCount = 0;

  for (const row of unseen) {
    const probe = await probeSsComListing(row.sourceUrl, source.allowedHosts);
    if (probe.kind === 'inactive') {
      inactiveIds.push(row.id);
    } else if (probe.kind === 'unknown') {
      unknownCount += 1;
    }
    await sleep(POLITE_DELAY_MS);
  }

  console.log(
    `[collector] ss.com verification: checked=${unseen.length} inactive=${inactiveIds.length} unknown=${unknownCount}`
  );

  if (inactiveIds.length === 0) return 0;

  const deactivated = await db
    .update(schema.marketListings)
    .set({ isActive: false, removedAt: now, updatedAt: now })
    .where(
      and(
        eq(schema.marketListings.sourceSlug, source.slug),
        eq(schema.marketListings.isActive, true),
        inArray(schema.marketListings.id, inactiveIds)
      )
    )
    .returning({ id: schema.marketListings.id });

  if (deactivated.length === 0) return 0;

  await syncLinkedGroupListings(
    deactivated.map((row) => row.id),
    false,
    now
  );

  return deactivated.length;
}

async function deactivateUnseenForSource(
  sourceSlug: string,
  scanStartedAt: Date,
  now: Date
): Promise<number> {
  const db = getDb();
  const deactivated = await db
    .update(schema.marketListings)
    .set({ isActive: false, removedAt: now, updatedAt: now })
    .where(
      and(
        eq(schema.marketListings.sourceSlug, sourceSlug),
        eq(schema.marketListings.isActive, true),
        lt(schema.marketListings.lastSeenAt, scanStartedAt)
      )
    )
    .returning({ id: schema.marketListings.id });

  if (deactivated.length === 0) return 0;

  await syncLinkedGroupListings(
    deactivated.map((row) => row.id),
    false,
    now
  );

  return deactivated.length;
}

async function updateSourceHealth(
  sourceSlug: string,
  error: string | undefined,
  now: Date
): Promise<void> {
  const db = getDb();
  const [countRow] = await db
    .select({ total: count() })
    .from(schema.marketListings)
    .where(
      and(
        eq(schema.marketListings.sourceSlug, sourceSlug),
        eq(schema.marketListings.isActive, true)
      )
    );

  await db
    .update(schema.scraperSources)
    .set({
      status: error ? 'degraded' : 'nominal',
      activeCount: Number(countRow?.total ?? 0),
      lastRunAt: now,
      ...(error ? {} : { lastSuccessAt: now }),
      lastError: error ? error.slice(0, 500) : null,
      workerHeartbeatAt: now,
      updatedAt: now,
    })
    .where(eq(schema.scraperSources.slug, sourceSlug));
}

let lastProgressLineCount = 0;

function progressStatsLines(p: CollectorProgressStats): [string, string] {
  return [
    `entries=${p.currentEntry || `${p.entriesDone}/${p.entriesTotal}`} pages=${p.indexPages} indexed=${p.indexed} unique=${p.unique} ingested=${p.ingested}`,
    `skipped(duplicate=${p.duplicateSkipped} perku=${p.perkuSkipped} inactive=${p.inactiveSkipped} invalid=${p.invalidSkipped}) errors(fetch=${p.fetchErrors} index=${p.indexErrors})`,
  ];
}

function logProgress(sourceSlug: string, p: CollectorProgressStats): void {
  const width = 24;
  const ratio = p.entriesTotal > 0 ? Math.min(1, p.entriesDone / p.entriesTotal) : 0;
  const filled = Math.round(ratio * width);
  const bar = `${'█'.repeat(filled)}${'░'.repeat(width - filled)}`;
  const [stats, skipped] = progressStatsLines(p);
  const status = p.entryComplete ? 'ingest complete' : 'ingesting';
  const frame = `[collector] ${sourceSlug} ${status}: [${bar}] ${Math.floor(ratio * 100)}%\n${stats}\n${skipped}`;
  process.stdout.write(`${lastProgressLineCount ? `\x1b[${lastProgressLineCount}A\x1b[J` : ''}${frame}\n`);
  lastProgressLineCount = 3;
}

export async function executeCollectorRun(params: {
  runId: string;
  sourceSlug: string;
}): Promise<void> {
  const db = getDb();
  const lockClient = await getPool().connect();

  try {
    const lockRes = await lockClient.query<{ locked: boolean }>(
      'SELECT pg_try_advisory_lock($1) AS locked',
      [COLLECTOR_LOCK_KEY]
    );
    if (!lockRes.rows[0]?.locked) {
      console.log('[collector] Another run already holds the lock; skipping run', params.runId);
      return;
    }

    const startedAt = new Date();
    await db
      .update(schema.scraperRuns)
      .set({ status: 'running', startedAt })
      .where(eq(schema.scraperRuns.id, params.runId));

    const sourceRows = await db.select().from(schema.scraperSources);
    const enabledMap = new Map(sourceRows.map((row) => [row.slug, row.enabled]));

    const targets: CollectorSourceDefinition[] =
      params.sourceSlug === 'all'
        ? LATVIA_COLLECTOR_SOURCES.filter((src) => enabledMap.get(src.slug) !== false)
        : (() => {
            const single = getCollectorSource(params.sourceSlug);
            return single ? [single] : [];
          })();

    let totalFetched = 0;
    let totalInserted = 0;
    let totalUpdated = 0;
    let totalDeactivated = 0;
    const errors: string[] = [];

    interface SourceResult {
      slug: string;
      fetchedCount: number;
      insertedCount: number;
      updatedCount: number;
      deactivatedCount: number;
      error: string | null;
    }

    async function processSource(source: CollectorSourceDefinition): Promise<SourceResult> {
      await db
        .update(schema.scraperSources)
        .set({ status: 'running', workerHeartbeatAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.scraperSources.slug, source.slug));

      const isFullCatalogSweep = source.slug === 'ss.com';
      let fetchedCount = 0;
      let insertedCount = 0;
      let updatedCount = 0;

      const handleBatch = async (batch: ParsedMarketListing[]) => {
        const persisted = await persistListingsBatch(batch, new Date());
        fetchedCount += batch.length;
        insertedCount += persisted.insertedCount;
        updatedCount += persisted.updatedCount;
      };

      console.log(
        `[collector] Syncing ${source.slug} (${source.extractionMode})${isFullCatalogSweep ? ' [full catalog]' : ''}...`
      );

      const res = await collectFromSource(source, {
        fullScan: isFullCatalogSweep,
        onBatch: handleBatch,
        onProgress: (p) => logProgress(source.slug, p),
      });

      if (res.fetched.length > 0) {
        const persisted = await persistListingsBatch(res.fetched, new Date());
        fetchedCount += res.fetched.length;
        insertedCount += persisted.insertedCount;
        updatedCount += persisted.updatedCount;
      }

      const finishedAt = new Date();
      let deactivatedCount = 0;
      if (res.completeScan) {
        if (isFullCatalogSweep) {
          deactivatedCount = await verifyAndDeactivateSsComListings(
            source,
            res.scanStartedAt ?? startedAt,
            finishedAt
          );
        } else {
          deactivatedCount = await deactivateUnseenForSource(
            source.slug,
            res.scanStartedAt ?? startedAt,
            finishedAt
          );
        }
      }

      await updateSourceHealth(source.slug, res.error, finishedAt);

      if (res.error) {
        errors.push(`${source.slug}: ${res.error}`);
      }
      console.log(
        `[collector] ${source.slug} done: fetched=${fetchedCount} new=${insertedCount} upd=${updatedCount} off=${deactivatedCount}${res.error ? ` err=${res.error}` : ''}`
      );

      return {
        slug: source.slug,
        fetchedCount,
        insertedCount,
        updatedCount,
        deactivatedCount,
        error: res.error ?? null,
      };
    }

    // Run one "thread" per website, all in parallel within this run.
    const results = await Promise.all(targets.map((source) => processSource(source)));

    for (const r of results) {
      totalFetched += r.fetchedCount;
      totalInserted += r.insertedCount;
      totalUpdated += r.updatedCount;
      totalDeactivated += r.deactivatedCount;
      if (r.error) errors.push(`${r.slug}: ${r.error}`);
    }

    const finishedAt = new Date();
    const failedAll = targets.length > 0 && errors.length === targets.length && totalFetched === 0;

    await db
      .update(schema.scraperRuns)
      .set({
        status: failedAll ? 'failed' : 'completed',
        finishedAt,
        fetchedCount: totalFetched,
        insertedCount: totalInserted,
        updatedCount: totalUpdated,
        deactivatedCount: totalDeactivated,
        errorSummary: errors.length > 0 ? errors.join(' | ').slice(0, 1000) : null,
      })
      .where(eq(schema.scraperRuns.id, params.runId));
  } finally {
    await lockClient
      .query('SELECT pg_advisory_unlock($1)', [COLLECTOR_LOCK_KEY])
      .catch(() => {});
    lockClient.release();
  }
}

export async function createScheduledRun(): Promise<string> {
  const id = `run_${crypto.randomBytes(8).toString('hex')}`;
  await getDb().insert(schema.scraperRuns).values({
    id,
    sourceSlug: 'all',
    triggerType: 'scheduled',
    status: 'queued',
    createdAt: new Date(),
  });
  return id;
}

export async function touchWorkerHeartbeat(): Promise<void> {
  const now = new Date();
  await getDb()
    .update(schema.scraperSources)
    .set({ workerHeartbeatAt: now });
}
