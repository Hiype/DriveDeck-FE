-- Idempotent migration: listing price history, listing view tracking, and ss.com created-on date

-- Price change history per market listing (time series for the price-change graph).
CREATE TABLE IF NOT EXISTS "listing_price_history" (
  "id" text PRIMARY KEY NOT NULL,
  "market_listing_id" text NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
  "price_eur" double precision NOT NULL DEFAULT 0,
  "recorded_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "listing_price_history_listing_idx"
  ON "listing_price_history" ("market_listing_id", "recorded_at");

-- Listing view events (PWA + Android). One row per qualifying view (description open / next image).
-- Exactly one of market_listing_id / group_listing_id is set per event.
CREATE TABLE IF NOT EXISTS "listing_views" (
  "id" text PRIMARY KEY NOT NULL,
  "market_listing_id" text REFERENCES "market_listings"("id") ON DELETE cascade,
  "group_listing_id" text REFERENCES "listings"("id") ON DELETE cascade,
  "user_id" text REFERENCES "user"("id") ON DELETE cascade,
  "view_type" text NOT NULL,
  "viewed_at" timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "listing_views_one_listing_check"
    CHECK (("market_listing_id" IS NOT NULL) <> ("group_listing_id" IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS "listing_views_market_idx" ON "listing_views" ("market_listing_id", "viewed_at");
CREATE INDEX IF NOT EXISTS "listing_views_group_idx" ON "listing_views" ("group_listing_id", "viewed_at");
CREATE INDEX IF NOT EXISTS "listing_views_user_idx" ON "listing_views" ("user_id", "viewed_at");

-- ss.com original listing creation date (best-effort, extracted from the ss.com detail page).
ALTER TABLE "market_listings"
  ADD COLUMN IF NOT EXISTS "ss_com_created_at" timestamp with time zone;
