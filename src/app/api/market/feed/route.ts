import { NextResponse } from 'next/server';
import {
  asc,
  and,
  count,
  desc,
  eq,
  gt,
  gte,
  isNull,
  lt,
  lte,
  sql,
} from 'drizzle-orm';
import { ensureDatabaseReady, getDb, schema } from '@/src/db';
import { hasUltimateAccess, requirePlusPlan } from '@/src/lib/server/entitlements';
import { chunkMarketFeedSessionItems } from '@/src/lib/server/marketFeedSessionBatching';
import {
  decaySharedMarketSignals,
  MARKET_FEED_CANDIDATE_POOL_SIZE,
  MARKET_FEED_CANDIDATE_SCAN_SIZE,
  nextMarketFeedRankPosition,
  selectDiversifiedMarketCandidatePool,
  shouldRefillMarketFeedSession,
} from '@/src/lib/server/marketFeedShortlist';
import {
  buildMarketFilterConditions,
  hasActiveMetricFilters,
  mapMarketListingRow,
  parseMarketFiltersFromSearchParams,
} from '@/src/lib/server/marketQueries';
import {
  buildMarketRecommendationProfile,
  decodeMarketCursor,
  encodeMarketCursor,
  MARKET_RECOMMENDATION_VERSION,
  MARKET_SIGNAL_LOOKBACK_DAYS,
  rankMarketCandidatesForFeed,
} from '@/src/lib/server/marketRecommendations';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SESSION_TTL_MS = 3 * 60 * 60 * 1000;
type FeedDatabase = ReturnType<typeof getDb>;
type FeedTransaction = Parameters<Parameters<FeedDatabase['transaction']>[0]>[0];
type AsyncMeasurer = <T>(phase: string, operation: () => Promise<T>) => Promise<T>;
type SyncMeasurer = <T>(phase: string, operation: () => T) => T;

async function appendRankedCandidateBatch(
  tx: FeedTransaction,
  session: typeof schema.marketFeedSessions.$inferSelect,
  startRankPosition: number,
  measureAsync: AsyncMeasurer,
  measureSync: SyncMeasurer,
) {
  const userVotes = tx
    .select({ marketListingId: schema.marketVotes.marketListingId })
    .from(schema.marketVotes)
    .where(eq(schema.marketVotes.userId, session.userId))
    .as('user_market_votes');
  const existingSessionItems = tx
    .select({ marketListingId: schema.marketFeedSessionItems.marketListingId })
    .from(schema.marketFeedSessionItems)
    .where(eq(schema.marketFeedSessionItems.sessionId, session.id))
    .as('existing_market_feed_items');
  const signalSnapshotAt = session.sharedSignalSnapshotAt ?? new Date(0);
  const sharedSignals = tx
    .select({
      marketListingId: schema.marketRecommendationSignalSnapshots.marketListingId,
      likes: schema.marketRecommendationSignalSnapshots.likes,
      wants: schema.marketRecommendationSignalSnapshots.wants,
      impressions: schema.marketRecommendationSignalSnapshots.impressions,
    })
    .from(schema.marketRecommendationSignalSnapshots)
    .where(eq(schema.marketRecommendationSignalSnapshots.snapshotAt, signalSnapshotAt))
    .as('shared_market_signals');

  const candidateRows = await measureAsync('candidateQueryAndSharedSignals', () => tx
    .select({
      id: schema.marketListings.id,
      sourceSlug: schema.marketListings.sourceSlug,
      make: schema.marketListings.make,
      model: schema.marketListings.model,
      year: schema.marketListings.year,
      priceEur: schema.marketListings.priceEur,
      previousPriceEur: schema.marketListings.previousPriceEur,
      engineType: schema.marketListings.engineType,
      transmission: schema.marketListings.transmission,
      drivetrain: schema.marketListings.drivetrain,
      bodyStyle: schema.marketListings.bodyStyle,
      mileageKm: schema.marketListings.mileageKm,
      powerKw: schema.marketListings.powerKw,
      city: schema.marketListings.city,
      sellerType: schema.marketListings.sellerType,
      firstSeenAt: schema.marketListings.firstSeenAt,
      ssComCreatedAt: schema.marketListings.ssComCreatedAt,
      imageCount: sql<number>`coalesce(jsonb_array_length(${schema.marketListings.images}), 0)`,
      likes: sql<number>`coalesce(${sharedSignals.likes}, 0)`,
      wants: sql<number>`coalesce(${sharedSignals.wants}, 0)`,
      impressions: sql<number>`coalesce(${sharedSignals.impressions}, 0)`,
    })
    .from(schema.marketListings)
    .leftJoin(sharedSignals, eq(sharedSignals.marketListingId, schema.marketListings.id))
    .leftJoin(userVotes, eq(userVotes.marketListingId, schema.marketListings.id))
    .leftJoin(existingSessionItems, eq(existingSessionItems.marketListingId, schema.marketListings.id))
    .where(and(
      ...buildMarketFilterConditions(session.filters),
      lte(schema.marketListings.firstSeenAt, session.createdAt),
      isNull(userVotes.marketListingId),
      isNull(existingSessionItems.marketListingId),
    ))
    .orderBy(
      desc(schema.marketListings.firstSeenAt),
      asc(schema.marketListings.sourceSlug),
      asc(schema.marketListings.id),
    )
    .limit(MARKET_FEED_CANDIDATE_SCAN_SIZE));

  const candidates = measureSync('candidateMappingAndShortlist', () => {
    const mapped = candidateRows.map((row) => ({
      ...row,
      likes: Number(row.likes),
      wants: Number(row.wants),
      impressions: Number(row.impressions),
      imageCount: Number(row.imageCount),
    }));
    const sessionSignals = decaySharedMarketSignals(
      mapped,
      session.sharedSignalSnapshotAt,
      session.createdAt,
    );
    return selectDiversifiedMarketCandidatePool(
      sessionSignals,
      MARKET_FEED_CANDIDATE_POOL_SIZE,
      Math.floor(startRankPosition / MARKET_FEED_CANDIDATE_POOL_SIZE),
    );
  });
  const ranked = measureSync('ranking', () => rankMarketCandidatesForFeed(
    candidates,
    session.profileSnapshot,
    `${session.id}:${startRankPosition}`,
    session.createdAt,
    !hasActiveMetricFilters(session.filters),
  ));
  const sessionItems = ranked.map((item, index) => ({
    sessionId: session.id,
    marketListingId: item.candidate.id,
    rankPosition: startRankPosition + index,
    score: item.score,
    recommendationReasons: item.reasons,
  }));
  const batches = chunkMarketFeedSessionItems(sessionItems);
  await measureAsync('feedSessionItemInserts', async () => {
    for (const batch of batches) {
      await tx.insert(schema.marketFeedSessionItems).values(batch);
    }
  });

  return {
    candidateScanCount: candidateRows.length,
    candidatePoolCount: candidates.length,
    rankedCount: ranked.length,
    insertBatchCount: batches.length,
  };
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableJson(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export async function GET(req: Request) {
  const requestStartedAt = performance.now();
  const requestTimestamp = new Date().toISOString();
  const requestId = crypto.randomUUID();
  const phaseDurationsMs: Record<string, number> = {};
  let requestType: 'initial' | 'cursor' | 'unparsed' = 'unparsed';
  let requestLimit: number | undefined;
  let candidateCount: number | undefined;
  let candidateScanCount: number | undefined;
  let rankedCount: number | undefined;
  let returnedCount: number | undefined;
  let sessionItemInsertBatchCount: number | undefined;
  const elapsedMs = (startedAt: number) => Number((performance.now() - startedAt).toFixed(2));
  const measureAsync = async <T>(phase: string, operation: () => Promise<T>): Promise<T> => {
    const startedAt = performance.now();
    try {
      return await operation();
    } finally {
      phaseDurationsMs[phase] = elapsedMs(startedAt);
    }
  };
  const measureSync = <T>(phase: string, operation: () => T): T => {
    const startedAt = performance.now();
    try {
      return operation();
    } finally {
      phaseDurationsMs[phase] = elapsedMs(startedAt);
    }
  };
  const logTiming = (status: number) => {
    console.info('[market-feed-timing]', JSON.stringify({
      event: 'market_feed_timing',
      requestId,
      timestamp: requestTimestamp,
      timezone: 'UTC',
      status,
      requestType,
      limit: requestLimit,
      durationMs: elapsedMs(requestStartedAt),
      phasesMs: phaseDurationsMs,
      counts: {
        candidates: candidateCount,
        candidateRowsScanned: candidateScanCount,
        ranked: rankedCount,
        returned: returnedCount,
        sessionItemInsertBatches: sessionItemInsertBatchCount,
      },
    }));
  };

  const guard = await measureAsync('authorization', () => requirePlusPlan(req));
  if (!guard.ok || !guard.user || !guard.subscription) {
    logTiming(guard.response.status);
    return guard.response;
  }

  await measureAsync('databaseReady', ensureDatabaseReady);
  const db = getDb();
  const url = new URL(req.url);
  const requestedFilters = parseMarketFiltersFromSearchParams(url.searchParams);
  const usingMetricFilters = hasActiveMetricFilters(requestedFilters);
  if (usingMetricFilters && !hasUltimateAccess(guard.subscription.effectiveTier)) {
    const response = NextResponse.json(
      { error: 'An Ultimate subscription is required to filter All cars by every metric.' },
      { status: 403 },
    );
    logTiming(response.status);
    return response;
  }

  const rawLimit = Number(url.searchParams.get('limit') || '30');
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 30;
  requestLimit = limit;
  const rawCursor = url.searchParams.get('cursor');
  const decodedCursor = rawCursor ? decodeMarketCursor(rawCursor) : null;
  requestType = decodedCursor ? 'cursor' : 'initial';
  if (rawCursor && !decodedCursor) {
    const response = NextResponse.json(
      { error: 'Invalid feed cursor. Refresh the All cars feed.' },
      { status: 400 },
    );
    logTiming(response.status);
    return response;
  }

  const now = new Date();
  let feedSession: typeof schema.marketFeedSessions.$inferSelect | undefined;
  let sharedSignalSnapshotAt: Date | null = null;
  if (decodedCursor) {
    [feedSession] = await measureAsync('feedSessionLookup', () => db
      .select()
      .from(schema.marketFeedSessions)
      .where(and(
        eq(schema.marketFeedSessions.id, decodedCursor.sessionId),
        eq(schema.marketFeedSessions.userId, guard.user.id),
        gte(schema.marketFeedSessions.expiresAt, now),
      ))
      .limit(1));
    if (!feedSession) {
      const response = NextResponse.json(
        { error: 'Feed session expired. Refresh the All cars feed.' },
        { status: 409 },
      );
      logTiming(response.status);
      return response;
    }
    if (stableJson(requestedFilters) !== stableJson(feedSession.filters)) {
      const response = NextResponse.json(
        { error: 'Filters changed. Refresh the All cars feed.' },
        { status: 409 },
      );
      logTiming(response.status);
      return response;
    }
    sharedSignalSnapshotAt = feedSession.sharedSignalSnapshotAt;
    if (!sharedSignalSnapshotAt) {
      const [latestSnapshot] = await measureAsync('sharedSignalSnapshotLookup', () => db
        .select({ snapshotAt: schema.marketRecommendationSignalRefreshes.snapshotAt })
        .from(schema.marketRecommendationSignalRefreshes)
        .orderBy(desc(schema.marketRecommendationSignalRefreshes.snapshotAt))
        .limit(1));
      sharedSignalSnapshotAt = latestSnapshot?.snapshotAt ?? null;
      if (sharedSignalSnapshotAt) {
        await db.update(schema.marketFeedSessions)
          .set({ sharedSignalSnapshotAt })
          .where(eq(schema.marketFeedSessions.id, feedSession.id));
        feedSession = { ...feedSession, sharedSignalSnapshotAt };
      }
    }
  } else {
    await measureAsync('retentionCleanup', async () => {
      await db.delete(schema.marketFeedSessions)
        .where(lt(schema.marketFeedSessions.expiresAt, now));
      await db.delete(schema.marketImpressions)
        .where(lt(schema.marketImpressions.shownAt, new Date(now.getTime() - 180 * 86_400_000)));
      await db.delete(schema.marketFilterUsage)
        .where(lt(schema.marketFilterUsage.appliedAt, new Date(now.getTime() - 180 * 86_400_000)));
    });
    const signalCutoff = new Date(now.getTime() - MARKET_SIGNAL_LOOKBACK_DAYS * 86_400_000);
    const [voteRows, filterRows] = await measureAsync('userSignalQueries', () => Promise.all([
      db
        .select({
          decision: schema.marketVotes.decision,
          updatedAt: schema.marketVotes.updatedAt,
          make: schema.marketListings.make,
          model: schema.marketListings.model,
          engineType: schema.marketListings.engineType,
          transmission: schema.marketListings.transmission,
          bodyStyle: schema.marketListings.bodyStyle,
          drivetrain: schema.marketListings.drivetrain,
          sellerType: schema.marketListings.sellerType,
          city: schema.marketListings.city,
          sourceSlug: schema.marketListings.sourceSlug,
          priceEur: schema.marketListings.priceEur,
          year: schema.marketListings.year,
          mileageKm: schema.marketListings.mileageKm,
          powerKw: schema.marketListings.powerKw,
        })
        .from(schema.marketVotes)
        .innerJoin(
          schema.marketListings,
          eq(schema.marketListings.id, schema.marketVotes.marketListingId),
        )
        .where(and(
          eq(schema.marketVotes.userId, guard.user.id),
          gte(schema.marketVotes.updatedAt, signalCutoff),
          lte(schema.marketVotes.updatedAt, now),
        ))
        .orderBy(desc(schema.marketVotes.updatedAt))
        .limit(500),
      db
        .select({
          filters: schema.marketFilterUsage.filters,
          appliedAt: schema.marketFilterUsage.appliedAt,
        })
        .from(schema.marketFilterUsage)
        .where(and(
          eq(schema.marketFilterUsage.userId, guard.user.id),
          gte(schema.marketFilterUsage.appliedAt, signalCutoff),
          lte(schema.marketFilterUsage.appliedAt, now),
        ))
        .orderBy(desc(schema.marketFilterUsage.appliedAt))
        .limit(200),
    ]));

    const [latestSnapshot] = await measureAsync('sharedSignalSnapshotLookup', () => db
      .select({ snapshotAt: schema.marketRecommendationSignalRefreshes.snapshotAt })
      .from(schema.marketRecommendationSignalRefreshes)
      .where(lte(schema.marketRecommendationSignalRefreshes.snapshotAt, now))
      .orderBy(desc(schema.marketRecommendationSignalRefreshes.snapshotAt))
      .limit(1));
    sharedSignalSnapshotAt = latestSnapshot?.snapshotAt ?? null;

    const feedSessionId = crypto.randomUUID();
    const profileSnapshot = measureSync('recommendationProfileBuild', () =>
      buildMarketRecommendationProfile(voteRows, filterRows, now));
    const [createdSession] = await measureAsync('feedSessionCreate', () => db
      .insert(schema.marketFeedSessions)
      .values({
        id: feedSessionId,
        userId: guard.user.id,
        filters: requestedFilters,
        profileSnapshot,
        algorithmVersion: MARKET_RECOMMENDATION_VERSION,
        sharedSignalSnapshotAt,
        createdAt: now,
        expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
      })
      .returning());
    feedSession = createdSession;
  }

  const filters = feedSession.filters;
  const conditions = buildMarketFilterConditions(filters);
  const userVotes = db
    .select({ marketListingId: schema.marketVotes.marketListingId })
    .from(schema.marketVotes)
    .where(eq(schema.marketVotes.userId, guard.user.id))
    .as('user_market_votes');

  if (!decodedCursor) {
    const batch = await db.transaction((tx) => appendRankedCandidateBatch(
      tx,
      feedSession,
      0,
      measureAsync,
      measureSync,
    ));
    candidateCount = batch.candidatePoolCount;
    candidateScanCount = batch.candidateScanCount;
    rankedCount = batch.rankedCount;
    sessionItemInsertBatchCount = batch.insertBatchCount;
  } else {
    const batch = await measureAsync('cursorCandidatePoolRefill', () => db.transaction(async (tx) => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${feedSession.id}, 0))`);
      const [lockedSession] = await tx.select({ id: schema.marketFeedSessions.id })
        .from(schema.marketFeedSessions)
        .where(and(
          eq(schema.marketFeedSessions.id, feedSession.id),
          eq(schema.marketFeedSessions.userId, guard.user.id),
          gte(schema.marketFeedSessions.expiresAt, now),
        ))
        .limit(1)
        .for('update');
      if (!lockedSession) return null;

      const txUserVotes = tx
        .select({ marketListingId: schema.marketVotes.marketListingId })
        .from(schema.marketVotes)
        .where(eq(schema.marketVotes.userId, guard.user.id))
        .as('user_market_votes');
      const pendingRows = await tx
        .select({ rankPosition: schema.marketFeedSessionItems.rankPosition })
        .from(schema.marketFeedSessionItems)
        .innerJoin(
          schema.marketListings,
          eq(schema.marketListings.id, schema.marketFeedSessionItems.marketListingId),
        )
        .leftJoin(txUserVotes, eq(txUserVotes.marketListingId, schema.marketListings.id))
        .where(and(
          eq(schema.marketFeedSessionItems.sessionId, feedSession.id),
          gt(schema.marketFeedSessionItems.rankPosition, decodedCursor.position),
          ...conditions,
          lte(schema.marketListings.firstSeenAt, feedSession.createdAt),
          isNull(txUserVotes.marketListingId),
        ))
        .orderBy(asc(schema.marketFeedSessionItems.rankPosition))
        .limit(limit + 1);
      if (!shouldRefillMarketFeedSession(pendingRows.length, limit)) return null;

      const [lastRanked] = await tx
        .select({ rankPosition: sql<number>`coalesce(max(${schema.marketFeedSessionItems.rankPosition}), -1)` })
        .from(schema.marketFeedSessionItems)
        .where(eq(schema.marketFeedSessionItems.sessionId, feedSession.id));
      return appendRankedCandidateBatch(
        tx,
        feedSession,
        nextMarketFeedRankPosition(lastRanked?.rankPosition ?? null),
        measureAsync,
        measureSync,
      );
    }));
    if (batch) {
      candidateCount = batch.candidatePoolCount;
      candidateScanCount = batch.candidateScanCount;
      rankedCount = batch.rankedCount;
      sessionItemInsertBatchCount = batch.insertBatchCount;
    }
  }

  const [pageRows, [totalRow]] = await measureAsync('firstPageAndTotalQueries', () => Promise.all([
    db
      .select({
        listing: schema.marketListings,
        sourceName: schema.scraperSources.displayName,
        rankPosition: schema.marketFeedSessionItems.rankPosition,
        recommendationReasons: schema.marketFeedSessionItems.recommendationReasons,
      })
      .from(schema.marketFeedSessionItems)
      .innerJoin(
        schema.marketListings,
        eq(schema.marketListings.id, schema.marketFeedSessionItems.marketListingId),
      )
      .leftJoin(
        schema.scraperSources,
        eq(schema.scraperSources.slug, schema.marketListings.sourceSlug),
      )
      .leftJoin(
        userVotes,
        eq(userVotes.marketListingId, schema.marketListings.id),
      )
      .where(and(
        eq(schema.marketFeedSessionItems.sessionId, feedSession.id),
        gt(schema.marketFeedSessionItems.rankPosition, decodedCursor?.position ?? -1),
        ...conditions,
        lte(schema.marketListings.firstSeenAt, feedSession.createdAt),
        isNull(userVotes.marketListingId),
      ))
      .orderBy(asc(schema.marketFeedSessionItems.rankPosition))
      .limit(limit + 1),
    db
      .select({ total: count() })
      .from(schema.marketListings)
      .leftJoin(
        userVotes,
        eq(userVotes.marketListingId, schema.marketListings.id),
      )
      .where(and(
        ...conditions,
        lte(schema.marketListings.firstSeenAt, feedSession.createdAt),
        isNull(userVotes.marketListingId),
      )),
  ]));
  const hasMore = pageRows.length > limit;
  const page = pageRows.slice(0, limit);
  const items = measureSync('responseMapping', () => page.map((row) => mapMarketListingRow({
    ...row.listing,
    sourceName: row.sourceName,
    recommendationReasons: row.recommendationReasons,
    recommendationPosition: row.rankPosition,
  })));
  returnedCount = items.length;
  const last = page.at(-1);
  const response = NextResponse.json({
    items,
    totalRemaining: Number(totalRow?.total ?? 0),
    sessionId: feedSession.id,
    algorithmVersion: feedSession.algorithmVersion,
    nextCursor: hasMore && last
      ? encodeMarketCursor({ sessionId: feedSession.id, position: last.rankPosition })
      : null,
  });
  logTiming(response.status);
  return response;
}
