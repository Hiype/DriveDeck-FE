export type EngineType =
  | 'Petrol'
  | 'Diesel'
  | 'Hybrid'
  | 'Plug-in Hybrid'
  | 'Electric'
  | 'Other';

export type TransmissionType = 'Automatic' | 'Manual';

export type GroupRole = 'admin' | 'member';

export type VoteDecision = 'pass' | 'like' | 'want';

export interface CategorizedFeatureGroup {
  category: string;
  items: string[];
}

export interface CarListing {
  id: string;
  groupId: string;
  title: string;
  make: string;
  model: string;
  year: number;
  price: number;
  currency: string;
  engineType: EngineType;
  transmission: TransmissionType;
  mileageKm: number;
  color: string;
  fuelConsumption: string;
  description: string;
  images: string[];
  categorizedFeatures: CategorizedFeatureGroup[];
  sourceUrl: string;
  sourceMarketListingId?: string | null;
  isActive?: boolean;
  removedAt?: unknown;
  addedBy: string;
  addedByName: string;
  voteScore: number;
  wantCount: number;
  likeCount: number;
  passCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ListingVote {
  id: string;
  uid: string;
  listingId: string;
  groupId: string;
  decision: VoteDecision;
  weight: number;
  updatedAt?: unknown;
}

export interface GroupMember {
  uid: string;
  displayName: string;
  photoURL?: string;
  role: GroupRole;
  inviteCodeUsed?: string;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupMembership {
  groupId: string;
  groupName: string;
  role: GroupRole;
  joinedAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupDoc {
  id: string;
  name: string;
  inviteCode: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ScrapedListingDraft {
  title: string;
  make: string;
  model: string;
  year: number;
  price: number;
  currency: string;
  engineType: EngineType;
  transmission: TransmissionType;
  mileageKm: number;
  color: string;
  fuelConsumption: string;
  description: string;
  images: string[];
  categorizedFeatures: CategorizedFeatureGroup[];
  sourceUrl: string;
  extractionMethod?: 'html' | 'gemini-grounding' | 'screenshot';
}

export interface UserPasskey {
  id?: string;
  credentialId: string;
  uid: string;
  label: string;
  publicKey: string;
  counter: number;
  deviceType: 'singleDevice' | 'multiDevice';
  backedUp: boolean;
  transports: string[];
  createdAt?: unknown;
  lastUsedAt?: unknown;
}

export type UserRole = 'user' | 'admin';

export type PlanTier = 'free' | 'plus' | 'ultimate';

export type SubscriptionStatus =
  | 'free'
  | 'active'
  | 'trialing'
  | 'past_due'
  | 'canceled'
  | 'revoked'
  | 'incomplete';

export interface SubscriptionSummary {
  tier: PlanTier;
  effectiveTier: PlanTier;
  status: SubscriptionStatus;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  adminOverrideTier: PlanTier | null;
  polarConfigured: boolean;
  plusPriceEur: number;
  ultimatePriceEur: number;
  hasActivePortal: boolean;
  paywallEnabled?: boolean;
}

export type MarketSourceCategory =
  | 'classifieds'
  | 'reseller'
  | 'dealer'
  | 'used_lot';

export type ExtractionMode = 'html' | 'json-ld' | 'json-feed';

export type SellerType = 'private' | 'dealer' | 'unknown';

export interface MarketListing {
  id: string;
  sourceSlug: string;
  sourceName: string;
  externalId: string;
  vin: string | null;
  title: string;
  make: string;
  model: string;
  year: number;
  priceEur: number;
  previousPriceEur: number | null;
  engineType: EngineType;
  engineDisplacementL: number | null;
  powerKw: number | null;
  transmission: TransmissionType;
  drivetrain: string | null;
  bodyStyle: string | null;
  mileageKm: number;
  color: string;
  city: string | null;
  sellerType: SellerType;
  taValidUntil: string | null;
  fuelConsumption: string;
  images: string[];
  categorizedFeatures: CategorizedFeatureGroup[];
  description: string;
  sourceUrl: string;
  isActive: boolean;
  firstSeenAt: string;
  lastSeenAt: string;
  removedAt?: string | null;
  ssComCreatedAt?: string | null;
  userDecision?: VoteDecision | null;
  userVotedAt?: string | null;
  recommendationReasons?: string[];
  recommendationPosition?: number;
}

export interface MarketSummaryStats {
  availableCars: number;
  newLast24h: number;
  sourcesCount: number;
  lastUpdatedAt: string | null;
  plusPriceEur: number;
  ultimatePriceEur: number;
  polarConfigured: boolean;
  paywallEnabled?: boolean;
}

export interface ListingStats {
  uniqueViews: number;
  totalViews: number;
  likeCount: number;
  wantCount: number;
}

export interface PriceHistoryPoint {
  priceEur: number;
  recordedAt: string;
}

export interface MarketVehicleSelection {
  make?: string;
  model?: string;
}

export interface MarketFilterCriteria {
  query?: string;
  sources?: string[];
  makes?: string[];
  model?: string;
  vehicleSelections?: MarketVehicleSelection[];
  priceMin?: number;
  priceMax?: number;
  yearMin?: number;
  yearMax?: number;
  mileageMin?: number;
  mileageMax?: number;
  engineTypes?: EngineType[];
  transmissions?: TransmissionType[];
  bodyStyles?: string[];
  drivetrains?: string[];
  powerKwMin?: number;
  powerKwMax?: number;
  displacementLMin?: number;
  displacementLMax?: number;
  colors?: string[];
  cities?: string[];
  sellerTypes?: SellerType[];
  hasTaValid?: boolean;
  onlyPriceDrops?: boolean;
  hasVin?: boolean;
  featuresQuery?: string;
  postedWithinDays?: number;
}

export interface MarketRecommendationProfile {
  categoricalScores: Record<string, Record<string, number>>;
  numericSamples: Record<string, Array<{ value: number; weight: number }>>;
  numericRanges: Record<string, Array<{ min?: number; max?: number; weight: number }>>;
  signalCount: number;
}

export interface MarketFilterOptions {
  sources: Array<{ slug: string; displayName: string; count: number }>;
  makes: string[];
  models: Array<{ make: string; model: string }>;
  bodyStyles: string[];
  drivetrains: string[];
  colors: string[];
  cities: string[];
}

export interface MarketFilterPreset {
  id: string;
  name: string;
  filters: MarketFilterCriteria;
  createdAt: string;
  updatedAt: string;
}

export interface CollectorSourceInfo {
  slug: string;
  displayName: string;
  baseUrl: string;
  category: MarketSourceCategory;
  extractionMode: ExtractionMode;
  enabled: boolean;
  status: 'idle' | 'running' | 'nominal' | 'degraded';
  activeCount: number;
  lastRunAt: string | null;
  lastSuccessAt: string | null;
  lastError: string | null;
  workerHeartbeatAt: string | null;
}

export interface CollectorRunInfo {
  id: string;
  sourceSlug: string;
  triggerType: 'scheduled' | 'manual';
  triggeredBy: string | null;
  status: 'queued' | 'running' | 'completed' | 'failed';
  startedAt: string | null;
  finishedAt: string | null;
  fetchedCount: number;
  insertedCount: number;
  updatedCount: number;
  deactivatedCount: number;
  errorSummary: string | null;
  createdAt: string;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
  tier: PlanTier;
  effectiveTier: PlanTier;
  status: SubscriptionStatus;
  adminOverrideTier: PlanTier | null;
  createdAt: string;
}

export type AppView = 'swipe' | 'listings' | 'profile' | 'about' | 'all-cars' | 'admin';

