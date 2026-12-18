import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { AnimatePresence, motion } from 'motion/react';
import { Loader2, Plus, QrCode, Users } from 'lucide-react';

import type {
  AppView,
  CarListing,
  GroupDoc,
  GroupMember,
  GroupMembership,
  ListingVote,
  ScrapedListingDraft,
  UserPasskey,
  VoteDecision,
} from './types';
import {
  auth,
  db,
  facebookProvider,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  addListingToGroup,
  castVote,
  createGroup,
  deleteListingFromGroup,
  deleteUserPasskey,
  joinGroupByInviteCode,
  listUserPasskeys,
  regenerateInviteCode,
  removeGroupMember,
  renameGroup,
  setMemberRole,
  syncUserProfile,
  undoVote,
  updateListingInGroup,
} from './lib/firestoreService';
import { applyEditedDraftToListing } from './lib/listingUtils';
import {
  getConnectedProviderIds,
  mapFirebaseAuthErrorKey,
  parseAuthActionParams,
  type ParsedAuthAction,
} from './lib/authUtils';
import {
  hasDismissedPasskeyPrompt,
  isPasskeyLockActive,
  isWebAuthnSupported,
  markPasskeyPromptDismissed,
  registerPasskeyForUser,
  savePasskeyHint,
  setPasskeyLockActive,
  verifyPasskeyForUser,
} from './lib/passkeyClient';
import {
  computeUndoVoteDelta,
  computeVoteDelta,
  extractSharedUrlFromSearch,
  resolveAllowedAppView,
  resolveGroupAdminStatus,
} from './lib/deckUtils';
import { SAMPLE_LISTINGS } from './lib/sampleData';

import { BrandMark } from './components/BrandMark';
import { LandingPreview } from './components/LandingPreview';
import { AuthModal, type AuthModalMode } from './components/AuthModal';
import { EmailVerificationGate } from './components/EmailVerificationGate';
import { EmailActionModal } from './components/EmailActionModal';
import { PasskeyLockScreen } from './components/PasskeyLockScreen';
import { PasskeySetupPromptModal } from './components/PasskeySetupPromptModal';
import { TopBar } from './components/TopBar';
import { MobileTabBar } from './components/MobileTabBar';
import { SwipeDeck } from './components/SwipeDeck';
import { ListingsView } from './components/ListingsView';
import { CarDetailModal } from './components/CarDetailModal';
import { AddListingModal } from './components/AddListingModal';
import { EditListingModal } from './components/EditListingModal';
import {
  CreateGroupModal,
  GroupManagerModal,
  JoinGroupModal,
} from './components/GroupModals';
import { ProfileView } from './components/ProfileView';
import { AboutView } from './components/AboutView';
import { OfflineIndicator } from './components/PWAInstallButton';
import { useI18n } from './i18n';

const INITIAL_AUTOSTART = (() => {
  try {
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  } catch {
    return false;
  }
})();

const INITIAL_AUTOSTART_ROLE: 'admin' | 'member' = (() => {
  try {
    return new URLSearchParams(window.location.search).get('role') === 'member' ? 'member' : 'admin';
  } catch {
    return 'admin';
  }
})();

const INITIAL_AUTOSTART_UNVERIFIED = (() => {
  try {
    return INITIAL_AUTOSTART && new URLSearchParams(window.location.search).get('unverified') === '1';
  } catch {
    return false;
  }
})();

const INITIAL_AUTOSTART_LOCKED = (() => {
  try {
    return INITIAL_AUTOSTART && new URLSearchParams(window.location.search).get('locked') === '1';
  } catch {
    return false;
  }
})();

const INITIAL_AUTOSTART_NOPASSKEY = (() => {
  try {
    return INITIAL_AUTOSTART && new URLSearchParams(window.location.search).get('nopasskey') === '1';
  } catch {
    return false;
  }
})();

export default function App() {
  const { t } = useI18n();
  const [authReady, setAuthReady] = useState(INITIAL_AUTOSTART);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerifiedFlag, setEmailVerifiedFlag] = useState(INITIAL_AUTOSTART ? !INITIAL_AUTOSTART_UNVERIFIED : false);
  const [autostartPreview, setAutostartPreview] = useState(INITIAL_AUTOSTART);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');
  const [pendingAuthAction, setPendingAuthAction] = useState<ParsedAuthAction | null>(() =>
    parseAuthActionParams(window.location.search)
  );
  const [userPasskeys, setUserPasskeys] = useState<UserPasskey[]>(() =>
    INITIAL_AUTOSTART && !INITIAL_AUTOSTART_NOPASSKEY
      ? [
          {
            credentialId: 'preview-passkey-1',
            uid: 'demo-user',
            label: 'Mac Touch ID Passkey',
            publicKey: 'preview',
            counter: 1,
            deviceType: 'multiDevice',
            backedUp: true,
            transports: ['internal'],
          },
        ]
      : []
  );
  const [passkeysLoaded, setPasskeysLoaded] = useState(INITIAL_AUTOSTART);
  const [passkeyPromptDismissed, setPasskeyPromptDismissed] = useState(false);
  const [passkeyLocked, setPasskeyLocked] = useState<boolean>(() =>
    INITIAL_AUTOSTART ? INITIAL_AUTOSTART_LOCKED : isPasskeyLockActive()
  );

  const [memberships, setMemberships] = useState<GroupMembership[]>(() =>
    INITIAL_AUTOSTART
      ? [{ groupId: 'demo-group', groupName: 'Weekend Wagon Hunt', role: INITIAL_AUTOSTART_ROLE }]
      : []
  );
  const [membershipsLoaded, setMembershipsLoaded] = useState(INITIAL_AUTOSTART);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(() => {
    if (INITIAL_AUTOSTART) return 'demo-group';
    try {
      return localStorage.getItem('drivedeck_active_group');
    } catch {
      return null;
    }
  });

  const [activeGroupDoc, setActiveGroupDoc] = useState<GroupDoc | null>(() =>
    INITIAL_AUTOSTART
      ? {
          id: 'demo-group',
          name: 'Weekend Wagon Hunt',
          inviteCode: 'DD84K2MP',
          createdBy: 'demo-user',
        }
      : null
  );
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>(() =>
    INITIAL_AUTOSTART
      ? [{ uid: 'demo-user', displayName: 'Preview Driver', role: INITIAL_AUTOSTART_ROLE }]
      : []
  );
  const [listings, setListings] = useState<CarListing[]>(() =>
    INITIAL_AUTOSTART
      ? SAMPLE_LISTINGS.map((s, idx) => ({
          ...s,
          id: `demo-car-${idx}`,
          groupId: 'demo-group',
          addedBy: 'demo-user',
          addedByName: 'Preview Driver',
          voteScore: idx === 0 ? 4 : idx === 1 ? 2 : 1,
          wantCount: idx === 0 ? 1 : 0,
          likeCount: 1,
          passCount: 0,
        }))
      : []
  );
  const [votes, setVotes] = useState<ListingVote[]>([]);

  const [activeView, setActiveView] = useState<AppView>('swipe');
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);

  const [addListingOpen, setAddListingOpen] = useState(false);
  const [sharedImportUrl, setSharedImportUrl] = useState('');
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [joinGroupOpen, setJoinGroupOpen] = useState(false);
  const [managingGroupId, setManagingGroupId] = useState<string | null>(null);

  const [pendingInvite, setPendingInvite] = useState<string>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('invite') || '';
  });
  const [pendingSharedUrl, setPendingSharedUrl] = useState<string>(() =>
    extractSharedUrlFromSearch(window.location.search)
  );
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  useEffect(() => {
    if (window.location.search) {
      const url = new URL(window.location.href);
      if (
        url.searchParams.has('invite') ||
        url.searchParams.has('shared_url') ||
        url.searchParams.has('shared_text') ||
        url.searchParams.has('oobCode') ||
        url.searchParams.has('mode')
      ) {
        window.history.replaceState({}, '', '/');
      }
    }
  }, []);

  useEffect(() => {
    if (autostartPreview) return;
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setEmailVerifiedFlag(Boolean(nextUser?.emailVerified));
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        setAuthModalOpen(false);
        setPasskeyPromptDismissed(hasDismissedPasskeyPrompt(nextUser.uid));
        try {
          await syncUserProfile(nextUser);
          const keys = await listUserPasskeys(nextUser.uid);
          setUserPasskeys(keys);
          setPasskeysLoaded(true);
          if (keys.length === 0) {
            setPasskeyLockActive(false);
            setPasskeyLocked(false);
          }
        } catch (err) {
          console.error('Profile sync error:', err);
          setPasskeysLoaded(false);
        }
      } else if (!nextUser) {
        setMemberships([]);
        setMembershipsLoaded(false);
        setActiveGroupId(null);
        setListings([]);
        setVotes([]);
        setGroupMembers([]);
        setActiveGroupDoc(null);
        setUserPasskeys([]);
        setPasskeysLoaded(false);
        setPasskeyPromptDismissed(false);
        setPasskeyLockActive(false);
        setPasskeyLocked(false);
        try {
          localStorage.removeItem('drivedeck_active_group');
        } catch {
          // Ignore storage errors
        }
      }
    });
    return unsub;
  }, [autostartPreview]);

  useEffect(() => {
    if (!authReady || !user || !emailVerifiedFlag || autostartPreview) return;
    const path = `users/${user.uid}/memberships`;
    const q = query(collection(db, 'users', user.uid, 'memberships'), limit(50));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as GroupMembership);
        setMemberships(list);
        setMembershipsLoaded(true);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, path)
    );
    return unsub;
  }, [authReady, user, emailVerifiedFlag, autostartPreview]);

  useEffect(() => {
    if (!membershipsLoaded || autostartPreview) return;
    if (memberships.length === 0) {
      if (activeGroupId !== null) {
        setActiveGroupId(null);
      }
      try {
        localStorage.removeItem('drivedeck_active_group');
      } catch {
        // Ignore storage errors
      }
      return;
    }
    const stillExists = memberships.some((m) => m.groupId === activeGroupId);
    const chosen = stillExists && activeGroupId ? activeGroupId : memberships[0].groupId;
    if (chosen !== activeGroupId) {
      setActiveGroupId(chosen);
    }
    try {
      localStorage.setItem('drivedeck_active_group', chosen);
    } catch {
      // Ignore storage errors
    }
  }, [memberships, membershipsLoaded, activeGroupId, autostartPreview]);

  useEffect(() => {
    if (!user || !emailVerifiedFlag || !pendingInvite || autostartPreview) return;
    const code = pendingInvite;
    setPendingInvite('');
    joinGroupByInviteCode(user, code)
      .then(({ groupId, groupName }) => {
        setActiveGroupId(groupId);
        showToast(t('joinedGroup', { name: groupName }));
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : t('couldNotJoinInvite'));
      });
  }, [user, emailVerifiedFlag, pendingInvite, autostartPreview, t, showToast]);

  useEffect(() => {
    if (!user || !emailVerifiedFlag || !activeGroupId || !pendingSharedUrl || autostartPreview) return;
    const urlToImport = pendingSharedUrl;
    setPendingSharedUrl('');
    setSharedImportUrl(urlToImport);
    setAddListingOpen(true);
  }, [user, emailVerifiedFlag, activeGroupId, pendingSharedUrl, autostartPreview]);

  const hasVerifiedActiveMembership = Boolean(
    activeGroupId && memberships.some((m) => m.groupId === activeGroupId)
  );

  useEffect(() => {
    if (autostartPreview) return;
    if (!authReady || !user || !emailVerifiedFlag || !membershipsLoaded || !activeGroupId || !hasVerifiedActiveMembership) {
      setActiveGroupDoc(null);
      setGroupMembers([]);
      setListings([]);
      setVotes([]);
      return;
    }

    let cancelled = false;

    const handleGroupAccessError = (err: unknown, op: OperationType, path: string) => {
      const code = (err as { code?: string })?.code;
      if (code === 'permission-denied') {
        if (cancelled) return;
        cancelled = true;
        try {
          localStorage.removeItem('drivedeck_active_group');
        } catch {
          // Ignore storage errors
        }
        deleteDoc(doc(db, 'users', user.uid, 'memberships', activeGroupId)).catch(() => {});
        setActiveGroupId(null);
        setActiveGroupDoc(null);
        setGroupMembers([]);
        setListings([]);
        setVotes([]);
        showToast(t('groupNoLongerAccessible'));
        return;
      }
      handleFirestoreError(err, op, path);
    };

    const unsubGroup = onSnapshot(
      doc(db, 'groups', activeGroupId),
      (snap) => {
        if (snap.exists()) {
          setActiveGroupDoc({ id: snap.id, ...(snap.data() as Omit<GroupDoc, 'id'>) });
        } else {
          setActiveGroupDoc(null);
        }
      },
      (err) => handleGroupAccessError(err, OperationType.GET, `groups/${activeGroupId}`)
    );

    const unsubMembers = onSnapshot(
      query(collection(db, 'groups', activeGroupId, 'members'), limit(100)),
      (snap) => {
        setGroupMembers(snap.docs.map((d) => d.data() as GroupMember));
      },
      (err) => handleGroupAccessError(err, OperationType.LIST, `groups/${activeGroupId}/members`)
    );

    const unsubListings = onSnapshot(
      query(
        collection(db, 'groups', activeGroupId, 'listings'),
        orderBy('createdAt', 'desc'),
        limit(100)
      ),
      (snap) => {
        setListings(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<CarListing, 'id'>),
          }))
        );
      },
      (err) => handleGroupAccessError(err, OperationType.LIST, `groups/${activeGroupId}/listings`)
    );

    const unsubVotes = onSnapshot(
      query(collection(db, 'groups', activeGroupId, 'votes'), limit(500)),
      (snap) => {
        setVotes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ListingVote, 'id'>),
          }))
        );
      },
      (err) => handleGroupAccessError(err, OperationType.LIST, `groups/${activeGroupId}/votes`)
    );

    return () => {
      cancelled = true;
      unsubGroup();
      unsubMembers();
      unsubListings();
      unsubVotes();
    };
  }, [authReady, user, membershipsLoaded, activeGroupId, hasVerifiedActiveMembership, autostartPreview, t]);

  const effectiveUid = user?.uid || (autostartPreview ? 'demo-user' : '');

  const votesByListing = useMemo(() => {
    const map: Record<string, ListingVote> = {};
    if (!effectiveUid) return map;
    for (const v of votes) {
      if (v.uid === effectiveUid) {
        map[v.listingId] = v;
      }
    }
    return map;
  }, [votes, effectiveUid]);

  const activeMembership = memberships.find((m) => m.groupId === activeGroupId) || null;
  const activeGroupMember = groupMembers.find((m) => m.uid === effectiveUid) || null;
  const isCurrentGroupAdmin = resolveGroupAdminStatus(
    activeGroupMember?.role,
    activeMembership?.role
  );

  useEffect(() => {
    const allowedView = resolveAllowedAppView(activeView, isCurrentGroupAdmin);
    if (allowedView !== activeView) {
      setActiveView(allowedView);
    }
  }, [activeView, isCurrentGroupAdmin]);

  const handleNavigate = (nextView: AppView) => {
    setActiveView(resolveAllowedAppView(nextView, isCurrentGroupAdmin));
  };

  const selectedListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) || null,
    [listings, selectedListingId]
  );

  const editingListing = useMemo(
    () => (isCurrentGroupAdmin ? listings.find((l) => l.id === editingListingId) || null : null),
    [isCurrentGroupAdmin, listings, editingListingId]
  );

  const handleGoogleLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      setAutostartPreview(false);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(t(mapFirebaseAuthErrorKey(err)));
    } finally {
      setSigningIn(false);
    }
  };

  const handleFacebookLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, facebookProvider);
      setAutostartPreview(false);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(t(mapFirebaseAuthErrorKey(err)));
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setAutostartPreview(false);
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(t(mapFirebaseAuthErrorKey(err)));
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignUp = async (displayName: string, email: string, password: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (displayName.trim()) {
        await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 120) });
      }
      await sendEmailVerification(cred.user, { url: window.location.origin });
      setAutostartPreview(false);
      setAuthModalOpen(false);
      showToast(t('verificationEmailSent', { email }));
    } catch (err) {
      setAuthError(t(mapFirebaseAuthErrorKey(err)));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, email, { url: window.location.origin });
      showToast(t('resetEmailSentDesc', { email }));
    } catch (err) {
      const message = t(mapFirebaseAuthErrorKey(err));
      setAuthError(message);
      throw new Error(message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    if (autostartPreview) {
      showToast(t('verificationEmailSent', { email: 'preview@drivedeck.app' }));
      return;
    }
    const current = auth.currentUser;
    if (!current) return;
    try {
      await sendEmailVerification(current, { url: window.location.origin });
    } catch (err) {
      throw new Error(t(mapFirebaseAuthErrorKey(err)));
    }
  };

  const handleCheckEmailVerified = useCallback(async (): Promise<boolean> => {
    if (autostartPreview) {
      setEmailVerifiedFlag(true);
      showToast(t('emailVerifiedSuccess'));
      return true;
    }
    const current = auth.currentUser;
    if (!current) return false;
    await current.reload();
    const refreshed = auth.currentUser;
    if (refreshed?.emailVerified) {
      await refreshed.getIdToken(true);
      setEmailVerifiedFlag(true);
      setUser(refreshed);
      await syncUserProfile(refreshed);
      const keys = await listUserPasskeys(refreshed.uid);
      setUserPasskeys(keys);
      setPasskeysLoaded(true);
      setPasskeyPromptDismissed(hasDismissedPasskeyPrompt(refreshed.uid));
      showToast(t('emailVerifiedSuccess'));
      return true;
    }
    return false;
  }, [autostartPreview, showToast, t]);

  const handleLogout = async () => {
    try {
      localStorage.removeItem('drivedeck_active_group');
    } catch {
      // Ignore storage errors
    }
    setPasskeyLockActive(false);
    setPasskeyLocked(false);
    setActiveGroupId(null);
    if (autostartPreview) {
      setAutostartPreview(false);
      setEmailVerifiedFlag(false);
      setActiveView('swipe');
      return;
    }
    await signOut(auth);
    setActiveView('swipe');
  };

  const handleVote = async (listing: CarListing, decision: VoteDecision) => {
    if (autostartPreview) {
      const prevVote = votesByListing[listing.id];
      const delta = computeVoteDelta(decision, prevVote?.decision);
      setVotes((prev) => {
        const filtered = prev.filter((v) => !(v.listingId === listing.id && v.uid === 'demo-user'));
        return [
          ...filtered,
          {
            id: `${listing.id}_demo-user`,
            uid: 'demo-user',
            listingId: listing.id,
            groupId: listing.groupId,
            decision,
            weight: delta.newWeight,
          },
        ];
      });
      setListings((prev) =>
        prev.map((c) =>
          c.id === listing.id
            ? {
                ...c,
                voteScore: c.voteScore + delta.deltaScore,
                wantCount: c.wantCount + delta.deltaWant,
                likeCount: c.likeCount + delta.deltaLike,
                passCount: c.passCount + delta.deltaPass,
              }
            : c
        )
      );
      return;
    }
    if (!user || !activeGroupId) return;
    await castVote(activeGroupId, listing.id, user.uid, decision, votesByListing[listing.id]);
  };

  const handleUndoVote = async (listing: CarListing) => {
    const prevVote = votesByListing[listing.id];
    if (!prevVote) return;
    if (autostartPreview) {
      const delta = computeUndoVoteDelta(prevVote.decision);
      setVotes((prev) =>
        prev.filter((v) => !(v.listingId === listing.id && v.uid === 'demo-user'))
      );
      setListings((prev) =>
        prev.map((c) =>
          c.id === listing.id
            ? {
                ...c,
                voteScore: Math.max(0, c.voteScore + delta.deltaScore),
                wantCount: Math.max(0, c.wantCount + delta.deltaWant),
                likeCount: Math.max(0, c.likeCount + delta.deltaLike),
                passCount: Math.max(0, c.passCount + delta.deltaPass),
              }
            : c
        )
      );
      return;
    }
    if (!user || !activeGroupId) return;
    await undoVote(activeGroupId, listing.id, user.uid, prevVote);
  };

  const handleSaveListing = async (draft: ScrapedListingDraft) => {
    if (autostartPreview) {
      const newCar: CarListing = {
        ...draft,
        id: `demo-car-${Date.now()}`,
        groupId: activeGroupId || 'demo-group',
        addedBy: 'demo-user',
        addedByName: 'Preview Driver',
        voteScore: 0,
        wantCount: 0,
        likeCount: 0,
        passCount: 0,
      };
      setListings((prev) => [newCar, ...prev]);
      showToast(t('addedToGroup', { title: draft.title }));
      return;
    }
    if (!user || !activeGroupId) return;
    await addListingToGroup(activeGroupId, user, draft);
    showToast(t('addedToGroup', { title: draft.title }));
  };

  const handleUpdateListing = async (listingId: string, updatedDraft: ScrapedListingDraft) => {
    if (!isCurrentGroupAdmin) return;
    if (autostartPreview) {
      setListings((prev) =>
        prev.map((c) => (c.id === listingId ? applyEditedDraftToListing(c, updatedDraft) : c))
      );
      showToast(t('listingUpdated', { title: updatedDraft.title }));
      return;
    }
    if (!activeGroupId) return;
    await updateListingInGroup(activeGroupId, listingId, updatedDraft);
    showToast(t('listingUpdated', { title: updatedDraft.title }));
  };

  const handleDeleteListing = async (listingId: string) => {
    if (autostartPreview) {
      setListings((prev) => prev.filter((c) => c.id !== listingId));
      showToast(t('listingRemoved'));
      return;
    }
    if (!activeGroupId) return;
    await deleteListingFromGroup(activeGroupId, listingId);
    showToast(t('listingRemoved'));
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0D11] flex flex-col items-center justify-center gap-4">
        <BrandMark />
        <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
      </div>
    );
  }

  if (!user && !autostartPreview) {
    return (
      <>
        <LandingPreview
          signingIn={signingIn}
          authError={authError}
          onGoogleLogin={handleGoogleLogin}
          onFacebookLogin={handleFacebookLogin}
          onOpenAuth={(mode) => {
            setAuthError(null);
            setAuthModalMode(mode);
            setAuthModalOpen(true);
          }}
        />
        <AuthModal
          open={authModalOpen}
          initialMode={authModalMode}
          signingIn={signingIn}
          authError={authError}
          onClose={() => setAuthModalOpen(false)}
          onClearError={() => setAuthError(null)}
          onGoogleLogin={handleGoogleLogin}
          onFacebookLogin={handleFacebookLogin}
          onEmailSignIn={handleEmailSignIn}
          onEmailSignUp={handleEmailSignUp}
          onSendPasswordReset={handleSendPasswordReset}
        />
        <EmailActionModal
          action={pendingAuthAction}
          onClose={() => setPendingAuthAction(null)}
          onVerifiedRefresh={async () => {
            await handleCheckEmailVerified();
          }}
          onResetComplete={() => {
            setAuthModalMode('signin');
            setAuthModalOpen(true);
          }}
        />
      </>
    );
  }

  if ((user && !emailVerifiedFlag) || (autostartPreview && !emailVerifiedFlag)) {
    return (
      <>
        <EmailVerificationGate
          email={user?.email || 'preview@drivedeck.app'}
          onResendEmail={handleResendVerificationEmail}
          onCheckVerified={handleCheckEmailVerified}
          onSignOut={handleLogout}
        />
        <EmailActionModal
          action={pendingAuthAction}
          onClose={() => setPendingAuthAction(null)}
          onVerifiedRefresh={async () => {
            await handleCheckEmailVerified();
          }}
          onResetComplete={() => {}}
        />
      </>
    );
  }

  if (passkeyLocked && userPasskeys.length > 0) {
    return (
      <PasskeyLockScreen
        displayName={user?.displayName || 'Preview Driver'}
        email={user?.email || 'preview@drivedeck.app'}
        onUnlockWithPasskey={async () => {
          if (autostartPreview) {
            setPasskeyLocked(false);
            showToast(t('passkeyVerifiedSuccess'));
            return;
          }
          if (!user) return;
          await verifyPasskeyForUser(user, userPasskeys);
          const refreshed = await listUserPasskeys(user.uid);
          setUserPasskeys(refreshed);
          setPasskeyLockActive(false);
          setPasskeyLocked(false);
          showToast(t('passkeyVerifiedSuccess'));
        }}
        onSignOut={handleLogout}
      />
    );
  }

  const hasActiveGroup = membershipsLoaded && memberships.length > 0;
  const connectedProviders = autostartPreview
    ? ['google.com', 'password']
    : getConnectedProviderIds(user?.providerData);

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F4F5F7] flex flex-col overflow-x-clip">
      <TopBar
        memberships={memberships}
        activeGroupId={activeGroupId}
        activeView={activeView}
        listingsCount={listings.length}
        hasActiveGroup={hasActiveGroup}
        isGroupAdmin={isCurrentGroupAdmin}
        onNavigate={handleNavigate}
        onSelectGroup={(id) => {
          setActiveGroupId(id);
          setActiveView('swipe');
        }}
        onEditGroup={(id) => {
          setActiveGroupId(id);
          setManagingGroupId(id);
        }}
        onOpenCreateGroup={() => setCreateGroupOpen(true)}
        onOpenJoinGroup={() => setJoinGroupOpen(true)}
        onOpenAddListing={() => {
          setSharedImportUrl('');
          setAddListingOpen(true);
        }}
      />

      <main className="flex-1 pb-24 md:pb-10">
        {activeView === 'profile' ? (
          <ProfileView
            displayName={user?.displayName || 'Preview Driver'}
            email={user?.email || 'preview@drivedeck.app'}
            photoURL={user?.photoURL}
            emailVerified={emailVerifiedFlag}
            providerIds={connectedProviders}
            passkeys={userPasskeys}
            memberships={memberships}
            onSendPasswordReset={async () => {
              const targetEmail = user?.email || 'preview@drivedeck.app';
              if (autostartPreview) {
                showToast(t('resetEmailSentDesc', { email: targetEmail }));
                return;
              }
              await handleSendPasswordReset(targetEmail);
            }}
            onSendVerificationEmail={handleResendVerificationEmail}
            onRegisterPasskey={async () => {
              if (userPasskeys.length >= 1) {
                throw new Error('Only one passkey is allowed per account. Remove your existing passkey first.');
              }
              if (autostartPreview) {
                const newPk: UserPasskey = {
                  credentialId: `preview-pk-${Date.now()}`,
                  uid: 'demo-user',
                  label: 'Account Passkey',
                  publicKey: 'preview',
                  counter: 0,
                  deviceType: 'multiDevice',
                  backedUp: true,
                  transports: ['internal'],
                };
                setUserPasskeys([newPk]);
                return;
              }
              if (!user) return;
              const created = await registerPasskeyForUser(user, userPasskeys);
              setUserPasskeys([created]);
            }}
            onVerifyPasskey={async () => {
              if (autostartPreview) return;
              if (!user) return;
              await verifyPasskeyForUser(user, userPasskeys);
              const refreshed = await listUserPasskeys(user.uid);
              setUserPasskeys(refreshed);
            }}
            onDeletePasskey={async (credentialId) => {
              if (autostartPreview) {
                setUserPasskeys((prev) => prev.filter((p) => p.credentialId !== credentialId));
                return;
              }
              if (!user) return;
              await deleteUserPasskey(user.uid, credentialId);
              setUserPasskeys([]);
              savePasskeyHint(null);
            }}
            onLockWithPasskey={() => {
              if (userPasskeys.length === 0) return;
              if (!autostartPreview) setPasskeyLockActive(true);
              setPasskeyLocked(true);
            }}
            onLogout={handleLogout}
          />
        ) : activeView === 'about' ? (
          <AboutView />
        ) : !membershipsLoaded ? (
          <div className="py-24 flex items-center justify-center">
            <Loader2 className="w-7 h-7 text-amber-400 animate-spin" />
          </div>
        ) : memberships.length === 0 ? (
          <div className="max-w-lg mx-auto px-5 py-16 text-center space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-[#14171D] border border-white/[0.08] flex items-center justify-center mx-auto text-amber-400">
              <Users className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="font-[var(--font-display)] text-2xl sm:text-3xl font-bold text-[#F4F5F7]">
                {t('startGroupTitle')}
              </h1>
              <p className="text-sm text-[#A1A8B3] leading-relaxed">
                {t('startGroupDesc')}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={() => setCreateGroupOpen(true)}
                className="min-h-[48px] px-6 rounded-xl bg-[#F4F5F7] hover:bg-white text-[#0B0D11] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>{t('createGroup')}</span>
              </button>
              <button
                type="button"
                onClick={() => setJoinGroupOpen(true)}
                className="min-h-[48px] px-6 rounded-xl bg-[#14171D] hover:bg-[#1B1F27] border border-white/[0.08] text-[#F4F5F7] text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <QrCode className="w-4 h-4 text-amber-400" />
                <span>{t('joinViaQr')}</span>
              </button>
            </div>
          </div>
        ) : activeView === 'listings' && isCurrentGroupAdmin ? (
          <ListingsView
            listings={listings}
            votesByListing={votesByListing}
            onSelectListing={(car) => setSelectedListingId(car.id)}
            onOpenAddListing={() => {
              setSharedImportUrl('');
              setAddListingOpen(true);
            }}
          />
        ) : (
          <SwipeDeck
            key={activeGroupId || 'none'}
            listings={listings}
            votesByListing={votesByListing}
            isGroupAdmin={isCurrentGroupAdmin}
            onVote={handleVote}
            onUndoVote={handleUndoVote}
            onOpenDetail={(car) => setSelectedListingId(car.id)}
            onOpenAddListing={() => {
              setSharedImportUrl('');
              setAddListingOpen(true);
            }}
            onGoToListings={() => handleNavigate('listings')}
          />
        )}
      </main>

      {hasActiveGroup && (
        <MobileTabBar
          activeView={activeView}
          listingsCount={listings.length}
          isGroupAdmin={isCurrentGroupAdmin}
          onNavigate={handleNavigate}
        />
      )}

      <CarDetailModal
        listing={selectedListing}
        myVote={selectedListing ? votesByListing[selectedListing.id] : undefined}
        canDelete={
          Boolean(selectedListing) &&
          (isCurrentGroupAdmin || selectedListing?.addedBy === effectiveUid)
        }
        canEdit={Boolean(selectedListing) && isCurrentGroupAdmin}
        disableEscape={Boolean(editingListing)}
        onClose={() => setSelectedListingId(null)}
        onVote={handleVote}
        onEdit={(car) => setEditingListingId(car.id)}
        onDelete={handleDeleteListing}
      />

      <EditListingModal
        listing={editingListing}
        onClose={() => setEditingListingId(null)}
        onSaveEdit={handleUpdateListing}
      />

      <AddListingModal
        open={addListingOpen}
        initialUrl={sharedImportUrl}
        existingListings={listings}
        onClose={() => {
          setAddListingOpen(false);
          setSharedImportUrl('');
        }}
        onSaveListing={handleSaveListing}
        onOpenExistingListing={(car) => {
          setAddListingOpen(false);
          setSharedImportUrl('');
          setSelectedListingId(car.id);
        }}
      />

      <CreateGroupModal
        open={createGroupOpen}
        onClose={() => setCreateGroupOpen(false)}
        onCreate={async (name, includeSamples) => {
          if (autostartPreview || !user) return;
          const { groupId } = await createGroup(user, name, includeSamples);
          setActiveGroupId(groupId);
          setActiveView('swipe');
          showToast(t('createdGroup', { name }));
        }}
      />

      <JoinGroupModal
        open={joinGroupOpen}
        onClose={() => setJoinGroupOpen(false)}
        onJoin={async (inviteInput) => {
          if (autostartPreview || !user) return;
          const { groupId, groupName } = await joinGroupByInviteCode(user, inviteInput);
          setActiveGroupId(groupId);
          setActiveView('swipe');
          showToast(t('joinedGroup', { name: groupName }));
        }}
      />

      <GroupManagerModal
        open={Boolean(
          isCurrentGroupAdmin &&
            managingGroupId &&
            activeGroupDoc &&
            activeGroupDoc.id === managingGroupId
        )}
        group={activeGroupDoc}
        members={groupMembers}
        listings={listings}
        currentUid={effectiveUid}
        onClose={() => setManagingGroupId(null)}
        onRename={async (newName) => {
          if (!activeGroupDoc || autostartPreview) return;
          await renameGroup(
            activeGroupDoc.id,
            newName,
            activeGroupDoc.inviteCode,
            groupMembers.map((m) => m.uid)
          );
          showToast(t('groupNameUpdated'));
        }}
        onRegenerateInvite={async () => {
          if (!activeGroupDoc || !user || autostartPreview) return;
          await regenerateInviteCode(
            activeGroupDoc.id,
            activeGroupDoc.name,
            activeGroupDoc.inviteCode,
            user.uid
          );
          showToast(t('freshInviteGenerated'));
        }}
        onToggleRole={async (member) => {
          if (!activeGroupDoc || autostartPreview) return;
          const nextRole = member.role === 'admin' ? 'member' : 'admin';
          await setMemberRole(activeGroupDoc.id, member.uid, nextRole);
          showToast(
            t('memberRoleUpdated', {
              name: member.displayName,
              role: nextRole === 'admin' ? t('roleAdmin') : t('roleMember'),
            })
          );
        }}
        onRemoveMember={async (memberUid) => {
          if (!activeGroupDoc || autostartPreview) return;
          await removeGroupMember(activeGroupDoc.id, memberUid);
          showToast(t('memberRemoved'));
        }}
        onEditListing={(car) => {
          setManagingGroupId(null);
          setSelectedListingId(car.id);
          setEditingListingId(car.id);
        }}
        onDeleteListing={handleDeleteListing}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            className="fixed bottom-20 md:bottom-5 right-5 z-50 rounded-xl bg-[#F4F5F7] px-4 py-2.5 text-xs font-semibold text-[#0B0D11] shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <EmailActionModal
        action={pendingAuthAction}
        onClose={() => setPendingAuthAction(null)}
        onVerifiedRefresh={async () => {
          await handleCheckEmailVerified();
        }}
        onResetComplete={() => {}}
      />

      <PasskeySetupPromptModal
        open={Boolean(
          !pendingAuthAction &&
            passkeysLoaded &&
            userPasskeys.length === 0 &&
            !passkeyPromptDismissed &&
            (autostartPreview || (Boolean(user) && isWebAuthnSupported()))
        )}
        onAddPasskey={async () => {
          if (userPasskeys.length >= 1) {
            setPasskeyPromptDismissed(true);
            return;
          }
          if (autostartPreview) {
            const newPk: UserPasskey = {
              credentialId: `preview-pk-${Date.now()}`,
              uid: 'demo-user',
              label: 'Account Passkey',
              publicKey: 'preview',
              counter: 0,
              deviceType: 'multiDevice',
              backedUp: true,
              transports: ['internal'],
            };
            setUserPasskeys([newPk]);
            setPasskeyPromptDismissed(true);
            showToast(t('passkeyAddedSuccess'));
            return;
          }
          if (!user) return;
          const created = await registerPasskeyForUser(user, userPasskeys);
          setUserPasskeys([created]);
          markPasskeyPromptDismissed(user.uid);
          setPasskeyPromptDismissed(true);
          showToast(t('passkeyAddedSuccess'));
        }}
        onDismiss={() => {
          if (user) {
            markPasskeyPromptDismissed(user.uid);
          }
          setPasskeyPromptDismissed(true);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
