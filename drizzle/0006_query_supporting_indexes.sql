CREATE INDEX IF NOT EXISTS "account_provider_account_idx"
  ON "account" ("provider_id", "account_id");

CREATE INDEX IF NOT EXISTS "scraper_runs_created_at_idx"
  ON "scraper_runs" ("created_at");

CREATE INDEX IF NOT EXISTS "market_votes_listing_decision_idx"
  ON "market_votes" ("market_listing_id", "decision");
CREATE INDEX IF NOT EXISTS "market_votes_updated_listing_decision_idx"
  ON "market_votes" ("updated_at", "market_listing_id", "decision");

CREATE INDEX IF NOT EXISTS "market_filter_usage_applied_idx"
  ON "market_filter_usage" ("applied_at");

CREATE INDEX IF NOT EXISTS "market_impressions_shown_listing_idx"
  ON "market_impressions" ("shown_at", "market_listing_id");