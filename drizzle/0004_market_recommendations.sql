CREATE TABLE IF NOT EXISTS "market_filter_usage" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "filters" jsonb NOT NULL,
  "applied_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "market_filter_usage_user_applied_idx"
  ON "market_filter_usage" ("user_id", "applied_at");

CREATE TABLE IF NOT EXISTS "market_feed_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "filters" jsonb NOT NULL,
  "profile_snapshot" jsonb NOT NULL,
  "algorithm_version" text NOT NULL,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "expires_at" timestamp with time zone NOT NULL
);
CREATE INDEX IF NOT EXISTS "market_feed_sessions_user_created_idx"
  ON "market_feed_sessions" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "market_feed_sessions_expires_idx"
  ON "market_feed_sessions" ("expires_at");

CREATE TABLE IF NOT EXISTS "market_impressions" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "market_listing_id" text NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
  "feed_session_id" text NOT NULL,
  "position" integer NOT NULL,
  "shown_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "market_impressions_position_nonnegative" CHECK ("position" >= 0),
  CONSTRAINT "market_impressions_session_listing_unique" UNIQUE ("feed_session_id", "market_listing_id")
);
CREATE INDEX IF NOT EXISTS "market_impressions_listing_shown_idx"
  ON "market_impressions" ("market_listing_id", "shown_at");
CREATE INDEX IF NOT EXISTS "market_impressions_user_shown_idx"
  ON "market_impressions" ("user_id", "shown_at");
