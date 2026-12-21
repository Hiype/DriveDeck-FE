'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  SubscriptionSummary,
  UserPasskey,
  VoteDecision,
} from '../types';
import { authClient } from '../lib/auth-client';
import {
  addListingApi,
  ApiError,
  castVoteApi,
  createGroupApi,
  deleteListingApi,
  fetchAuthConfig,
  fetchBootstrap,
  fetchGroupSnapshot,
  joinGroupApi,
  regenerateInviteApi,
  removeMemberApi,
  renameGroupApi,
  setMemberRoleApi,
  undoVoteApi,
  updateListingApi,
  type AuthConfigFlags,
  type SessionUser,
} from '../lib/apiClient';
import {
  getConnectedProviderIds,
  mapAuthErrorKey,
  parseAuthActionParams,
  type ParsedAuthAction,
} from '../lib/authUtils';
import {
  deletePasskeyWithBetterAuth,
  hasDismissedPasskeyPrompt,
  isPasskeyLockActive,
  isWebAuthnSupported,
  markPasskeyPromptDismissed,
  registerPasskeyWithBetterAuth,
  setPasskeyLockActive,
  signInWithPasskeyBetterAuth,
} from '../lib/passkeyClient';
import {
  computeUndoVoteDelta,
  computeVoteDelta,
  extractSharedUrlFromSearch,
  findLastGroupSwipeHistoryEntry,
  getGroupSwipeHistoryIds,
  resolveAllowedAppView,
  resolveGroupAdminStatus,
  type GroupSwipeHistoryEntry,
  type SortOption,
  type VoteFilterOption,
} from '../lib/deckUtils';
import { trackEvent, trackPageView } from '../lib/analytics';
import {
  DEFAULT_APP_PREFERENCES,
  readBrowserAppPreferences,
  writeBrowserAppPreferences,
  type AppPreferences,
} from '../lib/appPreferences';

import { BrandMark } from './BrandMark';
import { LandingPreview } from './LandingPreview';
import { AuthModal, type AuthModalMode } from './AuthModal';
import { EmailVerificationGate } from './EmailVerificationGate';
import { EmailActionModal } from './EmailActionModal';
import { PasskeyLockScreen } from './PasskeyLockScreen';
import { PasskeySetupPromptModal } from './PasskeySetupPromptModal';
import { TopBar } from './TopBar';
import { MobileTabBar } from './MobileTabBar';
import { SwipeDeck } from './SwipeDeck';
import { ListingsView } from './ListingsView';
import { CarDetailModal } from './CarDetailModal';
import { AddListingModal } from './AddListingModal';
import { EditListingModal } from './EditListingModal';
import {
  CreateGroupModal,
  GroupManagerModal,
  JoinGroupModal,
} from './GroupModals';
import { ProfileView } from './ProfileView';
import { AboutView } from './AboutView';
import { AllCarsView } from './AllCarsView';
import { AdminPanelView } from './AdminPanelView';
import { OfflineIndicator } from './PWAInstallButton';
import { useI18n } from '../i18n';

export function DriveDeckApp() {
  const { t, setLang } = useI18n();
  const [hydrated, setHydrated] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [providerIds, setProviderIds] = useState<string[]>([]);
  const [authConfig, setAuthConfig] = useState<AuthConfigFlags>({
    googleEnabled: false,
    facebookEnabled: false,
    smtpEnabled: false,
    autoVerify: false,
  });
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('signin');
  const [pendingAuthAction, setPendingAuthAction] = useState<ParsedAuthAction | null>(null);
  const [userPasskeys, setUserPasskeys] = useState<UserPasskey[]>([]);
  const [passkeysLoaded, setPasskeysLoaded] = useState(false);
  const [passkeyPromptDismissed, setPasskeyPromptDismissed] = useState(false);
  const [passkeyLocked, setPasskeyLocked] = useState(false);

  const [memberships, setMemberships] = useState<GroupMembership[]>([]);
  const [membershipsLoaded, setMembershipsLoaded] = useState(false);
  const [subscription, setSubscription] = useState<SubscriptionSummary | null>(null);
  const [activeGroupId, setActiveGroupId] = useState<string | null>(null);
  const [activeGroupDoc, setActiveGroupDoc] = useState<GroupDoc | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [listings, setListings] = useState<CarListing[]>([]);
  const [votes, setVotes] = useState<ListingVote[]>([]);
  const [groupSwipeHistory, setGroupSwipeHistory] = useState<GroupSwipeHistoryEntry[]>([]);
  const [listingsSearchQuery, setListingsSearchQuery] = useState('');
  const [listingsVoteFilter, setListingsVoteFilter] = useState<VoteFilterOption>('all');
  const [listingsSort, setListingsSort] = useState<SortOption>('votes');
  const [appPreferences, setAppPreferences] = useState(DEFAULT_APP_PREFERENCES);

  const [activeView, setActiveView] = useState<AppView>('swipe');
  const [selectedListingId, setSelectedListingId] = useState<string | null>(null);
  const [editingListingId, setEditingListingId] = useState<string | null>(null);

  const [addListingOpen, setAddListingOpen] = useState(false);
  const [sharedImportUrl, setSharedImportUrl] = useState('');
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [joinGroupOpen, setJoinGroupOpen] = useState(false);
  const [managingGroupId, setManagingGroupId] = useState<string | null>(null);

  const [pendingInvite, setPendingInvite] = useState('');
  const [pendingSharedUrl, setPendingSharedUrl] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const refreshTimerRef = useRef<number | null>(null);
  const nextGroupSwipeHistoryIdRef = useRef(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  const updateAppPreferences = (changes: Partial<AppPreferences>) => {
    if (changes.appLockEnabled !== undefined) {
      setPasskeyLockActive(changes.appLockEnabled);
    }
    setAppPreferences((current) => ({ ...current, ...changes }));
  };

  const resetAppPreferences = () => {
    setAppPreferences({ ...DEFAULT_APP_PREFERENCES });
    setPasskeyLockActive(false);
    setPasskeyLocked(false);
    setActiveView('swipe');
    setActiveGroupId(null);
    setLang('en');
    try {
      localStorage.removeItem('drivedeck_active_group');
    } catch {
      // Ignore storage errors
    }
  };

  const clearSignedInState = useCallback(() => {
    setUser(null);
    setProviderIds([]);
    setMemberships([]);
    setMembershipsLoaded(false);
    setSubscription(null);
    setActiveGroupId(null);
    setListings([]);
    setVotes([]);
    setGroupSwipeHistory([]);
    setListingsSearchQuery('');
    setListingsVoteFilter('all');
    setListingsSort('votes');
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
  }, []);

  const loadBootstrap = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const data = await fetchBootstrap();
      setAuthConfig(data.authConfig);
      if (!data.authenticated || !data.user) {
        clearSignedInState();
        return null;
      }
      setUser(data.user);
      setProviderIds(data.providerIds);
      setUserPasskeys(data.passkeys);
      setPasskeysLoaded(true);
      setMemberships(data.memberships);
      setMembershipsLoaded(true);
      setSubscription(data.subscription ?? null);
      setPasskeyPromptDismissed(hasDismissedPasskeyPrompt(data.user.id));
      if (data.passkeys.length === 0) {
        setPasskeyLockActive(false);
        setPasskeyLocked(false);
        setAppPreferences((current) =>
          current.appLockEnabled ? { ...current, appLockEnabled: false } : current
        );
      }
      return data.user;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        clearSignedInState();
        return null;
      }
      console.error('Failed to bootstrap session:', err);
      return null;
    }
  }, [clearSignedInState]);

  const loadGroupState = useCallback(
    async (groupId: string) => {
      try {
        const snapshot = await fetchGroupSnapshot(groupId);
        setActiveGroupDoc(snapshot.group);
        setGroupMembers(snapshot.members);
        setListings(snapshot.listings);
        setVotes(snapshot.votes);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
          try {
            localStorage.removeItem('drivedeck_active_group');
          } catch {
            // Ignore storage errors
          }
          setActiveGroupId(null);
          setActiveGroupDoc(null);
          setGroupMembers([]);
          setListings([]);
          setVotes([]);
          await loadBootstrap();
          showToast(t('groupNoLongerAccessible'));
          return;
        }
        console.error('Failed to load group state:', err);
      }
    },
    [loadBootstrap, showToast, t]
  );

  // Read browser URL params and localStorage after hydration to keep SSR deterministic
  useEffect(() => {
    const search = window.location.search;
    const params = new URLSearchParams(search);
    const storedPreferences = readBrowserAppPreferences();
    setAppPreferences(storedPreferences);

    setPendingAuthAction(parseAuthActionParams(search));
    setPendingInvite(params.get('invite') || '');
    setPendingSharedUrl(extractSharedUrlFromSearch(search));
    setPasskeyLocked(storedPreferences.appLockEnabled || isPasskeyLockActive());

    try {
      setActiveGroupId(localStorage.getItem('drivedeck_active_group'));
    } catch {
      setActiveGroupId(null);
    }

    const requestedView = params.get('view');
    if (requestedView === 'all-cars' || requestedView === 'profile' || requestedView === 'about') {
      setActiveView(requestedView);
    } else if (storedPreferences.allCarsSelected) {
      setActiveView('all-cars');
    }
    if (params.get('checkout') === 'success') {
      showToast('Subscription confirmed. Welcome to All cars!');
      trackEvent('purchase', { currency: 'EUR' });
    }

    if (
      params.has('invite') ||
      params.has('shared_url') ||
      params.has('shared_text') ||
      params.has('oobCode') ||
      params.has('token') ||
      params.has('mode') ||
      params.has('view') ||
      params.has('checkout')
    ) {
      window.history.replaceState({}, '', '/');
    }

    setHydrated(true);
  }, [showToast]);

  useEffect(() => {
    if (!hydrated) return;
    writeBrowserAppPreferences(appPreferences);
  }, [appPreferences, hydrated]);

  useEffect(() => {
    if (user && passkeysLoaded && userPasskeys.length > 0 && appPreferences.appLockEnabled) {
      setPasskeyLockActive(true);
    }
  }, [appPreferences.appLockEnabled, passkeysLoaded, user, userPasskeys.length]);

  useEffect(() => {
    if (!hydrated) return;
    const allCarsSelected =
      activeView === 'all-cars'
        ? true
        : activeView === 'swipe' || activeView === 'listings'
          ? false
          : null;
    if (allCarsSelected === null) return;
    setAppPreferences((current) =>
      current.allCarsSelected === allCarsSelected
        ? current
        : { ...current, allCarsSelected }
    );
  }, [activeView, hydrated]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.themeMode = appPreferences.themeMode;
    root.style.setProperty('--accent-light', appPreferences.lightAccentHex);
    root.style.setProperty('--accent-dark', appPreferences.darkAccentHex);

    const mediaQuery = window.matchMedia('(prefers-color-scheme: light)');
    const updateTheme = () => {
      const isLight =
        appPreferences.themeMode === 'light' ||
        (appPreferences.themeMode === 'system' && mediaQuery.matches);
      root.dataset.theme = isLight ? 'light' : 'dark';
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', isLight ? '#F5F5F3' : '#0A0A0B');
    };
    updateTheme();
    mediaQuery.addEventListener('change', updateTheme);
    return () => mediaQuery.removeEventListener('change', updateTheme);
  }, [appPreferences.darkAccentHex, appPreferences.lightAccentHex, appPreferences.themeMode]);

  // Load auth provider flags and active session once hydrated
  useEffect(() => {
    if (!hydrated) return;
    let active = true;

    (async () => {
      const [cfgResult] = await Promise.allSettled([
        fetchAuthConfig(),
        loadBootstrap(),
      ]);
      if (active && cfgResult.status === 'fulfilled') {
        setAuthConfig(cfgResult.value);
      }
      if (active) setAuthReady(true);
    })();

    return () => {
      active = false;
    };
  }, [hydrated, loadBootstrap]);

  // Select active group when memberships change
  useEffect(() => {
    if (!membershipsLoaded) return;
    if (memberships.length === 0) {
      if (activeGroupId !== null) setActiveGroupId(null);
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
  }, [memberships, membershipsLoaded, activeGroupId]);

  // Join pending invite link once signed in & verified
  useEffect(() => {
    if (!user || !user.emailVerified || !pendingInvite) return;
    const code = pendingInvite;
    setPendingInvite('');
    joinGroupApi(code)
      .then(async ({ groupId, groupName }) => {
        await loadBootstrap();
        setActiveGroupId(groupId);
        showToast(t('joinedGroup', { name: groupName }));
      })
      .catch((err) => {
        showToast(err instanceof Error ? err.message : t('couldNotJoinInvite'));
      });
  }, [user, pendingInvite, loadBootstrap, t, showToast]);

  // Open add listing modal for Web Share Target imports
  useEffect(() => {
    if (!user || !user.emailVerified || !activeGroupId || !pendingSharedUrl) return;
    const urlToImport = pendingSharedUrl;
    setPendingSharedUrl('');
    setSharedImportUrl(urlToImport);
    setAddListingOpen(true);
  }, [user, activeGroupId, pendingSharedUrl]);

  const hasVerifiedActiveMembership = Boolean(
    activeGroupId && memberships.some((m) => m.groupId === activeGroupId)
  );

  // Load group snapshot and subscribe to PostgreSQL LISTEN/NOTIFY via SSE
  useEffect(() => {
    if (!hydrated || !authReady || !user || !user.emailVerified || !membershipsLoaded || !activeGroupId || !hasVerifiedActiveMembership) {
      setActiveGroupDoc(null);
      setGroupMembers([]);
      setListings([]);
      setVotes([]);
      return;
    }

    let closed = false;
    void loadGroupState(activeGroupId);

    const scheduleRefresh = () => {
      if (closed || refreshTimerRef.current !== null) return;
      refreshTimerRef.current = window.setTimeout(() => {
        refreshTimerRef.current = null;
        if (!closed) {
          void loadGroupState(activeGroupId);
        }
      }, 150);
    };

    let source: EventSource | null = null;
    const connectStream = () => {
      if (closed) return;
      if (source && source.readyState !== EventSource.CLOSED) return;
      try {
        source?.close();
        source = new EventSource(`/api/groups/${encodeURIComponent(activeGroupId)}/stream`, {
          withCredentials: true,
        });
        source.addEventListener('update', () => {
          scheduleRefresh();
        });
        source.addEventListener('connected', () => {
          scheduleRefresh();
        });
      } catch {
        // Fallback safely if EventSource unavailable
      }
    };

    connectStream();

    // iOS/iPadOS Safari pauses EventSource when backgrounded or restored from bfcache
    const handleResume = () => {
      if (closed || document.visibilityState === 'hidden') return;
      scheduleRefresh();
      connectStream();
    };

    document.addEventListener('visibilitychange', handleResume);
    window.addEventListener('pageshow', handleResume);

    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', handleResume);
      window.removeEventListener('pageshow', handleResume);
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
        refreshTimerRef.current = null;
      }
      source?.close();
    };
  }, [hydrated, authReady, user, membershipsLoaded, activeGroupId, hasVerifiedActiveMembership, loadGroupState]);

  const effectiveUid = user?.id || '';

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

  const isSiteAdmin = user?.role === 'admin';

  useEffect(() => {
    const allowedView = resolveAllowedAppView(activeView, isCurrentGroupAdmin, isSiteAdmin);
    if (allowedView !== activeView) {
      setActiveView(allowedView);
    }
  }, [activeView, isCurrentGroupAdmin, isSiteAdmin]);

  const handleNavigate = (nextView: AppView) => {
    setActiveView(resolveAllowedAppView(nextView, isCurrentGroupAdmin, isSiteAdmin));
  };

  useEffect(() => {
    if (!authReady) return;
    trackPageView(`/${activeView}`, `DriveDeck · ${activeView}`);
  }, [activeView, authReady]);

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
      const res = await authClient.signIn.social({
        provider: 'google',
        callbackURL: '/',
      });
      if (res?.error) throw res.error;
    } catch (err) {
      setAuthError(t(mapAuthErrorKey(err)));
      setSigningIn(false);
    }
  };

  const handleFacebookLogin = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await authClient.signIn.social({
        provider: 'facebook',
        callbackURL: '/',
      });
      if (res?.error) throw res.error;
    } catch (err) {
      setAuthError(t(mapAuthErrorKey(err)));
      setSigningIn(false);
    }
  };

  const handlePasskeySignIn = async (): Promise<boolean> => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPasskeyBetterAuth();
      await loadBootstrap();
      setAuthModalOpen(false);
      return true;
    } catch {
      return false;
    } finally {
      setSigningIn(false);
    }
  };

  const handlePasskeyAutofillSuccess = useCallback(async () => {
    await loadBootstrap();
    setAuthModalOpen(false);
  }, [loadBootstrap]);

  const handleEmailSignIn = async (email: string, password: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await authClient.signIn.email({ email, password });
      if (res.error) throw res.error;
      await loadBootstrap();
      setAuthModalOpen(false);
    } catch (err) {
      setAuthError(t(mapAuthErrorKey(err)));
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSignUp = async (displayName: string, email: string, password: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await authClient.signUp.email({
        name: displayName.trim().slice(0, 120),
        email,
        password,
        callbackURL: '/',
      });
      if (res.error) throw res.error;
      const loaded = await loadBootstrap();
      setAuthModalOpen(false);
      if (loaded && !loaded.emailVerified) {
        showToast(t('verificationEmailSent', { email }));
      }
    } catch (err) {
      setAuthError(t(mapAuthErrorKey(err)));
    } finally {
      setSigningIn(false);
    }
  };

  const handleSendPasswordReset = async (email: string) => {
    setSigningIn(true);
    setAuthError(null);
    try {
      const res = await authClient.requestPasswordReset({
        email,
        redirectTo: `${window.location.origin}/?mode=resetPassword`,
      });
      if (res.error) throw res.error;
      showToast(t('resetEmailSentDesc', { email }));
    } catch (err) {
      const message = t(mapAuthErrorKey(err));
      setAuthError(message);
      throw new Error(message);
    } finally {
      setSigningIn(false);
    }
  };

  const handleResendVerificationEmail = async () => {
    if (!user?.email) return;
    const res = await authClient.sendVerificationEmail({
      email: user.email,
      callbackURL: '/',
    });
    if (res.error) {
      throw new Error(t(mapAuthErrorKey(res.error)));
    }
  };

  const handleCheckEmailVerified = useCallback(async (): Promise<boolean> => {
    const refreshed = await loadBootstrap();
    if (refreshed?.emailVerified) {
      showToast(t('emailVerifiedSuccess'));
      return true;
    }
    return false;
  }, [loadBootstrap, showToast, t]);

  const handleLogout = async () => {
    try {
      await authClient.signOut({});
    } finally {
      clearSignedInState();
      setActiveView('swipe');
    }
  };

  const handleVote = async (listing: CarListing, decision: VoteDecision) => {
    if (!user || !activeGroupId) return;
    const prevListings = listings;
    const prevVotes = votes;
    const prevVote = votesByListing[listing.id];
    const delta = computeVoteDelta(decision, prevVote?.decision);
    const historyEntry: GroupSwipeHistoryEntry = {
      id: ++nextGroupSwipeHistoryIdRef.current,
      groupId: activeGroupId,
      listingId: listing.id,
    };
    trackEvent('car_vote', { decision, context: 'group' });

    // Optimistic update with automatic rollback on failure
    setGroupSwipeHistory((current) => [...current, historyEntry]);
    setVotes((current) => {
      const filtered = current.filter(
        (v) => !(v.listingId === listing.id && v.uid === user.id)
      );
      return [
        ...filtered,
        {
          id: `${listing.id}_${user.id}`,
          uid: user.id,
          listingId: listing.id,
          groupId: activeGroupId,
          decision,
          weight: delta.newWeight,
        },
      ];
    });
    setListings((current) =>
      current.map((c) =>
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

    try {
      const saved = await castVoteApi(activeGroupId, listing.id, decision);
      setListings((current) =>
        current.map((c) => (c.id === saved.listing.id ? saved.listing : c))
      );
      setVotes((current) => {
        const filtered = current.filter(
          (v) => !(v.listingId === saved.vote.listingId && v.uid === saved.vote.uid)
        );
        return [...filtered, saved.vote];
      });
    } catch (err) {
      setListings(prevListings);
      setVotes(prevVotes);
      setGroupSwipeHistory((current) => current.filter((entry) => entry.id !== historyEntry.id));
      showToast(err instanceof Error ? err.message : t('errAuthGeneric'));
    }
  };

  const handleUndoVote = async (listing: CarListing) => {
    if (!user || !activeGroupId) return;
    const prevVote = votesByListing[listing.id];
    if (!prevVote) return;
    const historyEntry = findLastGroupSwipeHistoryEntry(
      groupSwipeHistory,
      activeGroupId,
      listing.id
    );

    const prevListings = listings;
    const prevVotes = votes;
    const delta = computeUndoVoteDelta(prevVote.decision);

    setVotes((current) =>
      current.filter((v) => !(v.listingId === listing.id && v.uid === user.id))
    );
    if (historyEntry) {
      setGroupSwipeHistory((current) => current.filter((entry) => entry.id !== historyEntry.id));
    }
    setListings((current) =>
      current.map((c) =>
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

    try {
      const res = await undoVoteApi(activeGroupId, listing.id);
      if (res.listing) {
        setListings((current) =>
          current.map((c) => (c.id === res.listing!.id ? res.listing! : c))
        );
      }
    } catch (err) {
      setListings(prevListings);
      setVotes(prevVotes);
      if (historyEntry) {
        setGroupSwipeHistory((current) =>
          current.some((entry) => entry.id === historyEntry.id)
            ? current
            : [...current, historyEntry]
        );
      }
      showToast(err instanceof Error ? err.message : t('errAuthGeneric'));
    }
  };

  const handleSaveListing = async (draft: ScrapedListingDraft) => {
    if (!user || !activeGroupId) return;
    const { listing } = await addListingApi(activeGroupId, draft);
    setListings((prev) => (prev.some((c) => c.id === listing.id) ? prev : [listing, ...prev]));
    showToast(t('addedToGroup', { title: draft.title }));
  };

  const handleUpdateListing = async (listingId: string, updatedDraft: ScrapedListingDraft) => {
    if (!isCurrentGroupAdmin || !activeGroupId) return;
    const { listing } = await updateListingApi(activeGroupId, listingId, updatedDraft);
    setListings((prev) => prev.map((c) => (c.id === listing.id ? listing : c)));
    showToast(t('listingUpdated', { title: updatedDraft.title }));
  };

  const handleDeleteListing = async (listingId: string) => {
    if (!activeGroupId) return;
    await deleteListingApi(activeGroupId, listingId);
    setListings((prev) => prev.filter((c) => c.id !== listingId));
    setGroupSwipeHistory((current) =>
      current.filter((entry) => entry.listingId !== listingId)
    );
    showToast(t('listingRemoved'));
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#0B0D11] flex flex-col items-center justify-center gap-4">
        <BrandMark />
        <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LandingPreview
          signingIn={signingIn}
          authError={authError}
          googleEnabled={authConfig.googleEnabled}
          facebookEnabled={authConfig.facebookEnabled}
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
          googleEnabled={authConfig.googleEnabled}
          facebookEnabled={authConfig.facebookEnabled}
          onClose={() => setAuthModalOpen(false)}
          onClearError={() => setAuthError(null)}
          onGoogleLogin={handleGoogleLogin}
          onFacebookLogin={handleFacebookLogin}
          onPasskeySignIn={handlePasskeySignIn}
          onPasskeyAutofillSuccess={handlePasskeyAutofillSuccess}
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

  if (!user.emailVerified) {
    return (
      <>
        <EmailVerificationGate
          email={user.email}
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
        displayName={user.name}
        email={user.email}
        onUnlockWithPasskey={async () => {
          await signInWithPasskeyBetterAuth();
          await loadBootstrap();
          setPasskeyLockActive(appPreferences.appLockEnabled);
          setPasskeyLocked(false);
          showToast(t('passkeyVerifiedSuccess'));
        }}
        onSignOut={handleLogout}
      />
    );
  }

  const hasActiveGroup = membershipsLoaded && memberships.length > 0;
  const connectedProviders = getConnectedProviderIds(providerIds);

  return (
    <div className="min-h-dvh bg-[#0B0D11] text-[#F4F5F7] flex flex-col overflow-x-clip">
      <TopBar
        memberships={memberships}
        activeGroupId={activeGroupId}
        activeView={activeView}
        listingsCount={listings.length}
        hasActiveGroup={hasActiveGroup}
        isGroupAdmin={isCurrentGroupAdmin}
        isSiteAdmin={isSiteAdmin}
        subscriptionTier={subscription?.effectiveTier ?? 'free'}
        paywallEnabled={subscription?.paywallEnabled ?? false}
        countryCode={appPreferences.countryCode}
        onNavigate={handleNavigate}
        onSelectGroup={(id) => {
          setActiveGroupId(id);
          setActiveView('swipe');
        }}
        onSelectAllCars={() => setActiveView('all-cars')}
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
        {activeView === 'all-cars' ? (
          <AllCarsView
            subscription={subscription}
            memberships={memberships}
            onNotify={showToast}
            onGroupListingAdded={(groupId) => {
              if (groupId === activeGroupId) {
                void loadGroupState(groupId);
              }
            }}
          />
        ) : activeView === 'admin' && isSiteAdmin ? (
          <AdminPanelView onNotify={showToast} />
        ) : activeView === 'profile' ? (
          <ProfileView
            displayName={user.name}
            email={user.email}
            photoURL={user.image}
            emailVerified={user.emailVerified}
            providerIds={connectedProviders}
            passkeys={userPasskeys}
            memberships={memberships}
            subscription={subscription}
            isSiteAdmin={isSiteAdmin}
            appPreferences={appPreferences}
            onUpdateAppPreferences={updateAppPreferences}
            onResetAppPreferences={resetAppPreferences}
            onOpenAllCars={() => setActiveView('all-cars')}
            onOpenAdmin={() => setActiveView('admin')}
            onSendPasswordReset={async () => {
              await handleSendPasswordReset(user.email);
            }}
            onSendVerificationEmail={handleResendVerificationEmail}
            onRegisterPasskey={async () => {
              await registerPasskeyWithBetterAuth(userPasskeys);
              await loadBootstrap();
            }}
            onVerifyPasskey={async () => {
              await signInWithPasskeyBetterAuth();
              await loadBootstrap();
            }}
            onDeletePasskey={async (credentialId) => {
              const target = userPasskeys.find((p) => p.credentialId === credentialId);
              if (!target) return;
              await deletePasskeyWithBetterAuth(target);
              await loadBootstrap();
            }}
            onLockWithPasskey={() => {
              if (userPasskeys.length === 0) return;
              setPasskeyLockActive(true);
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
            searchQuery={listingsSearchQuery}
            voteFilter={listingsVoteFilter}
            sortBy={listingsSort}
            onSearchQueryChange={setListingsSearchQuery}
            onVoteFilterChange={setListingsVoteFilter}
            onSortChange={setListingsSort}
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
            historyIds={getGroupSwipeHistoryIds(groupSwipeHistory, activeGroupId ?? '')}
            isGroupAdmin={isCurrentGroupAdmin}
            onVote={handleVote}
            onUndoVote={handleUndoVote}
            onClearHistory={() => {
              if (!activeGroupId) return;
              setGroupSwipeHistory((current) =>
                current.filter((entry) => entry.groupId !== activeGroupId)
              );
            }}
            onOpenDetail={(car) => setSelectedListingId(car.id)}
            onOpenAddListing={() => {
              setSharedImportUrl('');
              setAddListingOpen(true);
            }}
            onGoToListings={() => handleNavigate('listings')}
          />
        )}
      </main>

      <MobileTabBar
        activeView={activeView}
        listingsCount={listings.length}
        hasActiveGroup={hasActiveGroup}
        isGroupAdmin={isCurrentGroupAdmin}
        onNavigate={handleNavigate}
      />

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
          const { groupId } = await createGroupApi(name, includeSamples);
          await loadBootstrap();
          setActiveGroupId(groupId);
          setActiveView('swipe');
          trackEvent('group_created', { include_samples: includeSamples });
          showToast(t('createdGroup', { name }));
        }}
      />

      <JoinGroupModal
        open={joinGroupOpen}
        onClose={() => setJoinGroupOpen(false)}
        onJoin={async (inviteInput) => {
          const { groupId, groupName } = await joinGroupApi(inviteInput);
          await loadBootstrap();
          setActiveGroupId(groupId);
          setActiveView('swipe');
          trackEvent('group_joined');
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
          if (!activeGroupDoc) return;
          const { group } = await renameGroupApi(activeGroupDoc.id, newName);
          setActiveGroupDoc(group);
          await loadBootstrap();
          showToast(t('groupNameUpdated'));
        }}
        onRegenerateInvite={async () => {
          if (!activeGroupDoc) return;
          const { inviteCode } = await regenerateInviteApi(activeGroupDoc.id);
          setActiveGroupDoc((prev) => (prev ? { ...prev, inviteCode } : prev));
          showToast(t('freshInviteGenerated'));
        }}
        onToggleRole={async (member) => {
          if (!activeGroupDoc) return;
          const nextRole = member.role === 'admin' ? 'member' : 'admin';
          await setMemberRoleApi(activeGroupDoc.id, member.uid, nextRole);
          await loadGroupState(activeGroupDoc.id);
          await loadBootstrap();
          showToast(
            t('memberRoleUpdated', {
              name: member.displayName,
              role: nextRole === 'admin' ? t('roleAdmin') : t('roleMember'),
            })
          );
        }}
        onRemoveMember={async (memberUid) => {
          if (!activeGroupDoc) return;
          await removeMemberApi(activeGroupDoc.id, memberUid);
          await loadGroupState(activeGroupDoc.id);
          await loadBootstrap();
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
            isWebAuthnSupported()
        )}
        onAddPasskey={async () => {
          if (userPasskeys.length >= 1) {
            setPasskeyPromptDismissed(true);
            return;
          }
          await registerPasskeyWithBetterAuth(userPasskeys);
          await loadBootstrap();
          markPasskeyPromptDismissed(user.id);
          setPasskeyPromptDismissed(true);
          showToast(t('passkeyAddedSuccess'));
        }}
        onDismiss={() => {
          markPasskeyPromptDismissed(user.id);
          setPasskeyPromptDismissed(true);
        }}
      />

      <OfflineIndicator />
    </div>
  );
}
