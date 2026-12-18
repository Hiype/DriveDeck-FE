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

export type AppView = 'swipe' | 'listings' | 'profile' | 'about';
