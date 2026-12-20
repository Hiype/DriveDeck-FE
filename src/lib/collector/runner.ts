import crypto from 'node:crypto';
import { and, count, eq, inArray, notInArray } from 'drizzle-orm';
import { getDb, getPool, schema } from '@/src/db';
import { LATVIA_COLLECTOR_SOURCES, getCollectorSource } from './sources';
import {
  buildMarketListingId,
  isHostAllowed,
  normalizeSafeHttpUrl,
  type CollectorSourceDefinition,
  type ParsedMarketListing,
  type SourceCollectionResult,
} from './types';
import { parseSsComDetailHtml, parseSsComIndexHtml } from './parsers/ssCom';
import {
  extractDetailLinksFromCatalogHtml,
  parseStructuredListingsFromHtml,
} from './parsers/genericStructured';

const COLLECTOR_LOCK_KEY = 74829103;
const MAX_RESPONSE_BYTES = 2_500_000;
const REQUEST_TIMEOUT_MS = 12_000;
const POLITE_DELAY_MS = 1_100;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getUserAgent(): string {
  return (
    process.env.COLLECTOR_USER_AGENT?.trim() ||
    'DriveDeckCatalogBot/1.0 (+https://drivedeck.local)'
  );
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
      headers: {
        'User-Agent': getUserAgent(),
        Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
        'Accept-Language': 'lv,en;q=0.8',
      },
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

async function collectFromSource(
  source: CollectorSourceDefinition
): Promise<SourceCollectionResult> {
  const fetched: ParsedMarketListing[] = [];
  const seenExternalIds = new Set<string>();
  let completeScan = false;

  try {
    if (source.slug === 'ss.com') {
      const indexRows = [];
      for (const seedUrl of source.seedUrls.slice(0, source.maxPages)) {
        const html = await politeFetchHtml(seedUrl, source.allowedHosts);
        const rows = parseSsComIndexHtml(html, seedUrl);
        indexRows.push(...rows);
        await sleep(POLITE_DELAY_MS);
      }

      const uniqueRows = [];
      const rowSeen = new Set<string>();
      for (const row of indexRows) {
        if (rowSeen.has(row.externalId)) continue;
        rowSeen.add(row.externalId);
        uniqueRows.push(row);
      }

      const toFetch = uniqueRows.slice(0, source.maxDetailsPerRun);
      let detailErrors = 0;

      for (const row of toFetch) {
        try {
          const detailHtml = await politeFetchHtml(row.url, source.allowedHosts);
          const parsed = parseSsComDetailHtml(detailHtml, row.url, row);
          if (parsed && !seenExternalIds.has(parsed.externalId)) {
            seenExternalIds.add(parsed.externalId);
            fetched.push(parsed);
          }
        } catch {
          detailErrors += 1;
        }
        await sleep(POLITE_DELAY_MS);
      }

      completeScan =
        uniqueRows.length > 0 &&
        uniqueRows.length <= source.maxDetailsPerRun &&
        detailErrors === 0;
    } else {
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
    }

    return {
      sourceSlug: source.slug,
      fetched,
      completeScan,
    };
  } catch (err) {
    return {
      sourceSlug: source.slug,
      fetched,
      completeScan: false,
      error: err instanceof Error ? err.message : 'Unknown collection error',
    };
  }
}

async function persistSourceCollectionResult(result: SourceCollectionResult): Promise<{
  fetchedCount: number;
  insertedCount: number;
  updatedCount: number;
  deactivatedCount: number;
}> {
  const db = getDb();
  const now = new Date();
  let insertedCount = 0;
  let updatedCount = 0;
  let deactivatedCount = 0;

  if (result.fetched.length > 0) {
    const ids = result.fetched.map((item) => buildMarketListingId(item.sourceSlug, item.externalId));
    const existingRows = await db
      .select({
        id: schema.marketListings.id,
        priceEur: schema.marketListings.priceEur,
        previousPriceEur: schema.marketListings.previousPriceEur,
      })
      .from(schema.marketListings)
      .where(inArray(schema.marketListings.id, ids));

    const existingMap = new Map(existingRows.map((row) => [row.id, row]));

    for (const item of result.fetched) {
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
          })
          .onConflictDoNothing();
        insertedCount += 1;
      } else {
        const priceChanged = item.priceEur > 0 && existing.priceEur !== item.priceEur;
        const previousPriceEur = priceChanged ? existing.priceEur : existing.previousPriceEur;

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
      }
    }

    // Only deactivate unseen listings after a complete, error-free run
    if (result.completeScan && ids.length > 0) {
      const deactivated = await db
        .update(schema.marketListings)
        .set({ isActive: false, removedAt: now, updatedAt: now })
        .where(
          and(
            eq(schema.marketListings.sourceSlug, result.sourceSlug),
            eq(schema.marketListings.isActive, true),
            notInArray(schema.marketListings.id, ids)
          )
        )
        .returning({ id: schema.marketListings.id });
      deactivatedCount = deactivated.length;
    }
  }

  const [countRow] = await db
    .select({ total: count() })
    .from(schema.marketListings)
    .where(
      and(
        eq(schema.marketListings.sourceSlug, result.sourceSlug),
        eq(schema.marketListings.isActive, true)
      )
    );

  await db
    .update(schema.scraperSources)
    .set({
      status: result.error ? 'degraded' : 'nominal',
      activeCount: Number(countRow?.total ?? 0),
      lastRunAt: now,
      ...(result.error ? {} : { lastSuccessAt: now }),
      lastError: result.error ? result.error.slice(0, 500) : null,
      workerHeartbeatAt: now,
      updatedAt: now,
    })
    .where(eq(schema.scraperSources.slug, result.sourceSlug));

  return {
    fetchedCount: result.fetched.length,
    insertedCount,
    updatedCount,
    deactivatedCount,
  };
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

    for (const source of targets) {
      await db
        .update(schema.scraperSources)
        .set({ status: 'running', workerHeartbeatAt: new Date(), updatedAt: new Date() })
        .where(eq(schema.scraperSources.slug, source.slug));

      console.log(`[collector] Syncing ${source.slug} (${source.extractionMode})...`);
      const res = await collectFromSource(source);
      const stats = await persistSourceCollectionResult(res);

      totalFetched += stats.fetchedCount;
      totalInserted += stats.insertedCount;
      totalUpdated += stats.updatedCount;
      totalDeactivated += stats.deactivatedCount;

      if (res.error) {
        errors.push(`${source.slug}: ${res.error}`);
      }
      console.log(
        `[collector] ${source.slug} done: fetched=${stats.fetchedCount} new=${stats.insertedCount} upd=${stats.updatedCount} off=${stats.deactivatedCount}${res.error ? ` err=${res.error}` : ''}`
      );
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
