import type {
  CarListing,
  GroupDoc,
  GroupMember,
  GroupMembership,
  GroupRole,
  ListingVote,
  ScrapedListingDraft,
  SubscriptionSummary,
  UserPasskey,
  UserRole,
  VoteDecision,
} from '../types';

export interface AuthConfigFlags {
  googleEnabled: boolean;
  facebookEnabled: boolean;
  smtpEnabled: boolean;
  autoVerify: boolean;
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerified: boolean;
  role?: UserRole;
}

export interface BootstrapResponse {
  authenticated: boolean;
  user: SessionUser | null;
  providerIds: string[];
  passkeys: UserPasskey[];
  memberships: GroupMembership[];
  subscription?: SubscriptionSummary;
  authConfig: AuthConfigFlags;
}

export interface GroupSnapshotResponse {
  group: GroupDoc;
  members: GroupMember[];
  listings: CarListing[];
  votes: ListingVote[];
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error?: unknown }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

export function fetchAuthConfig(): Promise<AuthConfigFlags> {
  return apiJson<AuthConfigFlags>('/api/auth/config', { method: 'GET' });
}

export function checkEmailHasPasskey(email: string): Promise<{ hasPasskey: boolean }> {
  return apiJson<{ hasPasskey: boolean }>('/api/auth/check-passkey', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function fetchBootstrap(): Promise<BootstrapResponse> {
  return apiJson<BootstrapResponse>('/api/bootstrap', { method: 'GET' });
}

export function fetchMemberships(): Promise<{ memberships: GroupMembership[] }> {
  return apiJson<{ memberships: GroupMembership[] }>('/api/groups', { method: 'GET' });
}

export function createGroupApi(
  name: string,
  includeSamples: boolean
): Promise<{ groupId: string; groupName: string; inviteCode: string }> {
  return apiJson('/api/groups', {
    method: 'POST',
    body: JSON.stringify({ name, includeSamples }),
  });
}

export function joinGroupApi(invite: string): Promise<{ groupId: string; groupName: string }> {
  return apiJson('/api/groups/join', {
    method: 'POST',
    body: JSON.stringify({ invite }),
  });
}

export function fetchGroupSnapshot(groupId: string): Promise<GroupSnapshotResponse> {
  return apiJson<GroupSnapshotResponse>(`/api/groups/${encodeURIComponent(groupId)}`, {
    method: 'GET',
  });
}

export function renameGroupApi(groupId: string, name: string): Promise<{ group: GroupDoc }> {
  return apiJson(`/api/groups/${encodeURIComponent(groupId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export function regenerateInviteApi(groupId: string): Promise<{ inviteCode: string }> {
  return apiJson(`/api/groups/${encodeURIComponent(groupId)}/invite`, {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export function setMemberRoleApi(
  groupId: string,
  uid: string,
  role: GroupRole
): Promise<{ ok: boolean }> {
  return apiJson(
    `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(uid)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }
  );
}

export function removeMemberApi(groupId: string, uid: string): Promise<{ ok: boolean }> {
  return apiJson(
    `/api/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(uid)}`,
    { method: 'DELETE' }
  );
}

export function addListingApi(
  groupId: string,
  draft: ScrapedListingDraft
): Promise<{ listing: CarListing }> {
  return apiJson(`/api/groups/${encodeURIComponent(groupId)}/listings`, {
    method: 'POST',
    body: JSON.stringify(draft),
  });
}

export function updateListingApi(
  groupId: string,
  listingId: string,
  draft: ScrapedListingDraft
): Promise<{ listing: CarListing }> {
  return apiJson(
    `/api/groups/${encodeURIComponent(groupId)}/listings/${encodeURIComponent(listingId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(draft),
    }
  );
}

export function deleteListingApi(groupId: string, listingId: string): Promise<{ ok: boolean }> {
  return apiJson(
    `/api/groups/${encodeURIComponent(groupId)}/listings/${encodeURIComponent(listingId)}`,
    { method: 'DELETE' }
  );
}

export function castVoteApi(
  groupId: string,
  listingId: string,
  decision: VoteDecision
): Promise<{ listing: CarListing; vote: ListingVote }> {
  return apiJson(
    `/api/groups/${encodeURIComponent(groupId)}/listings/${encodeURIComponent(listingId)}/vote`,
    {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }
  );
}

export function undoVoteApi(
  groupId: string,
  listingId: string
): Promise<{ ok: boolean; listing: CarListing | null }> {
  return apiJson(
    `/api/groups/${encodeURIComponent(groupId)}/listings/${encodeURIComponent(listingId)}/vote`,
    { method: 'DELETE' }
  );
}
