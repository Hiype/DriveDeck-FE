-- Idempotent migration: track group listings copied from market listings and propagate inactive state

ALTER TABLE "listings"
  ADD COLUMN IF NOT EXISTS "source_market_listing_id" text REFERENCES "market_listings"("id") ON DELETE set null;
ALTER TABLE "listings"
  ADD COLUMN IF NOT EXISTS "is_active" boolean NOT NULL DEFAULT true;
ALTER TABLE "listings"
  ADD COLUMN IF NOT EXISTS "removed_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "listings_source_market_listing_idx"
  ON "listings" ("source_market_listing_id");

-- Best-effort backfill for group listings copied before tracking was added.
UPDATE "listings" AS l
SET
  "source_market_listing_id" = ml."id",
  "is_active" = ml."is_active",
  "removed_at" = ml."removed_at",
  "updated_at" = now()
FROM "market_listings" AS ml
WHERE l."source_market_listing_id" IS NULL
  AND l."source_url" <> ''
  AND ml."source_url" = l."source_url";
