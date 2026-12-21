import { lt, sql } from 'drizzle-orm';
import { getDb, schema } from '@/src/db';
import {
  MARKET_POPULARITY_HALF_LIFE_DAYS,
  MARKET_POPULARITY_LOOKBACK_DAYS,
} from './marketRecommendations';

const SIGNAL_REFRESH_LOCK_ID = 74_829_104;
const SIGNAL_SNAPSHOT_RETENTION_MS = 4 * 60 * 60 * 1000;

export async function refreshMarketRecommendationSignals(snapshotAt = new Date()): Promise<void> {
  const cutoff = new Date(snapshotAt.getTime() - MARKET_POPULARITY_LOOKBACK_DAYS * 86_400_000);
  const expiresBefore = new Date(snapshotAt.getTime() - SIGNAL_SNAPSHOT_RETENTION_MS);

  await getDb().transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(${SIGNAL_REFRESH_LOCK_ID})`);
    await tx.insert(schema.marketRecommendationSignalRefreshes)
      .values({ snapshotAt })
      .onConflictDoNothing();

    await tx.execute(sql`
      WITH vote_signals AS (
        SELECT
          market_listing_id,
          SUM(CASE WHEN decision = 'like' THEN
            exp(-0.69314718056 * greatest(0, extract(epoch from (${snapshotAt} - updated_at)) / 86400.0) / ${MARKET_POPULARITY_HALF_LIFE_DAYS})
            ELSE 0 END)::double precision AS likes,
          SUM(CASE WHEN decision = 'want' THEN
            exp(-0.69314718056 * greatest(0, extract(epoch from (${snapshotAt} - updated_at)) / 86400.0) / ${MARKET_POPULARITY_HALF_LIFE_DAYS})
            ELSE 0 END)::double precision AS wants
        FROM market_votes
        WHERE updated_at >= ${cutoff} AND updated_at <= ${snapshotAt}
        GROUP BY market_listing_id
      ), impression_signals AS (
        SELECT
          market_listing_id,
          SUM(exp(-0.69314718056 * greatest(0, extract(epoch from (${snapshotAt} - shown_at)) / 86400.0) / ${MARKET_POPULARITY_HALF_LIFE_DAYS}))::double precision AS impressions
        FROM market_impressions
        WHERE shown_at >= ${cutoff} AND shown_at <= ${snapshotAt}
        GROUP BY market_listing_id
      ), combined_signals AS (
        SELECT market_listing_id, likes, wants, 0::double precision AS impressions FROM vote_signals
        UNION ALL
        SELECT market_listing_id, 0::double precision, 0::double precision, impressions FROM impression_signals
      )
      INSERT INTO market_recommendation_signal_snapshots
        (market_listing_id, snapshot_at, likes, wants, impressions)
      SELECT market_listing_id, ${snapshotAt}, SUM(likes), SUM(wants), SUM(impressions)
      FROM combined_signals
      GROUP BY market_listing_id
      ON CONFLICT (market_listing_id, snapshot_at) DO NOTHING
    `);

    await tx.delete(schema.marketRecommendationSignalRefreshes)
      .where(lt(schema.marketRecommendationSignalRefreshes.snapshotAt, expiresBefore));
  });
}