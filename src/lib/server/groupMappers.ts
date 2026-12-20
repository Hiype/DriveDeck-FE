import crypto from 'node:crypto';
import type {
  CarListing,
  EngineType,
  GroupDoc,
  GroupMember,
  GroupMembership,
  ListingVote,
  TransmissionType,
} from '@/src/types';
import type { schema } from '@/src/db';

const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
const INVITE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateSafeId(prefix: string, len = 10): string {
  const bytes = crypto.randomBytes(len);
  let out = prefix;
  for (let i = 0; i < len; i++) {
    out += ID_CHARS[bytes[i] % ID_CHARS.length];
  }
  return out;
}

export function generateInviteCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = 'DD';
  for (let i = 0; i < 6; i++) {
    out += INVITE_CHARS[bytes[i] % INVITE_CHARS.length];
  }
  return out;
}

export function mapGroupRow(row: typeof schema.groups.$inferSelect): GroupDoc {
  return {
    id: row.id,
    name: row.name,
    inviteCode: row.inviteCode,
    createdBy: row.createdBy || '',
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

export function mapListingRow(row: typeof schema.listings.$inferSelect): CarListing {
  return {
    id: row.id,
    groupId: row.groupId,
    title: row.title,
    make: row.make,
    model: row.model,
    year: row.year,
    price: row.price,
    currency: row.currency,
    engineType: row.engineType as EngineType,
    transmission: row.transmission as TransmissionType,
    mileageKm: row.mileageKm,
    color: row.color,
    fuelConsumption: row.fuelConsumption,
    description: row.description,
    images: Array.isArray(row.images) ? row.images : [],
    categorizedFeatures: Array.isArray(row.categorizedFeatures) ? row.categorizedFeatures : [],
    sourceUrl: row.sourceUrl,
    sourceMarketListingId: row.sourceMarketListingId ?? null,
    isActive: row.isActive,
    removedAt: row.removedAt?.toISOString?.() ?? null,
    addedBy: row.addedBy || '',
    addedByName: row.addedByName,
    voteScore: row.voteScore,
    wantCount: row.wantCount,
    likeCount: row.likeCount,
    passCount: row.passCount,
    createdAt: row.createdAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

export function mapVoteRow(row: typeof schema.votes.$inferSelect): ListingVote {
  return {
    id: `${row.listingId}_${row.userId}`,
    uid: row.userId,
    listingId: row.listingId,
    groupId: row.groupId,
    decision: row.decision,
    weight: row.weight,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

export function mapMemberRow(row: {
  userId: string;
  name: string;
  image: string | null;
  role: 'admin' | 'member';
  inviteCodeUsed: string | null;
  joinedAt: Date;
  updatedAt: Date;
}): GroupMember {
  return {
    uid: row.userId,
    displayName: row.name,
    photoURL: row.image || undefined,
    role: row.role,
    inviteCodeUsed: row.inviteCodeUsed || undefined,
    joinedAt: row.joinedAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

export function mapMembershipRow(row: {
  groupId: string;
  groupName: string;
  role: 'admin' | 'member';
  joinedAt: Date;
  updatedAt: Date;
}): GroupMembership {
  return {
    groupId: row.groupId,
    groupName: row.groupName,
    role: row.role,
    joinedAt: row.joinedAt?.toISOString?.() ?? null,
    updatedAt: row.updatedAt?.toISOString?.() ?? null,
  };
}

export function normalizeProviderId(rawProviderId: string): string {
  switch (rawProviderId) {
    case 'credential':
      return 'password';
    case 'google':
      return 'google.com';
    case 'facebook':
      return 'facebook.com';
    default:
      return rawProviderId;
  }
}
