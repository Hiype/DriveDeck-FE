import {
  boolean,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import type {
  CategorizedFeatureGroup,
  ExtractionMode,
  GroupRole,
  MarketFilterCriteria,
  MarketSourceCategory,
  PlanTier,
  SellerType,
  SubscriptionStatus,
  UserRole,
  VoteDecision,
} from '../types';

// ---------------------------------------------------------------------------
// Better Auth Core Tables
// ---------------------------------------------------------------------------

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  role: text('role').$type<UserRole>().notNull().default('user'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (table) => [index('session_user_id_idx').on(table.userId)]
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('account_user_id_idx').on(table.userId)]
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('verification_identifier_idx').on(table.identifier)]
);

// Better Auth Passkey plugin table with UNIQUE(user_id) enforcing max 1 passkey per account
export const passkey = pgTable(
  'passkey',
  {
    id: text('id').primaryKey(),
    name: text('name'),
    publicKey: text('public_key').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    credentialID: text('credential_id').notNull(),
    counter: integer('counter').notNull().default(0),
    deviceType: text('device_type').notNull(),
    backedUp: boolean('backed_up').notNull().default(false),
    transports: text('transports'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    aaguid: text('aaguid'),
  },
  (table) => [
    uniqueIndex('passkey_user_id_unique').on(table.userId),
    uniqueIndex('passkey_credential_id_unique').on(table.credentialID),
  ]
);

// ---------------------------------------------------------------------------
// DriveDeck Domain Tables
// ---------------------------------------------------------------------------

export const groups = pgTable('groups', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  inviteCode: text('invite_code').notNull().unique(),
  createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const invites = pgTable(
  'invites',
  {
    code: text('code').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    groupName: text('group_name').notNull(),
    createdBy: text('created_by').references(() => user.id, { onDelete: 'set null' }),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('invites_group_id_idx').on(table.groupId)]
);

export const groupMembers = pgTable(
  'group_members',
  {
    groupId: text('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    role: text('role').$type<GroupRole>().notNull().default('member'),
    inviteCodeUsed: text('invite_code_used'),
    joinedAt: timestamp('joined_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.userId] }),
    index('group_members_user_id_idx').on(table.userId),
  ]
);

export const listings = pgTable(
  'listings',
  {
    id: text('id').primaryKey(),
    groupId: text('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    make: text('make').notNull().default(''),
    model: text('model').notNull().default(''),
    year: integer('year').notNull().default(2022),
    price: doublePrecision('price').notNull().default(0),
    currency: text('currency').notNull().default('EUR'),
    engineType: text('engine_type').notNull().default('Other'),
    transmission: text('transmission').notNull().default('Automatic'),
    mileageKm: integer('mileage_km').notNull().default(0),
    color: text('color').notNull().default('Unspecified'),
    fuelConsumption: text('fuel_consumption').notNull().default('Not listed'),
    description: text('description').notNull().default(''),
    images: jsonb('images').$type<string[]>().notNull().default([]),
    categorizedFeatures: jsonb('categorized_features')
      .$type<CategorizedFeatureGroup[]>()
      .notNull()
      .default([]),
    sourceUrl: text('source_url').notNull().default(''),
    sourceMarketListingId: text('source_market_listing_id').references(
      () => marketListings.id,
      { onDelete: 'set null' }
    ),
    isActive: boolean('is_active').notNull().default(true),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    addedBy: text('added_by').references(() => user.id, { onDelete: 'set null' }),
    addedByName: text('added_by_name').notNull().default('Driver'),
    voteScore: integer('vote_score').notNull().default(0),
    wantCount: integer('want_count').notNull().default(0),
    likeCount: integer('like_count').notNull().default(0),
    passCount: integer('pass_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('listings_group_created_idx').on(table.groupId, table.createdAt),
    index('listings_source_market_listing_idx').on(table.sourceMarketListingId),
  ]
);

export const votes = pgTable(
  'votes',
  {
    listingId: text('listing_id')
      .notNull()
      .references(() => listings.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    groupId: text('group_id')
      .notNull()
      .references(() => groups.id, { onDelete: 'cascade' }),
    decision: text('decision').$type<VoteDecision>().notNull(),
    weight: integer('weight').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.listingId, table.userId] }),
    index('votes_group_id_idx').on(table.groupId),
  ]
);

// ---------------------------------------------------------------------------
// Subscriptions (Polar.sh), Latvia Market Catalog & Collector Tables
// ---------------------------------------------------------------------------

export const userSubscriptions = pgTable(
  'user_subscriptions',
  {
    userId: text('user_id')
      .primaryKey()
      .references(() => user.id, { onDelete: 'cascade' }),
    polarCustomerId: text('polar_customer_id'),
    polarSubscriptionId: text('polar_subscription_id'),
    polarProductId: text('polar_product_id'),
    tier: text('tier').$type<PlanTier>().notNull().default('free'),
    status: text('status').$type<SubscriptionStatus>().notNull().default('free'),
    currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
    adminOverrideTier: text('admin_override_tier').$type<PlanTier | null>(),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('user_subscriptions_polar_sub_idx').on(table.polarSubscriptionId),
    index('user_subscriptions_polar_cust_idx').on(table.polarCustomerId),
  ]
);

export const scraperSources = pgTable('scraper_sources', {
  slug: text('slug').primaryKey(),
  displayName: text('display_name').notNull(),
  baseUrl: text('base_url').notNull(),
  category: text('category').$type<MarketSourceCategory>().notNull(),
  extractionMode: text('extraction_mode').$type<ExtractionMode>().notNull().default('html'),
  enabled: boolean('enabled').notNull().default(true),
  status: text('status').$type<'idle' | 'running' | 'nominal' | 'degraded'>().notNull().default('idle'),
  activeCount: integer('active_count').notNull().default(0),
  lastRunAt: timestamp('last_run_at', { withTimezone: true }),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastError: text('last_error'),
  workerHeartbeatAt: timestamp('worker_heartbeat_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const scraperRuns = pgTable(
  'scraper_runs',
  {
    id: text('id').primaryKey(),
    sourceSlug: text('source_slug').notNull(),
    triggerType: text('trigger_type').$type<'scheduled' | 'manual'>().notNull().default('scheduled'),
    triggeredBy: text('triggered_by').references(() => user.id, { onDelete: 'set null' }),
    status: text('status').$type<'queued' | 'running' | 'completed' | 'failed'>().notNull().default('queued'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
    fetchedCount: integer('fetched_count').notNull().default(0),
    insertedCount: integer('inserted_count').notNull().default(0),
    updatedCount: integer('updated_count').notNull().default(0),
    deactivatedCount: integer('deactivated_count').notNull().default(0),
    errorSummary: text('error_summary'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('scraper_runs_status_created_idx').on(table.status, table.createdAt),
    index('scraper_runs_source_created_idx').on(table.sourceSlug, table.createdAt),
  ]
);

export const marketListings = pgTable(
  'market_listings',
  {
    id: text('id').primaryKey(),
    sourceSlug: text('source_slug')
      .notNull()
      .references(() => scraperSources.slug, { onDelete: 'cascade' }),
    externalId: text('external_id').notNull(),
    canonicalUrlHash: text('canonical_url_hash').notNull(),
    vin: text('vin'),
    title: text('title').notNull(),
    make: text('make').notNull().default(''),
    model: text('model').notNull().default(''),
    year: integer('year').notNull().default(0),
    priceEur: doublePrecision('price_eur').notNull().default(0),
    previousPriceEur: doublePrecision('previous_price_eur'),
    engineType: text('engine_type').notNull().default('Other'),
    engineDisplacementL: doublePrecision('engine_displacement_l'),
    powerKw: integer('power_kw'),
    transmission: text('transmission').notNull().default('Automatic'),
    drivetrain: text('drivetrain'),
    bodyStyle: text('body_style'),
    mileageKm: integer('mileage_km').notNull().default(0),
    color: text('color').notNull().default('Unspecified'),
    city: text('city'),
    sellerType: text('seller_type').$type<SellerType>().notNull().default('unknown'),
    taValidUntil: text('ta_valid_until'),
    fuelConsumption: text('fuel_consumption').notNull().default('Not listed'),
    images: jsonb('images').$type<string[]>().notNull().default([]),
    categorizedFeatures: jsonb('categorized_features')
      .$type<CategorizedFeatureGroup[]>()
      .notNull()
      .default([]),
    description: text('description').notNull().default(''),
    sourceUrl: text('source_url').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    firstSeenAt: timestamp('first_seen_at', { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    removedAt: timestamp('removed_at', { withTimezone: true }),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('market_listings_source_external_unique').on(table.sourceSlug, table.externalId),
    index('market_listings_active_first_seen_idx').on(table.isActive, table.firstSeenAt),
    index('market_listings_active_price_idx').on(table.isActive, table.priceEur),
    index('market_listings_active_make_year_idx').on(table.isActive, table.make, table.year),
    index('market_listings_active_mileage_idx').on(table.isActive, table.mileageKm),
    index('market_listings_canonical_hash_idx').on(table.canonicalUrlHash),
  ]
);

export const marketVotes = pgTable(
  'market_votes',
  {
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    marketListingId: text('market_listing_id')
      .notNull()
      .references(() => marketListings.id, { onDelete: 'cascade' }),
    decision: text('decision').$type<VoteDecision>().notNull(),
    weight: integer('weight').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.marketListingId] }),
    index('market_votes_user_decision_idx').on(table.userId, table.decision, table.updatedAt),
  ]
);

export const marketFilterPresets = pgTable(
  'market_filter_presets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    filters: jsonb('filters').$type<MarketFilterCriteria>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('market_filter_presets_user_idx').on(table.userId)]
);

export const schema = {
  user,
  session,
  account,
  verification,
  passkey,
  groups,
  invites,
  groupMembers,
  listings,
  votes,
  userSubscriptions,
  scraperSources,
  scraperRuns,
  marketListings,
  marketVotes,
  marketFilterPresets,
};
