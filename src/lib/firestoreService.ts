import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import type {
  GroupRole,
  ListingVote,
  ScrapedListingDraft,
  UserPasskey,
  VoteDecision,
} from '../types';
import { db, handleFirestoreError, OperationType } from './firebase';
import { SAMPLE_LISTINGS } from './sampleData';
import { computeUndoVoteDelta, computeVoteDelta, extractInviteCode } from './deckUtils';
import { clampListingPayload } from './listingUtils';

export { clampListingPayload };

function generateSafeId(prefix: string, len = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = prefix;
  for (let i = 0; i < len; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'DD';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// Listing payload sanitization moved to ./listingUtils

export async function syncUserProfile(user: User): Promise<void> {
  const publicPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Driver').slice(0, 120);
  const photoURL = (user.photoURL || '').slice(0, 1000);
  const email = (user.email || 'unknown@drivedeck.app').slice(0, 320);

  try {
    const publicRef = doc(db, 'users', user.uid);
    const publicSnap = await getDoc(publicRef);
    if (!publicSnap.exists()) {
      await setDoc(publicRef, {
        uid: user.uid,
        displayName,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(publicRef, {
        displayName,
        ...(photoURL ? { photoURL } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, publicPath);
  }

  try {
    const privateRef = doc(db, 'users', user.uid, 'private', 'info');
    const privateSnap = await getDoc(privateRef);
    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, privatePath);
  }
}

export async function createGroup(
  user: User,
  rawName: string,
  includeSamples = false
): Promise<{ groupId: string; inviteCode: string }> {
  const name = rawName.trim().slice(0, 80);
  if (!name) throw new Error('Group name is required.');

  const groupId = generateSafeId('grp_');
  const inviteCode = generateInviteCode();
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Driver').slice(0, 120);
  const photoURL = (user.photoURL || '').slice(0, 1000);

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', groupId), {
    name,
    inviteCode,
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'groups', groupId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    ...(photoURL ? { photoURL } : {}),
    role: 'admin',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'invites', inviteCode), {
    code: inviteCode,
    groupId,
    groupName: name,
    createdBy: user.uid,
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'memberships', groupId), {
    groupId,
    groupName: name,
    role: 'admin',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}`);
  }

  if (includeSamples) {
    const sampleBatch = writeBatch(db);
    for (const sample of SAMPLE_LISTINGS) {
      const listingId = generateSafeId('lst_');
      const clamped = clampListingPayload(sample);
      sampleBatch.set(doc(db, 'groups', groupId, 'listings', listingId), {
        groupId,
        ...clamped,
        addedBy: user.uid,
        addedByName: displayName,
        voteScore: 0,
        wantCount: 0,
        likeCount: 0,
        passCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await sampleBatch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}/listings`);
    }
  }

  return { groupId, inviteCode };
}

export async function joinGroupByInviteCode(
  user: User,
  rawInvite: string
): Promise<{ groupId: string; groupName: string }> {
  const code = extractInviteCode(rawInvite);
  if (!code || code.length < 6) {
    throw new Error('Invalid invite code or link.');
  }

  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'invites', code));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `invites/${code}`);
  }

  if (!inviteSnap.exists()) {
    throw new Error('Invite code not found. Ask the group admin for a fresh link or QR code.');
  }

  const inviteData = inviteSnap.data() as {
    groupId: string;
    groupName: string;
    active: boolean;
  };

  if (!inviteData.active) {
    throw new Error('This invite code has been deactivated by a group admin.');
  }

  const existingMembershipSnap = await getDoc(
    doc(db, 'users', user.uid, 'memberships', inviteData.groupId)
  ).catch(() => null);

  if (existingMembershipSnap?.exists()) {
    return { groupId: inviteData.groupId, groupName: inviteData.groupName };
  }

  const displayName = (user.displayName || user.email?.split('@')[0] || 'Driver').slice(0, 120);
  const photoURL = (user.photoURL || '').slice(0, 1000);

  const batch = writeBatch(db);
  batch.set(doc(db, 'groups', inviteData.groupId, 'members', user.uid), {
    uid: user.uid,
    displayName,
    ...(photoURL ? { photoURL } : {}),
    role: 'member',
    inviteCodeUsed: code,
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid, 'memberships', inviteData.groupId), {
    groupId: inviteData.groupId,
    groupName: inviteData.groupName,
    role: 'member',
    joinedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `groups/${inviteData.groupId}/members/${user.uid}`);
  }

  return { groupId: inviteData.groupId, groupName: inviteData.groupName };
}

export async function renameGroup(
  groupId: string,
  newName: string,
  inviteCode: string,
  memberUids: string[]
): Promise<void> {
  const cleanName = newName.trim().slice(0, 80);
  if (!cleanName) throw new Error('Group name cannot be empty.');

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId), {
    name: cleanName,
    updatedAt: serverTimestamp(),
  });

  if (inviteCode) {
    batch.update(doc(db, 'invites', inviteCode), {
      groupName: cleanName,
    });
  }

  for (const uid of memberUids) {
    batch.update(doc(db, 'users', uid, 'memberships', groupId), {
      groupName: cleanName,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
  }
}

export async function regenerateInviteCode(
  groupId: string,
  groupName: string,
  oldInviteCode: string,
  adminUid: string
): Promise<string> {
  const newCode = generateInviteCode();
  const batch = writeBatch(db);

  batch.set(doc(db, 'invites', newCode), {
    code: newCode,
    groupId,
    groupName: groupName.slice(0, 80),
    createdBy: adminUid,
    active: true,
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  if (oldInviteCode) {
    batch.update(doc(db, 'invites', oldInviteCode), {
      active: false,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}`);
  }
  return newCode;
}

export async function setMemberRole(
  groupId: string,
  targetUid: string,
  role: GroupRole
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'members', targetUid), {
    role,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', targetUid, 'memberships', groupId), {
    role,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}/members/${targetUid}`);
  }
}

export async function removeGroupMember(groupId: string, targetUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', groupId, 'members', targetUid));
  batch.delete(doc(db, 'users', targetUid, 'memberships', groupId));

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}/members/${targetUid}`);
  }
}

export async function addListingToGroup(
  groupId: string,
  user: User,
  draft: ScrapedListingDraft
): Promise<string> {
  const listingId = generateSafeId('lst_');
  const clamped = clampListingPayload(draft);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Driver').slice(0, 120);

  try {
    await setDoc(doc(db, 'groups', groupId, 'listings', listingId), {
      groupId,
      ...clamped,
      addedBy: user.uid,
      addedByName: displayName,
      voteScore: 0,
      wantCount: 0,
      likeCount: 0,
      passCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `groups/${groupId}/listings/${listingId}`);
  }

  return listingId;
}

export async function updateListingInGroup(
  groupId: string,
  listingId: string,
  draft: ScrapedListingDraft
): Promise<void> {
  const clamped = clampListingPayload(draft);
  try {
    await updateDoc(doc(db, 'groups', groupId, 'listings', listingId), {
      ...clamped,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `groups/${groupId}/listings/${listingId}`);
  }
}

export async function deleteListingFromGroup(groupId: string, listingId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'groups', groupId, 'listings', listingId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}/listings/${listingId}`);
  }
}

export async function fetchGroupListingsOnce(groupId: string) {
  try {
    const q = query(collection(db, 'groups', groupId, 'listings'), limit(100));
    return await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `groups/${groupId}/listings`);
  }
}

export async function castVote(
  groupId: string,
  listingId: string,
  uid: string,
  decision: VoteDecision,
  previousVote?: ListingVote
): Promise<void> {
  const { newWeight, deltaScore, deltaWant, deltaLike, deltaPass } = computeVoteDelta(
    decision,
    previousVote?.decision
  );

  const voteId = `${listingId}_${uid}`;
  const voteRef = doc(db, 'groups', groupId, 'votes', voteId);
  const listingRef = doc(db, 'groups', groupId, 'listings', listingId);

  const batch = writeBatch(db);
  batch.set(voteRef, {
    uid,
    listingId,
    groupId,
    decision,
    weight: newWeight,
    updatedAt: serverTimestamp(),
  });
  batch.update(listingRef, {
    voteScore: increment(deltaScore),
    wantCount: increment(deltaWant),
    likeCount: increment(deltaLike),
    passCount: increment(deltaPass),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `groups/${groupId}/votes/${voteId}`);
  }
}

export async function undoVote(
  groupId: string,
  listingId: string,
  uid: string,
  previousVote: ListingVote
): Promise<void> {
  const { deltaScore, deltaWant, deltaLike, deltaPass } = computeUndoVoteDelta(
    previousVote.decision
  );

  const voteId = `${listingId}_${uid}`;
  const voteRef = doc(db, 'groups', groupId, 'votes', voteId);
  const listingRef = doc(db, 'groups', groupId, 'listings', listingId);

  const batch = writeBatch(db);
  batch.delete(voteRef);
  batch.update(listingRef, {
    voteScore: increment(deltaScore),
    wantCount: increment(deltaWant),
    likeCount: increment(deltaLike),
    passCount: increment(deltaPass),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `groups/${groupId}/votes/${voteId}`);
  }
}

export async function listUserPasskeys(uid: string): Promise<UserPasskey[]> {
  const path = `users/${uid}/passkeys`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'passkeys'), limit(1)));
    return snap.docs.map((d) => d.data() as UserPasskey);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveUserPasskey(uid: string, passkey: UserPasskey): Promise<void> {
  const credentialId = passkey.credentialId.slice(0, 256);
  const path = `users/${uid}/passkeys/primary`;
  try {
    const existingSnap = await getDocs(query(collection(db, 'users', uid, 'passkeys'), limit(1)));
    if (!existingSnap.empty) {
      throw new Error('Only one passkey is allowed per account. Remove your existing passkey first.');
    }
    await setDoc(doc(db, 'users', uid, 'passkeys', 'primary'), {
      credentialId,
      uid,
      label: passkey.label.trim().slice(0, 80) || 'Account Passkey',
      publicKey: passkey.publicKey.slice(0, 1024),
      counter: Math.max(0, Math.round(passkey.counter)),
      deviceType: passkey.deviceType === 'singleDevice' ? 'singleDevice' : 'multiDevice',
      backedUp: Boolean(passkey.backedUp),
      transports: Array.isArray(passkey.transports)
        ? passkey.transports.map((t) => String(t).slice(0, 32)).slice(0, 10)
        : [],
      createdAt: serverTimestamp(),
      lastUsedAt: serverTimestamp(),
    });
  } catch (err) {
    if (err instanceof Error && err.message.includes('Only one passkey')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePasskeyUsage(
  uid: string,
  credentialId: string,
  newCounter: number,
  backedUp: boolean
): Promise<void> {
  const primaryRef = doc(db, 'users', uid, 'passkeys', 'primary');
  const path = `users/${uid}/passkeys/primary`;
  try {
    const primarySnap = await getDoc(primaryRef);
    const targetRef =
      primarySnap.exists() && primarySnap.data()?.credentialId === credentialId
        ? primaryRef
        : doc(db, 'users', uid, 'passkeys', credentialId);
    await updateDoc(targetRef, {
      counter: Math.max(0, Math.round(newCounter)),
      backedUp: Boolean(backedUp),
      lastUsedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteUserPasskey(uid: string, credentialId: string): Promise<void> {
  const primaryRef = doc(db, 'users', uid, 'passkeys', 'primary');
  const path = `users/${uid}/passkeys/primary`;
  try {
    const primarySnap = await getDoc(primaryRef);
    if (primarySnap.exists() && primarySnap.data()?.credentialId === credentialId) {
      await deleteDoc(primaryRef);
      return;
    }
    await deleteDoc(doc(db, 'users', uid, 'passkeys', credentialId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

