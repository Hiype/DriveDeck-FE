-- Initial DriveDeck PostgreSQL Schema (Better Auth + Passkey + DriveDeck Domain)
-- Safe and idempotent for automatic container startup migrations.

CREATE TABLE IF NOT EXISTS "user" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "email_verified" boolean DEFAULT false NOT NULL,
  "image" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" text PRIMARY KEY NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "token" text NOT NULL UNIQUE,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "ip_address" text,
  "user_agent" text,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade
);
CREATE INDEX IF NOT EXISTS "session_user_id_idx" ON "session" ("user_id");

CREATE TABLE IF NOT EXISTS "account" (
  "id" text PRIMARY KEY NOT NULL,
  "account_id" text NOT NULL,
  "provider_id" text NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "access_token" text,
  "refresh_token" text,
  "id_token" text,
  "access_token_expires_at" timestamp with time zone,
  "refresh_token_expires_at" timestamp with time zone,
  "scope" text,
  "password" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "account_user_id_idx" ON "account" ("user_id");

CREATE TABLE IF NOT EXISTS "verification" (
  "id" text PRIMARY KEY NOT NULL,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expires_at" timestamp with time zone NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification" ("identifier");

CREATE TABLE IF NOT EXISTS "passkey" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text,
  "public_key" text NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "credential_id" text NOT NULL,
  "counter" integer DEFAULT 0 NOT NULL,
  "device_type" text NOT NULL,
  "backed_up" boolean DEFAULT false NOT NULL,
  "transports" text,
  "created_at" timestamp with time zone DEFAULT now(),
  "aaguid" text
);
-- Enforce max 1 passkey per account and unique WebAuthn credential ID
CREATE UNIQUE INDEX IF NOT EXISTS "passkey_user_id_unique" ON "passkey" ("user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "passkey_credential_id_unique" ON "passkey" ("credential_id");

CREATE TABLE IF NOT EXISTS "groups" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "invite_code" text NOT NULL UNIQUE,
  "created_by" text REFERENCES "user"("id") ON DELETE set null,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "invites" (
  "code" text PRIMARY KEY NOT NULL,
  "group_id" text NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "group_name" text NOT NULL,
  "created_by" text REFERENCES "user"("id") ON DELETE set null,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "invites_group_id_idx" ON "invites" ("group_id");

CREATE TABLE IF NOT EXISTS "group_members" (
  "group_id" text NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "role" text DEFAULT 'member' NOT NULL,
  "invite_code_used" text,
  "joined_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("group_id", "user_id")
);
CREATE INDEX IF NOT EXISTS "group_members_user_id_idx" ON "group_members" ("user_id");

CREATE TABLE IF NOT EXISTS "listings" (
  "id" text PRIMARY KEY NOT NULL,
  "group_id" text NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "title" text NOT NULL,
  "make" text DEFAULT '' NOT NULL,
  "model" text DEFAULT '' NOT NULL,
  "year" integer DEFAULT 2022 NOT NULL,
  "price" double precision DEFAULT 0 NOT NULL,
  "currency" text DEFAULT 'EUR' NOT NULL,
  "engine_type" text DEFAULT 'Other' NOT NULL,
  "transmission" text DEFAULT 'Automatic' NOT NULL,
  "mileage_km" integer DEFAULT 0 NOT NULL,
  "color" text DEFAULT 'Unspecified' NOT NULL,
  "fuel_consumption" text DEFAULT 'Not listed' NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "images" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "categorized_features" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "source_url" text DEFAULT '' NOT NULL,
  "added_by" text REFERENCES "user"("id") ON DELETE set null,
  "added_by_name" text DEFAULT 'Driver' NOT NULL,
  "vote_score" integer DEFAULT 0 NOT NULL,
  "want_count" integer DEFAULT 0 NOT NULL,
  "like_count" integer DEFAULT 0 NOT NULL,
  "pass_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "listings_group_created_idx" ON "listings" ("group_id", "created_at");

CREATE TABLE IF NOT EXISTS "votes" (
  "listing_id" text NOT NULL REFERENCES "listings"("id") ON DELETE cascade,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE cascade,
  "group_id" text NOT NULL REFERENCES "groups"("id") ON DELETE cascade,
  "decision" text NOT NULL,
  "weight" integer NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  PRIMARY KEY ("listing_id", "user_id")
);
CREATE INDEX IF NOT EXISTS "votes_group_id_idx" ON "votes" ("group_id");
