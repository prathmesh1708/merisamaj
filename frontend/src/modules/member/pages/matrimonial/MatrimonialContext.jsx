import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { useAuth } from '../../../../core/auth/useAuth';
import { MarriedMatrimonialPoster } from './components/MarriedMatrimonialPoster';
import {
  matrimonialDashboardService,
  matrimonialShortlistService,
  matrimonialModerationService,
  matrimonialProfileService,
  matrimonialInterestService,
  matrimonialVisitorService
} from '../../../../core/api/matrimonialService';

const MatrimonialContext = createContext(null);

// The last matches feed, kept in memory (not saved on the phone) so going back into
// Matrimony shows it straight away while a fresh copy loads. Only for the same member.
const lastDashboard = { userId: null, filters: undefined, data: null };

/**
 * MatrimonialProvider — Root context for the Matrimonial module.
 * Single source of truth for all matrimonial data.
 * All pages read from here, not from DataProvider or mock data.
 */
export const MatrimonialProvider = () => {
  const { auth } = useAuth();
  const userId = auth.user?._id || auth.user?.id;
  // ─── My Own Profile ──────────────────────────────────────────────────────
  const [myProfile, setMyProfile]           = useState(null);
  // Set when the server refuses Matrimony because this account is Married
  const [serverSaysMarried, setServerSaysMarried] = useState(false);
  const checkMarriedRefusal = (err) => {
    if (err?.response?.data?.code === 'MARRIED_ACCOUNT') setServerSaysMarried(true);
  };
  const [myProfileLoading, setMyProfileLoading] = useState(false);

  // ─── Dashboard Data ───────────────────────────────────────────────────────
  const cachedDashboard = lastDashboard.userId && lastDashboard.userId === userId && lastDashboard.data ? lastDashboard : null;
  const [dashboard, setDashboard]           = useState(() => cachedDashboard?.data || null);
  // Starts as loading when there is nothing to show yet, so the page shows placeholders
  // instead of "No matching profiles" before the first answer arrives.
  const [dashboardLoading, setDashboardLoading] = useState(() => !cachedDashboard && !!userId);

  // ─── Interests (from dashboard) ───────────────────────────────────────────
  const [receivedInterests, setReceivedInterests] = useState([]);
  const [sentInterests, setSentInterests]         = useState([]);
  const [acceptedInterests, setAcceptedInterests] = useState([]);
  const [interestsLoading, setInterestsLoading]   = useState(false);

  // ─── Visitors ─────────────────────────────────────────────────────────────
  const [visitors, setVisitors]             = useState([]);
  const [visitorsLoading, setVisitorsLoading] = useState(false);
  const [visitorsTotal, setVisitorsTotal]   = useState(0);
  // true when the plan doesn't include visitor history (the server refuses the list)
  const [visitorsLocked, setVisitorsLocked] = useState(false);
  const [visited, setVisited]               = useState([]);   // profiles I visited
  const [visitedTotal, setVisitedTotal]     = useState(0);

  // ─── UI State ─────────────────────────────────────────────────────────────
  const [viewMode, setViewMode] = useState(() => {
    try { return JSON.parse(localStorage.getItem('merisamaj_matri_viewMode')) || 'grid'; } catch { return 'grid'; }
  });
  const [activeDiscoveryTab, setActiveDiscoveryTab] = useState('recommended');
  const [searchFilters, setSearchFilters]           = useState(null);

  // ─── Shortlist (synced from API) ──────────────────────────────────────────
  const [shortlistedIds, setShortlistedIds] = useState([]);

  // ─── Blocked (local, backed by API) ──────────────────────────────────────
  const [blockedIds, setBlockedIds]         = useState([]);

  // Persist view mode
  useEffect(() => {
    // Storage can be full (for example from cached family data). This preference
    // is optional, so a quota error must never crash the Matrimonial provider.
    try {
      localStorage.setItem('merisamaj_matri_viewMode', JSON.stringify(viewMode));
    } catch (err) {
      console.warn('[MatrimonialContext] Could not persist view mode:', err?.name || err);
    }
  }, [viewMode]);

  // ─── Fetch My Profile ─────────────────────────────────────────────────────
  const fetchMyProfile = useCallback(async () => {
    setMyProfileLoading(true);
    try {
      const res = await matrimonialProfileService.getMyProfile();
      setMyProfile(res.data.data.profile || null);
    } catch (err) {
      checkMarriedRefusal(err);
      console.error('[MatrimonialContext] My profile fetch failed:', err.response?.data?.message);
    } finally {
      setMyProfileLoading(false);
    }
  }, []);

  // ─── Fetch Dashboard ──────────────────────────────────────────────────────
  // A refresh without filters (after sending an interest, etc.) keeps the feed's
  // current filters, and only the newest request may update the feed (an older,
  // slower response must not overwrite newer filter results).
  const dashboardFiltersRef = useRef(cachedDashboard?.filters);
  const dashboardRequestRef = useRef(0);
  const dashboardInFlightRef = useRef(null); // { key, promise } of the newest request
  const isFeedFilteredBy = useCallback(
    (filters) => JSON.stringify(dashboardFiltersRef.current || {}) === JSON.stringify(filters), []);
  // reuseInFlight: when opening Matrimony, the page (with the remembered filters) and
  // this provider both ask for the feed; the second ask joins the first request.
  const fetchDashboard = useCallback(async (filters, { reuseInFlight = false } = {}) => {
    if (filters !== undefined) dashboardFiltersRef.current = filters;
    const sentFilters = dashboardFiltersRef.current;
    const key = JSON.stringify(sentFilters || {});
    if (reuseInFlight && dashboardInFlightRef.current?.key === key) return dashboardInFlightRef.current.promise;
    const requestId = ++dashboardRequestRef.current;
    setDashboardLoading(true);
    const promise = (async () => {
      try {
        const res = await matrimonialDashboardService.getDashboard(sentFilters);
        if (requestId === dashboardRequestRef.current) {
          setDashboard(res.data.data.dashboard);
          lastDashboard.filters = sentFilters;
          lastDashboard.data = res.data.data.dashboard;
        }
      } catch (err) {
        checkMarriedRefusal(err);
        console.error('[MatrimonialContext] Dashboard fetch failed:', err.response?.data?.message);
      } finally {
        if (requestId === dashboardRequestRef.current) {
          setDashboardLoading(false);
          dashboardInFlightRef.current = null;
        }
      }
    })();
    dashboardInFlightRef.current = { key, promise };
    return promise;
  }, []);

  // ─── Fetch Interest Lists ─────────────────────────────────────────────────
  const fetchInterests = useCallback(async () => {
    setInterestsLoading(true);
    try {
      const [receivedRes, sentRes] = await Promise.all([
        matrimonialInterestService.getReceivedInterests({ limit: 50 }),
        matrimonialInterestService.getSentInterests({ limit: 50 })
      ]);

      const received = receivedRes.data.data.interests || [];
      const sent     = sentRes.data.data.interests || [];

      setReceivedInterests(received.filter(i => i.status === 'pending'));
      setSentInterests(sent.filter(i => i.status === 'pending'));
      setAcceptedInterests([
        ...received.filter(i => i.status === 'accepted'),
        ...sent.filter(i => i.status === 'accepted')
      ]);
    } catch (err) {
      console.error('[MatrimonialContext] Interests fetch failed:', err.response?.data?.message);
    } finally {
      setInterestsLoading(false);
    }
  }, []);

  // ─── Fetch Visitors ───────────────────────────────────────────────────────
  const fetchVisitors = useCallback(async () => {
    setVisitorsLoading(true);
    try {
      const res = await matrimonialVisitorService.getMyVisitors({ limit: 20 });
      setVisitors(res.data.data?.visitors || []);
      setVisitorsTotal(res.data.data?.total ?? (res.data.data?.visitors || []).length);
      setVisitorsLocked(false);
    } catch (err) {
      if (err.response?.data?.code === 'PREMIUM_REQUIRED') setVisitorsLocked(true);
      console.error('[MatrimonialContext] Visitors fetch failed:', err.response?.data?.message);
    } finally {
      setVisitorsLoading(false);
    }
    try {
      const res = await matrimonialVisitorService.getMyVisited({ limit: 20 });
      setVisited(res.data.data?.visited || []);
      setVisitedTotal(res.data.data?.total ?? (res.data.data?.visited || []).length);
    } catch (err) {
      console.error('[MatrimonialContext] Visited fetch failed:', err.response?.data?.message);
    }
  }, []);

  // ─── Fetch Shortlisted IDs on mount ──────────────────────────────────────
  const fetchShortlistIds = useCallback(async () => {
    try {
      const res = await matrimonialShortlistService.getShortlist({ limit: 200 });
      const ids = (res.data.data?.items || []).map(i => i.profileId?._id || i.profileId);
      setShortlistedIds(ids.filter(Boolean));
    } catch (err) {
      // Silently ignore — user may not have any shortlisted profiles
    }
  }, []);

  // ─── Fetch Blocked IDs on mount ───────────────────────────────────────────
  const fetchBlockedIds = useCallback(async () => {
    try {
      const res = await matrimonialModerationService.getBlockedUsers();
      const ids = (res.data.data?.blockedUsers || []).map(b => b.blockedUserId?._id || b.blockedUserId);
      setBlockedIds(ids.filter(Boolean));
    } catch (err) {
      // Silently ignore
    }
  }, []);

  // ─── Bootstrap on user change / reset on logout ───────────────────────────────────
  useEffect(() => {
    if (auth.isAuthenticated && userId) {
      if (lastDashboard.userId !== userId) {
        lastDashboard.userId = userId;
        lastDashboard.filters = undefined;
        lastDashboard.data = null;
      }
      fetchMyProfile();
      fetchDashboard(undefined, { reuseInFlight: true });
      fetchInterests();
      fetchVisitors();
      fetchShortlistIds();
      fetchBlockedIds();
    } else {
      lastDashboard.userId = null;
      lastDashboard.filters = undefined;
      lastDashboard.data = null;
      setMyProfile(null);
      setDashboard(null);
      setDashboardLoading(false);
      setReceivedInterests([]);
      setSentInterests([]);
      setAcceptedInterests([]);
      setVisitors([]);
      setVisitorsTotal(0);
      setVisitorsLocked(false);
      setVisited([]);
      setVisitedTotal(0);
      setShortlistedIds([]);
      setBlockedIds([]);
    }
  }, [auth.isAuthenticated, userId, fetchMyProfile, fetchDashboard, fetchInterests, fetchVisitors, fetchShortlistIds, fetchBlockedIds]);

  // ─── Interest Actions (real API) ──────────────────────────────────────────
  const sendInterest = useCallback(async (receiverProfileId, message = '') => {
    try {
      const res = await matrimonialInterestService.sendInterest({ receiverProfileId, message });
      await fetchInterests(); // Refresh interest counts
      return { success: true, data: res.data.data };
    } catch (err) {
      return { success: false, error: err.response?.data?.message || 'Failed to send interest' };
    }
  }, [fetchInterests]);

  const acceptInterest = useCallback(async (interestId) => {
    try {
      const res = await matrimonialInterestService.acceptInterest(interestId);
      await fetchInterests();
      await fetchDashboard(); // Refresh pending activity counts
      await fetchMyProfile(); // Refresh maritalLifecycle
      window.dispatchEvent(new Event('app:refresh_unread_counts'));
      return { success: true, data: res.data.data };
    } catch (err) {
      return { success: false, error: err.response?.data?.message || 'Failed to accept interest' };
    }
  }, [fetchInterests, fetchDashboard, fetchMyProfile]);

  const rejectInterest = useCallback(async (interestId) => {
    try {
      await matrimonialInterestService.rejectInterest(interestId);
      setReceivedInterests(prev => prev.filter(i => i._id !== interestId));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.message || 'Failed to reject interest' };
    }
  }, []);

  const cancelInterest = useCallback(async (interestId) => {
    try {
      await matrimonialInterestService.cancelInterest(interestId);
      setSentInterests(prev => prev.filter(i => i._id !== interestId));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.message || 'Failed to cancel interest' };
    }
  }, []);

  // ─── Shortlist Actions (API-backed) ──────────────────────────────────────
  const addToShortlist = useCallback(async (profileId, notes = '') => {
    try {
      await matrimonialShortlistService.addToShortlist({ profileId, notes });
      setShortlistedIds(prev => [...new Set([...prev, profileId])]);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.message };
    }
  }, []);

  const removeFromShortlist = useCallback(async (profileId) => {
    try {
      await matrimonialShortlistService.removeFromShortlist(profileId);
      setShortlistedIds(prev => prev.filter(id => id !== profileId));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.message };
    }
  }, []);

  const toggleShortlist = useCallback(async (profileId, notes = '') => {
    if (shortlistedIds.includes(profileId)) return removeFromShortlist(profileId);
    return addToShortlist(profileId, notes);
  }, [shortlistedIds, addToShortlist, removeFromShortlist]);

  const isShortlisted = useCallback((profileId) => shortlistedIds.includes(profileId), [shortlistedIds]);

  // ─── Block Actions (API-backed) ───────────────────────────────────────────
  const blockUser = useCallback(async (userId, reason = '') => {
    try {
      await matrimonialModerationService.blockUser({ userId, reason });
      setBlockedIds(prev => [...new Set([...prev, userId])]);
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.message };
    }
  }, []);

  const unblockUser = useCallback(async (userId) => {
    try {
      await matrimonialModerationService.unblockUser(userId);
      setBlockedIds(prev => prev.filter(id => id !== userId));
      return { success: true };
    } catch (err) {
      return { success: false, error: err.response?.data?.message };
    }
  }, []);

  const isBlocked = useCallback((userId) => blockedIds.includes(userId), [blockedIds]);

  const toggleViewMode = useCallback(() => {
    setViewMode(prev => prev === 'grid' ? 'list' : 'grid');
  }, []);

  const getInterestStatus = useCallback((profile) => {
    if (!profile) return 'none';
    const profileId = (profile._id || profile.id)?.toString();
    const targetUserId = (profile.userId?._id || profile.userId)?.toString();

    // 1. Check if Accepted / Connected
    if (profile.isConnected || profile.connectionStatus === 'connected' || profile.connectionStatus === 'accepted') {
      return 'accepted';
    }
    const isAccepted = acceptedInterests?.some(item => {
      const recProfileId = (item.receiverProfile?._id || item.receiverProfileId || item.receiverProfile)?.toString();
      const recUserId = (item.receiverId?._id || item.receiverId || item.receiver?._id || item.receiver)?.toString();
      const sndUserId = (item.senderId?._id || item.senderId || item.sender?._id || item.sender)?.toString();

      return (
        (profileId && (recProfileId === profileId || recUserId === profileId || sndUserId === profileId)) ||
        (targetUserId && (recUserId === targetUserId || recProfileId === targetUserId || sndUserId === targetUserId))
      );
    });
    if (isAccepted) return 'accepted';

    // 2. Check if Sent (pending)
    if (profile.hasSentInterest || profile.interestStatus === 'sent' || profile.interestStatus === 'pending') {
      return 'sent';
    }
    const isPendingSent = sentInterests?.some(item => {
      const recProfileId = (item.receiverProfile?._id || item.receiverProfileId || item.receiverProfile)?.toString();
      const recUserId = (item.receiverId?._id || item.receiverId || item.receiver?._id || item.receiver)?.toString();

      return (
        (profileId && (recProfileId === profileId || recUserId === profileId)) ||
        (targetUserId && (recUserId === targetUserId || recProfileId === targetUserId))
      );
    });
    if (isPendingSent) return 'sent';

    return 'none';
  }, [acceptedInterests, sentInterests]);

  const value = {
    // My profile
    myProfile,
    myProfileLoading,
    fetchMyProfile,

    // Plan features (from the member's active plan, or the Free plan). A section is
    // locked only once the dashboard has loaded and the plan says no — avoids a
    // lock flashing before the data arrives.
    planFeatures: dashboard?.subscription?.features || null,
    isLocked: (feature) => {
      const f = dashboard?.subscription?.features;
      if (!f) return false;
      const v = f[feature];
      return v === false || v === 0 || v === undefined || v === null;
    },

    // Dashboard
    dashboard,
    dashboardLoading,
    fetchDashboard,
    isFeedFilteredBy,

    // Interests
    receivedInterests,
    sentInterests,
    acceptedInterests,
    interestsLoading,
    fetchInterests,
    sendInterest,
    acceptInterest,
    rejectInterest,
    cancelInterest,
    getInterestStatus,

    // Visitors
    visitors,
    visitorsLoading,
    visitorsTotal,
    visitorsLocked,
    visited,
    visitedTotal,
    fetchVisitors,

    // UI
    viewMode,
    activeDiscoveryTab,
    setActiveDiscoveryTab,
    searchFilters,
    setSearchFilters,
    toggleViewMode,

    // Shortlist
    shortlistedIds,
    setShortlistedIds,
    toggleShortlist,
    addToShortlist,
    removeFromShortlist,
    isShortlisted,

    // Block
    blockedIds,
    blockUser,
    unblockUser,
    isBlocked,
  };

  // Members registered as Married don't use matchmaking themselves; they see a
  // poster that sends them to register a separate account for a family member.
  const isMarriedMember = /^married$/i.test(auth.user?.maritalStatus || '') || serverSaysMarried;

  return (
    <MatrimonialContext.Provider value={value}>
      {isMarriedMember ? <MarriedMatrimonialPoster /> : <Outlet />}
    </MatrimonialContext.Provider>
  );
};

export const useMatrimonial = () => {
  const context = useContext(MatrimonialContext);
  if (!context) {
    throw new Error('useMatrimonial must be used within a MatrimonialProvider');
  }
  return context;
};
