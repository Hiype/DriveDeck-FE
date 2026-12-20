-- Idempotent migration for user roles, Polar.sh subscriptions, Latvia market catalog, and collector queue

ALTER TABLE "user" ADD COLUMN IF NOT EXISTS "role" text NOT NULL DEFAULT 'user';

CREATE TABLE IF NOT EXISTS "user_subscriptions" (
  "user_id" text PRIMARY KEY NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "polar_customer_id" text,
  "polar_subscription_id" text,
  "polar_product_id" text,
  "tier" text NOT NULL DEFAULT 'free',
  "status" text NOT NULL DEFAULT 'free',
  "current_period_end" timestamp with time zone,
  "cancel_at_period_end" boolean NOT NULL DEFAULT false,
  "admin_override_tier" text,
  "last_synced_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "user_subscriptions_polar_sub_idx" ON "user_subscriptions" ("polar_subscription_id");
CREATE INDEX IF NOT EXISTS "user_subscriptions_polar_cust_idx" ON "user_subscriptions" ("polar_customer_id");

CREATE TABLE IF NOT EXISTS "scraper_sources" (
  "slug" text PRIMARY KEY NOT NULL,
  "display_name" text NOT NULL,
  "base_url" text NOT NULL,
  "category" text NOT NULL,
  "extraction_mode" text NOT NULL DEFAULT 'html',
  "enabled" boolean NOT NULL DEFAULT true,
  "status" text NOT NULL DEFAULT 'idle',
  "active_count" integer NOT NULL DEFAULT 0,
  "last_run_at" timestamp with time zone,
  "last_success_at" timestamp with time zone,
  "last_error" text,
  "worker_heartbeat_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "scraper_runs" (
  "id" text PRIMARY KEY NOT NULL,
  "source_slug" text NOT NULL,
  "trigger_type" text NOT NULL DEFAULT 'scheduled',
  "triggered_by" text REFERENCES "user"("id") ON DELETE set null,
  "status" text NOT NULL DEFAULT 'queued',
  "started_at" timestamp with time zone,
  "finished_at" timestamp with time zone,
  "fetched_count" integer NOT NULL DEFAULT 0,
  "inserted_count" integer NOT NULL DEFAULT 0,
  "updated_count" integer NOT NULL DEFAULT 0,
  "deactivated_count" integer NOT NULL DEFAULT 0,
  "error_summary" text,
  "created_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "scraper_runs_status_created_idx" ON "scraper_runs" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "scraper_runs_source_created_idx" ON "scraper_runs" ("source_slug", "created_at");

CREATE TABLE IF NOT EXISTS "market_listings" (
  "id" text PRIMARY KEY NOT NULL,
  "source_slug" text NOT NULL REFERENCES "scraper_sources"("slug") ON DELETE cascade,
  "external_id" text NOT NULL,
  "canonical_url_hash" text NOT NULL,
  "vin" text,
  "title" text NOT NULL,
  "make" text NOT NULL DEFAULT '',
  "model" text NOT NULL DEFAULT '',
  "year" integer NOT NULL DEFAULT 0,
  "price_eur" double precision NOT NULL DEFAULT 0,
  "previous_price_eur" double precision,
  "engine_type" text NOT NULL DEFAULT 'Other',
  "engine_displacement_l" double precision,
  "power_kw" integer,
  "transmission" text NOT NULL DEFAULT 'Automatic',
  "drivetrain" text,
  "body_style" text,
  "mileage_km" integer NOT NULL DEFAULT 0,
  "color" text NOT NULL DEFAULT 'Unspecified',
  "city" text,
  "seller_type" text NOT NULL DEFAULT 'unknown',
  "ta_valid_until" text,
  "fuel_consumption" text NOT NULL DEFAULT 'Not listed',
  "images" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "categorized_features" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "description" text NOT NULL DEFAULT '',
  "source_url" text NOT NULL,
  "is_active" boolean NOT NULL DEFAULT true,
  "first_seen_at" timestamp with time zone NOT NULL DEFAULT now(),
  "last_seen_at" timestamp with time zone NOT NULL DEFAULT now(),
  "removed_at" timestamp with time zone,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "market_listings_source_external_unique" ON "market_listings" ("source_slug", "external_id");
CREATE INDEX IF NOT EXISTS "market_listings_active_first_seen_idx" ON "market_listings" ("is_active", "first_seen_at");
CREATE INDEX IF NOT EXISTS "market_listings_active_price_idx" ON "market_listings" ("is_active", "price_eur");
CREATE INDEX IF NOT EXISTS "market_listings_active_make_year_idx" ON "market_listings" ("is_active", "make", "year");
CREATE INDEX IF NOT EXISTS "market_listings_active_mileage_idx" ON "market_listings" ("is_active", "mileage_km");
CREATE INDEX IF NOT EXISTS "market_listings_canonical_hash_idx" ON "market_listings" ("canonical_url_hash");

CREATE TABLE IF NOT EXISTS "market_votes" (
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "market_listing_id" text NOT NULL REFERENCES "market_listings"("id") ON DELETE cascade,
  "decision" text NOT NULL,
  "weight" integer NOT NULL,
  "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "market_listing_id")
);
CREATE INDEX IF NOT EXISTS "market_votes_user_decision_idx" ON "market_votes" ("user_id", "decision", "updated_at");

CREATE TABLE IF NOT EXISTS "market_filter_presets" (
  "id" text PRIMARY KEY NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "name" text NOT NULL,
  "filters" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "market_filter_presets_user_idx" ON "market_filter_presets" ("user_id");

-- Seed Latvian car source registry
INSERT INTO "scraper_sources" ("slug", "display_name", "base_url", "category", "extraction_mode", "enabled")
VALUES
  ('ss.com', 'SS.COM', 'https://www.ss.com/lv/transport/cars/', 'classifieds', 'html', true),
  ('auto24.lv', 'Auto24.lv', 'https://www.auto24.lv/', 'reseller', 'html', true),
  ('mobile24.lv', 'Mobile24.lv', 'https://www.mobile24.lv/', 'reseller', 'json-ld', true),
  ('mollerauto.lv', 'Moller Auto', 'https://mollerauto.lv/', 'dealer', 'json-ld', true),
  ('inchcape.lv', 'Inchcape Certified', 'https://www.inchcape.lv/', 'dealer', 'json-ld', true),
  ('brcauto.eu', 'BRC Auto', 'https://brcauto.eu/lv/', 'used_lot', 'json-ld', true),
  ('bravoauto.lv', 'Bravoauto', 'https://www.bravoauto.lv/', 'used_lot', 'json-ld', true),
  ('longo.lv', 'Longo', 'https://longo.lv/', 'used_lot', 'json-ld', true)
ON CONFLICT ("slug") DO NOTHING;
