import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { z } from 'zod';
import { getDb, schema } from '@/src/db';
import type {
  EngineType,
  MarketFilterCriteria,
  MarketListing,
  SellerType,
  TransmissionType,
  VoteDecision,
} from '@/src/types';

const marketVehicleSelectionSchema = z
  .object({
    make: z.string().trim().max(60).optional(),
    model: z.string().trim().max(80).optional(),
  })
  .refine((selection) => Boolean(selection.make || selection.model), {
    message: 'Vehicle selection requires a make or model.',
  });

export const marketFilterSchema = z.object({
  query: z.string().max(120).optional(),
  sources: z.array(z.string().max(40)).max(20).optional(),
  makes: z.array(z.string().max(60)).max(30).optional(),
  model: z.string().max(80).optional(),
  vehicleSelections: z.array(marketVehicleSelectionSchema).max(30).optional(),
  priceMin: z.number().min(0).max(5_000_000).optional(),
  priceMax: z.number().min(0).max(5_000_000).optional(),
  yearMin: z.number().int().min(1950).max(2035).optional(),
  yearMax: z.number().int().min(1950).max(2035).optional(),
  mileageMin: z.number().int().min(0).max(5_000_000).optional(),
  mileageMax: z.number().int().min(0).max(5_000_000).optional(),
  engineTypes: z
    .array(z.enum(['Petrol', 'Diesel', 'Hybrid', 'Plug-in Hybrid', 'Electric', 'Other']))
    .max(10)
    .optional(),
  transmissions: z.array(z.enum(['Automatic', 'Manual'])).max(4).optional(),
  bodyStyles: z.array(z.string().max(40)).max(15).optional(),
  drivetrains: z.array(z.string().max(40)).max(10).optional(),
  powerKwMin: z.number().int().min(0).max(2000).optional(),
  powerKwMax: z.number().int().min(0).max(2000).optional(),
  displacementLMin: z.number().min(0).max(12).optional(),
  displacementLMax: z.number().min(0).max(12).optional(),
  colors: z.array(z.string().max(40)).max(20).optional(),
  cities: z.array(z.string().max(60)).max(30).optional(),
  sellerTypes: z.array(z.enum(['private', 'dealer', 'unknown'])).max(5).optional(),
  hasTaValid: z.boolean().optional(),
  onlyPriceDrops: z.boolean().optional(),
  hasVin: z.boolean().optional(),
  featuresQuery: z.string().max(100).optional(),
  postedWithinDays: z.number().int().min(1).max(365).optional(),
});

export function hasActiveMetricFilters(filters: MarketFilterCriteria): boolean {
  return Boolean(
    (filters.query && filters.query.trim()) ||
      (filters.sources && filters.sources.length > 0) ||
      (filters.makes && filters.makes.length > 0) ||
      (filters.model && filters.model.trim()) ||
      (filters.vehicleSelections && filters.vehicleSelections.length > 0) ||
      filters.priceMin !== undefined ||
      filters.priceMax !== undefined ||
      filters.yearMin !== undefined ||
      filters.yearMax !== undefined ||
      filters.mileageMin !== undefined ||
      filters.mileageMax !== undefined ||
      (filters.engineTypes && filters.engineTypes.length > 0) ||
      (filters.transmissions && filters.transmissions.length > 0) ||
      (filters.bodyStyles && filters.bodyStyles.length > 0) ||
      (filters.drivetrains && filters.drivetrains.length > 0) ||
      filters.powerKwMin !== undefined ||
      filters.powerKwMax !== undefined ||
      filters.displacementLMin !== undefined ||
      filters.displacementLMax !== undefined ||
      (filters.colors && filters.colors.length > 0) ||
      (filters.cities && filters.cities.length > 0) ||
      (filters.sellerTypes && filters.sellerTypes.length > 0) ||
      filters.hasTaValid ||
      filters.onlyPriceDrops ||
      filters.hasVin ||
      (filters.featuresQuery && filters.featuresQuery.trim()) ||
      filters.postedWithinDays !== undefined
  );
}

export function buildMarketFilterConditions(filters: MarketFilterCriteria): SQL[] {
  const conditions: SQL[] = [eq(schema.marketListings.isActive, true)];

  if (filters.query?.trim()) {
    const pattern = `%${filters.query.trim()}%`;
    const match = or(
      ilike(schema.marketListings.title, pattern),
      ilike(schema.marketListings.make, pattern),
      ilike(schema.marketListings.model, pattern),
      ilike(schema.marketListings.description, pattern)
    );
    if (match) conditions.push(match);
  }

  if (filters.sources && filters.sources.length > 0) {
    conditions.push(inArray(schema.marketListings.sourceSlug, filters.sources));
  }

  if (filters.makes && filters.makes.length > 0) {
    conditions.push(inArray(schema.marketListings.make, filters.makes));
  }

  if (filters.model?.trim()) {
    conditions.push(ilike(schema.marketListings.model, `%${filters.model.trim()}%`));
  }

  if (filters.vehicleSelections && filters.vehicleSelections.length > 0) {
    const selectionConditions: SQL[] = [];
    for (const selection of filters.vehicleSelections) {
      const make = selection.make?.trim();
      const model = selection.model?.trim();
      if (!make && !model) continue;
      if (make && model) {
        selectionConditions.push(
          and(
            eq(schema.marketListings.make, make),
            ilike(schema.marketListings.model, `%${model}%`),
          )!,
        );
      } else if (make) {
        selectionConditions.push(eq(schema.marketListings.make, make));
      } else if (model) {
        selectionConditions.push(ilike(schema.marketListings.model, `%${model}%`));
      }
    }
    if (selectionConditions.length > 0) {
      const match = selectionConditions.length === 1
        ? selectionConditions[0]
        : or(...selectionConditions);
      if (match) conditions.push(match);
    }
  }

  if (filters.priceMin !== undefined) {
    conditions.push(gte(schema.marketListings.priceEur, filters.priceMin));
  }
  if (filters.priceMax !== undefined) {
    conditions.push(lte(schema.marketListings.priceEur, filters.priceMax));
  }

  if (filters.yearMin !== undefined) {
    conditions.push(gte(schema.marketListings.year, filters.yearMin));
  }
  if (filters.yearMax !== undefined) {
    conditions.push(lte(schema.marketListings.year, filters.yearMax));
  }

  if (filters.mileageMin !== undefined) {
    conditions.push(gte(schema.marketListings.mileageKm, filters.mileageMin));
  }
  if (filters.mileageMax !== undefined) {
    conditions.push(lte(schema.marketListings.mileageKm, filters.mileageMax));
  }

  if (filters.engineTypes && filters.engineTypes.length > 0) {
    conditions.push(inArray(schema.marketListings.engineType, filters.engineTypes));
  }

  if (filters.transmissions && filters.transmissions.length > 0) {
    conditions.push(inArray(schema.marketListings.transmission, filters.transmissions));
  }

  if (filters.bodyStyles && filters.bodyStyles.length > 0) {
    conditions.push(inArray(schema.marketListings.bodyStyle, filters.bodyStyles));
  }

  if (filters.drivetrains && filters.drivetrains.length > 0) {
    conditions.push(inArray(schema.marketListings.drivetrain, filters.drivetrains));
  }

  if (filters.powerKwMin !== undefined) {
    conditions.push(gte(schema.marketListings.powerKw, filters.powerKwMin));
  }
  if (filters.powerKwMax !== undefined) {
    conditions.push(lte(schema.marketListings.powerKw, filters.powerKwMax));
  }

  if (filters.displacementLMin !== undefined) {
    conditions.push(gte(schema.marketListings.engineDisplacementL, filters.displacementLMin));
  }
  if (filters.displacementLMax !== undefined) {
    conditions.push(lte(schema.marketListings.engineDisplacementL, filters.displacementLMax));
  }

  if (filters.colors && filters.colors.length > 0) {
    conditions.push(inArray(schema.marketListings.color, filters.colors));
  }

  if (filters.cities && filters.cities.length > 0) {
    conditions.push(inArray(schema.marketListings.city, filters.cities));
  }

  if (filters.sellerTypes && filters.sellerTypes.length > 0) {
    conditions.push(inArray(schema.marketListings.sellerType, filters.sellerTypes));
  }

  if (filters.hasTaValid) {
    conditions.push(isNotNull(schema.marketListings.taValidUntil));
  }

  if (filters.onlyPriceDrops) {
    conditions.push(
      and(
        isNotNull(schema.marketListings.previousPriceEur),
        sql`${schema.marketListings.priceEur} < ${schema.marketListings.previousPriceEur}`
      )!
    );
  }

  if (filters.hasVin) {
    conditions.push(isNotNull(schema.marketListings.vin));
  }

  if (filters.featuresQuery?.trim()) {
    const pattern = `%${filters.featuresQuery.trim()}%`;
    conditions.push(
      sql`(${schema.marketListings.categorizedFeatures}::text ILIKE ${pattern} OR ${schema.marketListings.description} ILIKE ${pattern})`
    );
  }

  if (filters.postedWithinDays && filters.postedWithinDays > 0) {
    const cutoff = new Date(Date.now() - filters.postedWithinDays * 86_400_000);
    conditions.push(gte(schema.marketListings.firstSeenAt, cutoff));
  }

  return conditions;
}

export function parseMarketFiltersFromSearchParams(params: URLSearchParams): MarketFilterCriteria {
  const splitList = (key: string): string[] | undefined => {
    const raw = params.get(key);
    if (!raw) return undefined;
    const list = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    return list.length > 0 ? list : undefined;
  };
  const numParam = (key: string): number | undefined => {
    const raw = params.get(key);
    if (!raw) return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  };
  const vehicleSelectionsParam = (): unknown => {
    const raw = params.get('vehicleSelections');
    if (!raw) return undefined;
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : undefined;
    } catch {
      return undefined;
    }
  };

  const candidate = {
    query: params.get('q') || undefined,
    sources: splitList('sources'),
    makes: splitList('makes'),
    model: params.get('model') || undefined,
    vehicleSelections: vehicleSelectionsParam(),
    priceMin: numParam('priceMin'),
    priceMax: numParam('priceMax'),
    yearMin: numParam('yearMin'),
    yearMax: numParam('yearMax'),
    mileageMin: numParam('mileageMin'),
    mileageMax: numParam('mileageMax'),
    engineTypes: splitList('engineTypes') as EngineType[] | undefined,
    transmissions: splitList('transmissions') as TransmissionType[] | undefined,
    bodyStyles: splitList('bodyStyles'),
    drivetrains: splitList('drivetrains'),
    powerKwMin: numParam('powerKwMin'),
    powerKwMax: numParam('powerKwMax'),
    displacementLMin: numParam('displacementLMin'),
    displacementLMax: numParam('displacementLMax'),
    colors: splitList('colors'),
    cities: splitList('cities'),
    sellerTypes: splitList('sellerTypes') as SellerType[] | undefined,
    hasTaValid: params.get('hasTaValid') === 'true' ? true : undefined,
    onlyPriceDrops: params.get('onlyPriceDrops') === 'true' ? true : undefined,
    hasVin: params.get('hasVin') === 'true' ? true : undefined,
    featuresQuery: params.get('featuresQuery') || undefined,
    postedWithinDays: numParam('postedWithinDays'),
  };

  const parsed = marketFilterSchema.safeParse(candidate);
  return parsed.success ? (parsed.data as MarketFilterCriteria) : {};
}

export function mapMarketListingRow(row: {
  id: string;
  sourceSlug: string;
  sourceName?: string | null;
  externalId: string;
  vin: string | null;
  title: string;
  make: string;
  model: string;
  year: number;
  priceEur: number;
  previousPriceEur: number | null;
  engineType: string;
  engineDisplacementL: number | null;
  powerKw: number | null;
  transmission: string;
  drivetrain: string | null;
  bodyStyle: string | null;
  mileageKm: number;
  color: string;
  city: string | null;
  sellerType: SellerType;
  taValidUntil: string | null;
  fuelConsumption: string;
  images: string[];
  categorizedFeatures: { category: string; items: string[] }[];
  description: string;
  sourceUrl: string;
  isActive: boolean;
  firstSeenAt: Date;
  lastSeenAt: Date;
  removedAt?: Date | null;
  userDecision?: VoteDecision | null;
  userVotedAt?: Date | null;
  recommendationReasons?: string[];
  recommendationPosition?: number;
}): MarketListing {
  return {
    id: row.id,
    sourceSlug: row.sourceSlug,
    sourceName: row.sourceName || row.sourceSlug,
    externalId: row.externalId,
    vin: row.vin,
    title: row.title,
    make: row.make,
    model: row.model,
    year: row.year,
    priceEur: row.priceEur,
    previousPriceEur: row.previousPriceEur,
    engineType: row.engineType as EngineType,
    engineDisplacementL: row.engineDisplacementL,
    powerKw: row.powerKw,
    transmission: row.transmission as TransmissionType,
    drivetrain: row.drivetrain,
    bodyStyle: row.bodyStyle,
    mileageKm: row.mileageKm,
    color: row.color,
    city: row.city,
    sellerType: row.sellerType,
    taValidUntil: row.taValidUntil,
    fuelConsumption: row.fuelConsumption,
    images: Array.isArray(row.images) ? row.images : [],
    categorizedFeatures: Array.isArray(row.categorizedFeatures) ? row.categorizedFeatures : [],
    description: row.description,
    sourceUrl: row.sourceUrl,
    isActive: row.isActive,
    firstSeenAt: row.firstSeenAt.toISOString(),
    lastSeenAt: row.lastSeenAt.toISOString(),
    removedAt: row.removedAt ? row.removedAt.toISOString() : null,
    userDecision: row.userDecision ?? null,
    userVotedAt: row.userVotedAt ? row.userVotedAt.toISOString() : null,
    ...(row.recommendationReasons
      ? { recommendationReasons: row.recommendationReasons }
      : {}),
    ...(row.recommendationPosition !== undefined
      ? { recommendationPosition: row.recommendationPosition }
      : {}),
  };
}

export function buildNotInCursorCondition(offset: number): number {
  return Number.isFinite(offset) && offset >= 0 ? Math.min(Math.floor(offset), 50_000) : 0;
}

export function isPriceDropped(priceEur: number, previousPriceEur: number | null): boolean {
  return previousPriceEur !== null && previousPriceEur > 0 && priceEur < previousPriceEur;
}

export type ListingStatsResult = {
  uniqueViews: number;
  totalViews: number;
  likeCount: number;
  wantCount: number;
};

export type PriceHistoryResult = {
  priceEur: number;
  recordedAt: Date;
};

export async function getListingStats(
  db: ReturnType<typeof getDb>,
  marketListingId: string
): Promise<ListingStatsResult> {
  const [uniqueRow] = await db
    .select({ uniqueViews: count(sql`distinct ${schema.listingViews.userId}`) })
    .from(schema.listingViews)
    .where(
      and(
        eq(schema.listingViews.marketListingId, marketListingId),
        isNotNull(schema.listingViews.userId)
      )
    );

  const [totalRow] = await db
    .select({ totalViews: count() })
    .from(schema.listingViews)
    .where(eq(schema.listingViews.marketListingId, marketListingId));

  const [likeRow] = await db
    .select({ likeCount: count() })
    .from(schema.marketVotes)
    .where(
      and(
        eq(schema.marketVotes.marketListingId, marketListingId),
        eq(schema.marketVotes.decision, 'like')
      )
    );

  const [wantRow] = await db
    .select({ wantCount: count() })
    .from(schema.marketVotes)
    .where(
      and(
        eq(schema.marketVotes.marketListingId, marketListingId),
        eq(schema.marketVotes.decision, 'want')
      )
    );

  return {
    uniqueViews: Number(uniqueRow?.uniqueViews ?? 0),
    totalViews: Number(totalRow?.totalViews ?? 0),
    likeCount: Number(likeRow?.likeCount ?? 0),
    wantCount: Number(wantRow?.wantCount ?? 0),
  };
}

export async function getListingPriceHistory(
  db: ReturnType<typeof getDb>,
  marketListingId: string
): Promise<PriceHistoryResult[]> {
  return db
    .select({
      priceEur: schema.listingPriceHistory.priceEur,
      recordedAt: schema.listingPriceHistory.recordedAt,
    })
    .from(schema.listingPriceHistory)
    .where(eq(schema.listingPriceHistory.marketListingId, marketListingId))
    .orderBy(asc(schema.listingPriceHistory.recordedAt));
}

export { lt };
