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
  MarketRecommendationProfile,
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
  (table) => [
    index('account_user_id_idx').on(table.userId),
    index('account_provider_account_idx').on(table.providerId, table.accountId),
  ]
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
    index('scraper_runs_created_at_idx').on(table.createdAt),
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
    ssComCreatedAt: timestamp('ss_com_created_at', { withTimezone: true }),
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

export const listingPriceHistory = pgTable(
  'listing_price_history',
  {
    id: text('id').primaryKey().notNull(),
    marketListingId: text('market_listing_id')
      .notNull()
      .references(() => marketListings.id, { onDelete: 'cascade' }),
    priceEur: doublePrecision('price_eur').notNull().default(0),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('listing_price_history_listing_idx').on(table.marketListingId, table.recordedAt),
  ]
);

export const listingViews = pgTable(
  'listing_views',
  {
    id: text('id').primaryKey().notNull(),
    marketListingId: text('market_listing_id').references(
      () => marketListings.id,
      { onDelete: 'cascade' }
    ),
    groupListingId: text('group_listing_id').references(() => listings.id, {
      onDelete: 'cascade',
    }),
    userId: text('user_id').references(() => user.id, { onDelete: 'cascade' }),
    viewType: text('view_type').notNull(),
    viewedAt: timestamp('viewed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('listing_views_market_idx').on(table.marketListingId, table.viewedAt),
    index('listing_views_group_idx').on(table.groupListingId, table.viewedAt),
    index('listing_views_user_idx').on(table.userId, table.viewedAt),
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
    index('market_votes_listing_decision_idx').on(table.marketListingId, table.decision),
    index('market_votes_updated_listing_decision_idx').on(
      table.updatedAt,
      table.marketListingId,
      table.decision
    ),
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

export const marketFilterUsage = pgTable(
  'market_filter_usage',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    filters: jsonb('filters').$type<MarketFilterCriteria>().notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('market_filter_usage_user_applied_idx').on(table.userId, table.appliedAt),
    index('market_filter_usage_applied_idx').on(table.appliedAt),
  ]
);

export const marketFeedSessions = pgTable(
  'market_feed_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    filters: jsonb('filters').$type<MarketFilterCriteria>().notNull(),
    profileSnapshot: jsonb('profile_snapshot').$type<MarketRecommendationProfile>().notNull(),
    algorithmVersion: text('algorithm_version').notNull(),
    sharedSignalSnapshotAt: timestamp('shared_signal_snapshot_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    index('market_feed_sessions_user_created_idx').on(table.userId, table.createdAt),
    index('market_feed_sessions_expires_idx').on(table.expiresAt),
  ]
);

export const marketRecommendationSignalRefreshes = pgTable('market_recommendation_signal_refreshes', {
  snapshotAt: timestamp('snapshot_at', { withTimezone: true }).primaryKey(),
});

export const marketRecommendationSignalSnapshots = pgTable(
  'market_recommendation_signal_snapshots',
  {
    marketListingId: text('market_listing_id')
      .notNull()
      .references(() => marketListings.id, { onDelete: 'cascade' }),
    snapshotAt: timestamp('snapshot_at', { withTimezone: true })
      .notNull()
      .references(() => marketRecommendationSignalRefreshes.snapshotAt, { onDelete: 'cascade' }),
    likes: doublePrecision('likes').notNull().default(0),
    wants: doublePrecision('wants').notNull().default(0),
    impressions: doublePrecision('impressions').notNull().default(0),
  },
  (table) => [
    primaryKey({ columns: [table.marketListingId, table.snapshotAt] }),
    index('market_recommendation_signal_snapshot_at_idx').on(table.snapshotAt),
  ]
);

export const marketFeedSessionItems = pgTable(
  'market_feed_session_items',
  {
    sessionId: text('session_id')
      .notNull()
      .references(() => marketFeedSessions.id, { onDelete: 'cascade' }),
    marketListingId: text('market_listing_id')
      .notNull()
      .references(() => marketListings.id, { onDelete: 'cascade' }),
    rankPosition: integer('rank_position').notNull(),
    score: doublePrecision('score').notNull(),
    recommendationReasons: jsonb('recommendation_reasons').$type<string[]>().notNull().default([]),
  },
  (table) => [
    primaryKey({ columns: [table.sessionId, table.marketListingId] }),
    uniqueIndex('market_feed_session_items_position_unique').on(table.sessionId, table.rankPosition),
  ]
);

export const marketImpressions = pgTable(
  'market_impressions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    marketListingId: text('market_listing_id')
      .notNull()
      .references(() => marketListings.id, { onDelete: 'cascade' }),
    feedSessionId: text('feed_session_id').notNull(),
    algorithmVersion: text('algorithm_version').notNull(),
    position: integer('position').notNull(),
    shownAt: timestamp('shown_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('market_impressions_session_listing_unique').on(
      table.feedSessionId,
      table.marketListingId
    ),
    index('market_impressions_listing_shown_idx').on(table.marketListingId, table.shownAt),
    index('market_impressions_user_shown_idx').on(table.userId, table.shownAt),
    index('market_impressions_shown_listing_idx').on(table.shownAt, table.marketListingId),
  ]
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
  listingPriceHistory,
  listingViews,
  marketFilterPresets,
  marketFilterUsage,
  marketFeedSessions,
  marketRecommendationSignalRefreshes,
  marketRecommendationSignalSnapshots,
  marketImpressions,
};
