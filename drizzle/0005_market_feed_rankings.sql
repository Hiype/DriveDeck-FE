CREATE TABLE IF NOT EXISTS "market_feed_session_items" (
  "session_id" text NOT NULL REFERENCES "market_feed_sessions"("id") ON DELETE cascade,
  "market_listing_id" text NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
  "rank_position" integer NOT NULL CHECK ("rank_position" >= 0),
  "score" double precision NOT NULL,
  "recommendation_reasons" jsonb NOT NULL DEFAULT '[]'::jsonb,
  PRIMARY KEY ("session_id", "market_listing_id"),
  CONSTRAINT "market_feed_session_items_position_unique" UNIQUE ("session_id", "rank_position")
);
ALTER TABLE "market_impressions"
  ADD COLUMN IF NOT EXISTS "algorithm_version" text NOT NULL DEFAULT 'v1';
