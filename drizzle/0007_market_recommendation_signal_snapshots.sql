ALTER TABLE "market_feed_sessions"
  ADD COLUMN IF NOT EXISTS "shared_signal_snapshot_at" timestamp with time zone;

CREATE TABLE IF NOT EXISTS "market_recommendation_signal_refreshes" (
  "snapshot_at" timestamp with time zone PRIMARY KEY NOT NULL
);

CREATE TABLE IF NOT EXISTS "market_recommendation_signal_snapshots" (
  "market_listing_id" text NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
  "snapshot_at" timestamp with time zone NOT NULL REFERENCES "market_recommendation_signal_refreshes"("snapshot_at") ON DELETE cascade,
  "likes" double precision NOT NULL DEFAULT 0,
  "wants" double precision NOT NULL DEFAULT 0,
  "impressions" double precision NOT NULL DEFAULT 0,
  PRIMARY KEY ("market_listing_id", "snapshot_at")
);
CREATE INDEX IF NOT EXISTS "market_recommendation_signal_snapshot_at_idx"
  ON "market_recommendation_signal_snapshots" ("snapshot_at");

INSERT INTO "market_recommendation_signal_refreshes" ("snapshot_at")
VALUES (now())
ON CONFLICT DO NOTHING;