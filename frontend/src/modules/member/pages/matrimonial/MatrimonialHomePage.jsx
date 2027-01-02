import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { InterestProfileCard } from './components/InterestProfileCard';
import { useNavigate } from 'react-router-dom';
import {
  Search, Heart, Bell, SlidersHorizontal, X, Star, Crown, ChevronRight,
  ChevronLeft, Home, Mail, MessageCircle, Sparkles, ShieldCheck, MapPin,
  Briefcase, GraduationCap, Clock, Check, CheckCheck, Bookmark, BookmarkCheck,
  Play, Pencil, User, Image, Lock, ShieldAlert, Eye, EyeOff, ArrowLeft, Plus,
  Phone, MailCheck, ShieldCheck as VerifiedIcon, Sparkles as SpotlightIcon,
  PhoneCall, Users, SwitchCamera, Settings, BadgeCheck
} from 'lucide-react';
import { useData } from '../../context/DataProvider';
import { useMatrimonial } from './MatrimonialContext';
import { useMatrimonialNav } from './useMatrimonialNav';
import { loadMatchFilters, saveMatchFilters } from './matchFilters';
import { useMatrimonialConversations, previewOf } from './useMatrimonialConversations';
import { matrimonialChatService, matrimonialProfileService, matrimonialMarriageService, matrimonialShortlistService, matrimonialModerationService, matrimonialSubscriptionService } from '../../../../core/api/matrimonialService';
import ReopenProfileSheet from './components/ReopenProfileSheet';
import PlanLockScreen from './components/PlanLockScreen';
import { MatrimonialVisibilityManager } from './components/MatrimonialVisibilityManager';
import CenterAlertModal from './components/CenterAlertModal';
import InterestsPage from './InterestsPage';
import { useMatrimonialChat } from '../../../../hooks/useMatrimonialChat';
import PhotoGuard from '../../../../core/components/PhotoGuard';

const membershipRanks = {
  'Normal': 1,
  'Pro Plan': 2,
  'Pro Max Plan': 3,
  'Pro Supreme Plan': 4,
  'Combo Plan': 5
};
// Plans are created by the admin with any name ("Premium Monthly", "Premium Yearly"…),
// so they can't be ranked by name. Any active paid matrimonial plan unlocks
// everything that is "visible to paid members only".
const PAID_MEMBER_RANK = Math.max(...Object.values(membershipRanks));
const viewerRank = (membership, isSubscribed) =>
  membershipRanks[membership] ?? (isSubscribed ? PAID_MEMBER_RANK : membershipRanks.Normal);
// "25/11/2026, 3:45 pm" — the date and time of the visit
const formatVisitTime = (when) => {
  const d = new Date(when);
  return `${d.toLocaleDateString('en-IN')}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })}`;
};

// ─── Filter sheet "Show matches from" controls (same look as the visibility screen) ───
const FilterSwitch = ({ on, onChange, label }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
    className={`relative w-11 h-6 rounded-full shrink-0 transition-colors ${on ? 'bg-emerald-500' : 'bg-slate-300'}`}>
    <span className={`absolute top-0.5 w-5 h-5 rounded-full bg-white shadow transition-all ${on ? 'left-[22px]' : 'left-0.5'}`} />
  </button>
);
const FilterRadio = ({ checked, onClick, children }) => (
  <button type="button" onClick={onClick} className="flex items-center gap-2.5 text-left">
    <span className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${checked ? 'border-blue-600' : 'border-slate-300'}`}>
      {checked && <span className="w-2 h-2 rounded-full bg-blue-600" />}
    </span>
    <span className="text-[12.5px] font-semibold text-slate-700">{children}</span>
  </button>
);
const FilterChips = ({ options, picked, onToggle }) => (
  <div className="flex flex-wrap gap-1.5 pt-1">
    {options.map(({ value, label }) => {
      const on = picked.includes(value);
      return (
        <button key={value} type="button" onClick={() => onToggle(value)}
          className={`px-3 py-1.5 rounded-full text-[11.5px] font-bold border flex items-center gap-1 ${on ? 'bg-rose-50 border-rose-300 text-rose-600' : 'bg-white border-slate-200 text-slate-600'}`}>
          {on && <Check size={12} />} {label}
        </button>
      );
    })}
  </div>
);
const FilterCard = ({ icon, title, subtitle, on, onToggle, children }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
    <div className="flex items-start gap-3">
      <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-500 flex items-center justify-center shrink-0">{icon}</div>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-black text-slate-800 truncate">{title}</p>
        <p className="text-[11px] font-semibold text-slate-400 leading-snug">{subtitle}</p>
      </div>
      <FilterSwitch on={on} onChange={onToggle} label={title} />
    </div>
    {on && children}
  </div>
);

// One profile in the Shortlisted view ("They Shortlisted" / "I Shortlisted")
const ShortlistRow = ({ profile, date, dateLabel, onOpen, onRemove }) => {
  const name = profile?.personal?.fullName || profile?.userId?.name || 'Member';
  const photo = profile?.photos?.[0]?.url || profile?.userId?.avatar ||
    `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=f43f5e&color=fff&size=128`;
  const city = profile?.location?.city;
  const when = date ? new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
  return (
    <div className="bg-white rounded-2xl border border-slate-200/60 shadow-sm p-3 flex items-center gap-3">
      <button type="button" onClick={onOpen} className="flex items-center gap-3 min-w-0 flex-1 text-left active:scale-[0.99]">
        <img
          src={photo}
          alt={name}
          className={`w-14 h-14 rounded-2xl object-cover border border-slate-200 shrink-0 ${profile?.photoBlurred ? 'blur-[2px]' : ''}`}
        />
        <div className="min-w-0">
          <p className="text-[14.5px] font-black text-slate-800 truncate">{name}{profile?.age ? `, ${profile.age}` : ''}</p>
          {city && <p className="text-[11.5px] text-slate-500 font-semibold truncate">{city}</p>}
          {when && <p className="text-[11px] text-slate-400 font-semibold mt-0.5">{dateLabel} {when}</p>}
        </div>
      </button>
      {onRemove && (
        <button type="button" onClick={onRemove} className="shrink-0 px-3 py-1.5 rounded-full border border-slate-200 text-[11.5px] font-bold text-slate-500 hover:text-rose-600 hover:border-rose-200 active:scale-95">
          Remove
        </button>
      )}
    </div>
  );
};

// The matches feed is put on the page in batches: each card is a full-height photo,
// so only the first few (and their photos) load at once; the next batch is added as
// the member scrolls near the end. Remembered for the visit, so coming back from a
// profile shows as many cards as before.
const FEED_BATCH = 5;
const feedShownMemory = { key: null, count: FEED_BATCH };

const MatrimonialHomePage = () => {
  const navigate = useNavigate();
  const { currentUser, updateProfile, markModuleAsVisited } = useData();
  const { onlineUsers = [] } = useMatrimonialChat(currentUser?._id || currentUser?.id);
  const {
    dashboard, dashboardLoading, fetchDashboard, isFeedFilteredBy,
    myProfile, fetchMyProfile, isLocked,
    receivedInterests, sentInterests, acceptedInterests, interestsLoading,
    fetchInterests,
    sendInterest, acceptInterest: acceptInterestAPI, rejectInterest: rejectInterestAPI,
    cancelInterest: cancelInterestAPI,
    visitors, visitorsTotal, visitorsLocked, visited, fetchVisitors,
    toggleShortlist, isShortlisted, searchFilters, setSearchFilters,
    shortlistedIds = []
  } = useMatrimonial();

  useEffect(() => {
    if (markModuleAsVisited) {
      markModuleAsVisited('matrimonial');
    }
  }, [markModuleAsVisited]);

  // ─── Interest Counts from real API ───────────────────────────────────────
  const receivedCount = dashboard?.interests?.received ?? receivedInterests.length;
  const acceptedCount = dashboard?.interests?.accepted ?? acceptedInterests.length;
  const sentCount     = dashboard?.interests?.sent     ?? sentInterests.length;
  const onlineMatchInterests = useMemo(() => {
    const onlineIds = new Set(onlineUsers.map((id) => String(id)));
    const myId = String(currentUser?._id || currentUser?.id || '');
    return acceptedInterests.filter((interest) => {
      const senderId = String(interest.senderId?._id || interest.senderId || '');
      const receiverId = String(interest.receiverId?._id || interest.receiverId || '');
      const otherUser = senderId === myId ? interest.receiverId : interest.senderId;
      const otherUserId = String(otherUser?._id || otherUser || '');
      return otherUserId && onlineIds.has(otherUserId) && (senderId === myId || receiverId === myId);
    });
  }, [acceptedInterests, onlineUsers, currentUser?._id, currentUser?.id]);

  // ─── Activity Tab Data from real API ────────────────────────────────────
  // Open tab / sub-page / sheet live in the page address, so Back goes one screen back
  const nav = useMatrimonialNav();
  const activeBottomTab = nav.tab;      // 'matches' | 'activity' | 'messenger' | 'my-profile'
  const currentSubView = nav.view;      // null | 'visits' | 'shortlisted' | 'contacts' | 'interests'
  const isFilterDrawerOpen = nav.sheet === 'filter';
  const showReopenSheet = nav.sheet === 'reopen';
  const activityInterestTab = nav.list || 'Received';

  const activeList = useMemo(() => {
    if (activityInterestTab === 'Received') return receivedInterests;
    if (activityInterestTab === 'Accepted') return acceptedInterests;
    if (activityInterestTab === 'Sent')     return sentInterests;
    return [];
  }, [activityInterestTab, receivedInterests, sentInterests, acceptedInterests]);
  const [ignoredIds, setIgnoredIds] = useState([]);
  const [locallySentIds, setLocallySentIds] = useState(new Set());

  // A pending interest this profile sent ME. The card then offers Accept instead of
  // "Sent" — when both had sent one, the card only looked at mine and showed "Sent".
  const getReceivedPendingInterest = useCallback((profile) => {
    if (!profile) return null;
    const profileId = (profile._id || profile.id)?.toString();
    const targetUserId = (profile.userId?._id || profile.userId)?.toString();
    return (receivedInterests || []).find(item => {
      if (item.status && item.status !== 'pending') return false;
      const sndProfileId = (item.senderProfile?._id || item.senderProfile)?.toString();
      const sndUserId = (item.senderId?._id || item.senderId)?.toString();
      return (profileId && (sndProfileId === profileId || sndUserId === profileId)) ||
        (targetUserId && (sndUserId === targetUserId || sndProfileId === targetUserId));
    }) || null;
  }, [receivedInterests]);

  const getProfileInterestStatus = useCallback((profile) => {
    if (!profile) return 'none';
    const profileId = (profile._id || profile.id)?.toString();
    const targetUserId = (profile.userId?._id || profile.userId)?.toString();

    // 1. Check Accepted / Connected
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

    // 2. Check Sent (pending)
    if (profileId && locallySentIds.has(profileId)) return 'sent';
    if (targetUserId && locallySentIds.has(targetUserId)) return 'sent';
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
  }, [locallySentIds, sentInterests, acceptedInterests]);

  const [expandedId, setExpandedId] = useState(null);
  // Match filters as this member left them (see matchFilters.js)
  const [filterOwner] = useState(() => currentUser?._id || currentUser?.id);
  const [savedFilters] = useState(() => loadMatchFilters(filterOwner));
  // Quick-filter pills, several at once. Community pills add up (My Community +
  // Other Communities = both); Verified / Just Joined / Manglik / Nearby narrow.
  // Empty = "All matches".
  const [chosenPills, setActivePills] = useState(savedFilters.pills);
  // Community choices are a plan feature. A remembered one must not keep narrowing the
  // feed after the plan no longer shows it (the member couldn't see or undo it).
  const planFeatures = dashboard?.subscription?.features;
  const canPickCommunities = !dashboard || planFeatures?.communityFilter === true || planFeatures?.allSubCommunitiesAccess === true;
  const activePills = chosenPills.filter(key =>
    (key !== 'my_subcommunity' || canPickCommunities) &&
    (key !== 'other_community' || dashboard?.subscription?.canSeeOtherCommunities !== false));
  const hasPill = (key) => activePills.includes(key);
  const [searchText, setSearchText] = useState('');
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState('');

  // Community Scope & Filter States
  // Filter sheet "Which members to see" — the same three choices as the profile
  // visibility screen (my sub-community / other sub-communities / other communities)
  const [seeOwnSub, setSeeOwnSub] = useState(savedFilters.seeOwnSub);
  const [seeSiblings, setSeeSiblings] = useState(savedFilters.seeSiblings);
  const [siblingMode, setSiblingMode] = useState(savedFilters.siblingMode); // 'all' | 'selected'
  const [siblingPick, setSiblingPick] = useState(savedFilters.siblingPick);
  const [seeOther, setSeeOther] = useState(savedFilters.seeOther);
  const [otherMode, setOtherMode] = useState(savedFilters.otherMode); // 'all' | 'selected'
  const [otherPick, setOtherPick] = useState(savedFilters.otherPick);
  const [otherOptions, setOtherOptions] = useState(null); // [{ name, count }] once loaded
  const toggleIn = (list, value) => (list.includes(value) ? list.filter(v => v !== value) : [...list, value]);

  const openChatWithProfile = async (profileId) => {
    try {
      const res = await matrimonialChatService.openConversation(profileId);
      navigate(`/member/matrimonial/chat/${res.data.data.conversation._id}`);
    } catch (err) {
      showToast(err.response?.data?.message || 'Cannot open chat. Make sure interest is accepted.');
    }
  };

  const [myPhotosCount, setMyPhotosCount] = useState(3);
  const [myMatrimonialBio, setMyMatrimonialBio] = useState(currentUser?.matrimonialBio || currentUser?.bio || "");
  const [myGotra, setMyGotra] = useState(currentUser?.gotra || "Not specified");
  // Partner gotra filter in the filter drawer ('All' = no gotra filter)
  const [selectedGotra, setSelectedGotra] = useState('All');
  const [myDiet, setMyDiet] = useState(currentUser?.diet || "Not specified");
  const [myIncome, setMyIncome] = useState(currentUser?.income || currentUser?.annualIncome || "Not specified");
  
  // New Basic Details
  const [myHeight, setMyHeight] = useState(currentUser?.height || "");
  const [myWeight, setMyWeight] = useState(currentUser?.weight || "");
  const [myBodyType, setMyBodyType] = useState(currentUser?.bodyType || "Not specified");
  const [myComplexion, setMyComplexion] = useState(currentUser?.complexion || "Not specified");
  const [myBloodGroup, setMyBloodGroup] = useState(currentUser?.bloodGroup || "Not specified");
  const [myMaritalStatus, setMyMaritalStatus] = useState(currentUser?.maritalStatus || "Not specified");
  const [myMotherTongue, setMyMotherTongue] = useState(currentUser?.motherTongue || "");
  
  const [activePickerSheet, setActivePickerSheet] = useState(null); // null | 'gotra' | 'diet' | 'income' | 'partner-gotra' | 'partner-diet' | 'bodyType' | 'complexion' | 'bloodGroup' | 'maritalStatus'

  // Matrimony Subscription state helpers
  const sub = currentUser?.matrimonySubscription;
  // A cancelled plan is still paid for until its end date, so it still counts.
  const expiresOn = dashboard?.subscription?.expiresOn || sub?.endDate || sub?.expiresOn;
  const isCurrentlySubscribed = !!sub && !dashboard?.subscription?.hasExpiredPaidPlan
    && ['active', 'grace', 'cancelled'].includes(sub.status)
    && (!expiresOn || new Date(expiresOn).getTime() >= Date.now());
  const isCombo = isCurrentlySubscribed && sub.plan === 'Combo';

  // The "Premium Plans" promo card only makes sense while the admin has at least one
  // paid plan available; with none (or a failed lookup) it stays hidden.
  const [hasPaidPlans, setHasPaidPlans] = useState(false);
  useEffect(() => {
    let alive = true;
    matrimonialSubscriptionService.listPlans()
      .then((res) => {
        const list = res?.data?.data?.plans || [];
        if (alive) setHasPaidPlans(list.some((p) => Number(p.price) > 0));
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const [userMembership, setUserMembership] = useState(isCurrentlySubscribed ? `${sub.plan} Plan` : 'Normal');
  const [isMembershipPopupOpen, setIsMembershipPopupOpen] = useState(false);
  const [selectedPlanToUpgrade, setSelectedPlanToUpgrade] = useState('Pro Supreme');

  useEffect(() => {
    if (isCurrentlySubscribed) {
      setUserMembership(sub.plan + ' Plan');
    } else {
      setUserMembership('Normal');
    }
  }, [sub, isCurrentlySubscribed]);

  // Sync state values with active profile (e.g. for Combo subscription)
  useEffect(() => {
    if (isCombo && sub?.profiles?.[sub.activeProfileType]) {
      const p = sub.profiles[sub.activeProfileType];
      setMyMatrimonialBio(p.bio || p.matrimonialBio || '');
      setMyGotra(p.gotra || 'Garg');
      setMyDiet(p.diet || 'Vegetarian');
      setMyIncome(p.income || '₹10-15 Lacs p.a');
      setMyPhotosCount(p.photosCount || 3);
      setMyHeight(p.height || '');
      setMyWeight(p.weight || '');
      setMyBodyType(p.bodyType || 'Not specified');
      setMyComplexion(p.complexion || 'Not specified');
      setMyBloodGroup(p.bloodGroup || 'Not specified');
      setMyMaritalStatus(p.maritalStatus || 'Not specified');
      setMyMotherTongue(p.motherTongue || '');
    } else {
      setMyMatrimonialBio(currentUser?.matrimonialBio || '');
      setMyGotra(currentUser?.gotra || 'Garg');
      setMyDiet(currentUser?.diet || 'Vegetarian');
      setMyIncome(currentUser?.income || '₹10-15 Lacs p.a');
      setMyPhotosCount(currentUser?.photosCount || 3);
      setMyHeight(currentUser?.height || '');
      setMyWeight(currentUser?.weight || '');
      setMyBodyType(currentUser?.bodyType || 'Not specified');
      setMyComplexion(currentUser?.complexion || 'Not specified');
      setMyBloodGroup(currentUser?.bloodGroup || 'Not specified');
      setMyMaritalStatus(currentUser?.maritalStatus || 'Not specified');
      setMyMotherTongue(currentUser?.motherTongue || '');
    }
  }, [sub?.activeProfileType, currentUser, isCombo]);

  const handleSaveDetails = (updatedFields) => {
    if (isCombo) {
      const updatedProfiles = {
        ...sub.profiles,
        [sub.activeProfileType]: {
          ...(sub.profiles?.[sub.activeProfileType] || {}),
          ...updatedFields
        }
      };
      updateProfile({
        matrimonySubscription: {
          ...sub,
          profiles: updatedProfiles
        }
      });
      showToast('Profile details saved successfully! 💖');
    } else {
      updateProfile(updatedFields);
      showToast('Profile details saved successfully! 💖');
    }
  };

  const handleSwitchActiveProfileType = (type) => {
    updateProfile({
      matrimonySubscription: {
        ...sub,
        activeProfileType: type
      }
    });
    showToast(`Now editing ${type === 'groom' ? "Son's" : "Daughter's"} Matrimonial Profile 🔄`);
  };

  const handleToggleComboActiveProfile = () => {
    if (!isCurrentlySubscribed || sub.plan !== 'Combo') return;
    const nextActive = sub.activeProfileType === 'groom' ? 'bride' : 'groom';
    updateProfile({
      matrimonySubscription: {
        ...sub,
        activeProfileType: nextActive
      }
    });
    showToast(`Switched active search to ${nextActive === 'groom' ? "Son's Matches (Viewing Brides)" : "Daughter's Matches (Viewing Grooms)"} 🔄`);
  };

  const visitsTab = nav.list || 'visitors'; // 'visitors' | 'visited'

  // Fresh visitors when Visits opens (also from the "X viewed your profile" notification:
  // /member/matrimonial?view=visits)
  useEffect(() => {
    if (currentSubView === 'visits') fetchVisitors?.();
  }, [currentSubView]); // eslint-disable-line react-hooks/exhaustive-deps
  const expiredVisitorAccess = currentSubView === 'visits' && visitsTab === 'visitors'
    && dashboard?.subscription?.hasExpiredPaidPlan && planFeatures?.visitorHistory === false;
  useEffect(() => {
    if (expiredVisitorAccess) setToastMessage('Your matrimonial plan has expired. Please renew your plan to continue.');
  }, [expiredVisitorAccess]);

  const contactsTab = nav.list || 'viewed-my'; // 'viewed-my' | 'contacts-i-viewed'
  // Contact Views data (null = loading): who viewed my contact / contacts I viewed
  const [contactViewsOfMe, setContactViewsOfMe] = useState(null);   // { items, total, locked }
  const [contactsIViewed, setContactsIViewed] = useState(null);     // items
  useEffect(() => {
    if (currentSubView !== 'contacts') return undefined;
    let cancelled = false;
    matrimonialModerationService.getWhoViewedMyContact()
      .then(res => { if (!cancelled) setContactViewsOfMe(res.data?.data || { items: [], total: 0, locked: false }); })
      .catch(() => { if (!cancelled) setContactViewsOfMe({ items: [], total: 0, locked: false }); });
    matrimonialModerationService.getContactsIViewed()
      .then(res => { if (!cancelled) setContactsIViewed(res.data?.data?.items || []); })
      .catch(() => { if (!cancelled) setContactsIViewed([]); });
    return () => { cancelled = true; };
  }, [currentSubView]);
  const shortlistTab = nav.list || 'they-shortlisted'; // 'they-shortlisted' | 'i-shortlisted'
  // Shortlisted view data: null = loading. Both tabs load when the view opens, and
  // "I Shortlisted" reloads when the member stars / un-stars someone elsewhere.
  const [shortlistedMe, setShortlistedMe] = useState(null);   // { items, total, locked }
  const [myShortlist, setMyShortlist] = useState(null);       // items
  useEffect(() => {
    if (currentSubView !== 'shortlisted') return undefined;
    let cancelled = false;
    matrimonialShortlistService.getShortlistedMe()
      .then(res => { if (!cancelled) setShortlistedMe(res.data?.data || { items: [], total: 0, locked: false }); })
      .catch(() => { if (!cancelled) setShortlistedMe({ items: [], total: 0, locked: false, failed: true }); });
    matrimonialShortlistService.getShortlist({ limit: 100 })
      .then(res => { if (!cancelled) setMyShortlist((res.data?.data?.items || []).filter(i => i.profileId)); })
      .catch(() => { if (!cancelled) setMyShortlist([]); });
    return () => { cancelled = true; };
  }, [currentSubView, shortlistedIds.length]);
  
  // Messenger layout state
  const messengerTab = nav.list || 'accepted'; // 'accepted' | 'interests'
  const [onlyInterestsWithMsgs, setOnlyInterestsWithMsgs] = useState(false);
  const {
    conversations, loading: conversationsLoading,
    unreadTotal: chatUnread, refresh: refreshConversations
  } = useMatrimonialConversations();

  // Advanced Filter state. AGE_LIMITS is the full slider range = no age filter
  // (the top end means "60 and above").
  const AGE_LIMITS = { min: 18, max: 60 };
  const [ageRange, setAgeRange] = useState({ min: savedFilters.ageMin, max: savedFilters.ageMax });
  const [selectedMaritalStatus, setSelectedMaritalStatus] = useState(savedFilters.maritalStatus);
  const [selectedDiet, setSelectedDiet] = useState(savedFilters.diet);
  const [selectedDisability, setSelectedDisability] = useState(savedFilters.disability); // 'Any' | 'No' | 'Yes' (filtered on the server)
  const [verifiedOnlyFilter, setVerifiedOnlyFilter] = useState(savedFilters.verifiedOnly);
  const [withPhotoOnlyFilter, setWithPhotoOnlyFilter] = useState(savedFilters.withPhotoOnly);
  // Only members who confirmed their Aadhaar with the UIDAI OTP
  const [aadhaarOnlyFilter, setAadhaarOnlyFilter] = useState(savedFilters.aadhaarOnly);
  useEffect(() => {
    saveMatchFilters(filterOwner, {
      pills: chosenPills, seeOwnSub, seeSiblings, siblingMode, siblingPick, seeOther, otherMode, otherPick,
      ageMin: ageRange.min, ageMax: ageRange.max, maritalStatus: selectedMaritalStatus, diet: selectedDiet,
      disability: selectedDisability, verifiedOnly: verifiedOnlyFilter, withPhotoOnly: withPhotoOnlyFilter, aadhaarOnly: aadhaarOnlyFilter
    });
  }, [filterOwner, chosenPills, seeOwnSub, seeSiblings, siblingMode, siblingPick, seeOther, otherMode, otherPick,
    ageRange, selectedMaritalStatus, selectedDiet, selectedDisability, verifiedOnlyFilter, withPhotoOnlyFilter, aadhaarOnlyFilter]);


  // Sub-communities of the member's own community, loaded fresh each time the filter opens
  const [subCommunityInfo, setSubCommunityInfo] = useState({ communityName: '', subCommunityName: '', subCommunities: [] });
  useEffect(() => {
    if (!isFilterDrawerOpen) return;
    matrimonialProfileService.getVisibilitySettings()
      .then(res => { if (res.data?.memberOf) setSubCommunityInfo(res.data.memberOf); })
      .catch(() => {});
  }, [isFilterDrawerOpen]);

  const showToast = (msg) => {
    setToastMessage(msg);
  };

  // Scroll lock effect for overlays
  useEffect(() => {
    const isOverlayOpen = activePickerSheet || isMembershipPopupOpen || isFilterDrawerOpen;
    if (isOverlayOpen) {
      document.body.style.overflow = 'hidden';
      document.body.style.touchAction = 'none';
    } else {
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    }
    return () => {
      document.body.style.overflow = '';
      document.body.style.touchAction = '';
    };
  }, [activePickerSheet, isMembershipPopupOpen, isFilterDrawerOpen]);

  // Sync state with currentUser changes
  useEffect(() => {
    if (currentUser) {
      if (currentUser.matrimonialBio) setMyMatrimonialBio(currentUser.matrimonialBio);
      if (currentUser.gotra) setMyGotra(currentUser.gotra);
      if (currentUser.diet) setMyDiet(currentUser.diet);
      if (currentUser.income) setMyIncome(currentUser.income);
    }
  }, [currentUser]);

  // Handle Search Filters from Search Page
  useEffect(() => {
    if (searchFilters) {
      if (searchFilters.minAge && searchFilters.maxAge) {
        setAgeRange({ min: searchFilters.minAge, max: searchFilters.maxAge });
      }
      if (searchFilters.gotra) {
        setSelectedGotra(searchFilters.gotra);
      }
      if (searchFilters.diet) {
        setSelectedDiet(searchFilters.diet);
      }
      setSearchFilters(null); // Reset after applying
    }
  }, [searchFilters, setSearchFilters]);

  const handleInterest = async (profile) => {
    const profileId = profile?._id || profile?.id || profile;
    if (!profileId) return;
    const idStr = profileId.toString();
    const currentStatus = getProfileInterestStatus(typeof profile === 'object' ? profile : { _id: profileId, id: profileId });

    if (currentStatus === 'accepted') {
      showToast('Interest already accepted! You are connected 💕');
      openChatWithProfile(typeof profile === 'object' ? (profile.userId?._id || profile.userId || profile._id) : profileId);
      return;
    }

    if (currentStatus === 'sent') {
      showToast('Interest request already sent and is waiting for acceptance! 💕');
      return;
    }

    // Optimistically update UI to green Sent button
    setLocallySentIds(prev => new Set([...prev, idStr]));
    const result = await sendInterest(profileId);
    if (result.success) {
      showToast('Interest Request Sent Successfully! 💕');
    } else {
      if (result.error?.toLowerCase()?.includes('already')) {
        showToast(result.error);
      } else {
        setLocallySentIds(prev => {
          const next = new Set(prev);
          next.delete(idStr);
          return next;
        });
        showToast(result.error || 'Failed to send interest');
      }
    }
  };

  const handleInterestResponse = async (interestId, action) => {
    if (action === 'accept') {
      const result = await acceptInterestAPI(interestId);
      if (result.success) {
        showToast('Interest Accepted! You can now chat 💬');
      }
    } else {
      const result = await rejectInterestAPI(interestId);
      if (result.success) {
        showToast('Interest Declined');
      }
    }
  };

  const handleShortlist = (profileId) => {
    toggleShortlist(profileId);
    showToast(isShortlisted(profileId) ? 'Removed from shortlist' : 'Profile Added to Shortlist! ⭐');
  };

  const handleIgnore = (profileId) => {
    setIgnoredIds(prev => [...prev, profileId]);
    showToast('Profile Hidden/Ignored');
  };

  // ─── Feed from Dashboard API ──────────────────────────────────────────────
  // Uses combined recommendations (recommendedMatches, newMembers, recentlyActive, etc.)
  // Deduplicates profiles and falls back gracefully.
  const feedProfiles = useMemo(() => {
    const recs = dashboard?.recommendations;
    // allMatches = every match, premium first and alphabetical within each tier; the other lists are
    // only used with a server that doesn't send it yet
    const combined = recs?.allMatches || [
      ...(recs?.recommendedMatches || []),
      ...(recs?.newMembers || []),
      ...(recs?.recentlyActive || []),
      ...(recs?.premiumMembers || []),
      ...(recs?.nearYou || [])
    ];

    const seen = new Set();
    const uniqueList = [];
    for (const p of combined) {
      const pid = (p._id || p.id)?.toString();
      if (pid && !seen.has(pid)) {
        seen.add(pid);
        uniqueList.push(p);
      }
    }

    const base = uniqueList.length > 0 ? uniqueList : (recs?.newMembers || []);
    return base.map(profile => {
      let calculatedAge = profile.age;
      if (!calculatedAge && profile.personal?.dateOfBirth) {
        const diff = Date.now() - new Date(profile.personal.dateOfBirth).getTime();
        calculatedAge = Math.floor(diff / (365.25 * 24 * 60 * 60 * 1000));
      }

      return {
        ...profile,
        id: profile._id || profile.id,
        // Not sent for public profiles until connected (privacy) — never invent one
        name: profile.personal?.fullName || '',
        age: calculatedAge ?? null,
        gender: profile.personal?.gender || '',
        city: profile.location?.city || '',
        community: profile.personal?.community || '',
        gotra: profile.personal?.gotra || '',
        manglikStatus: profile.horoscope?.manglik || "Don't Know",
        profession: profile.education?.profession || profile.education?.occupation || '',
        income: profile.education?.annualIncome || '',
        managedBy: profile.personal?.managedBy,
        education: profile.education?.highestQualification || '',
        diet: profile.lifestyle?.diet || '',
        avatar: (profile.photos || []).find(p => p.isPrimary)?.url || (profile.photos && profile.photos[0]?.url) || profile.avatar || null,
        photoCount: profile.photoCount ?? (profile.photos || []).length,
        // Private profile seen before an accepted interest: the server sent a blurred photo
        photoBlurred: !!profile.photoBlurred,
        activeStatus: profile.lastActiveAt
          ? new Date(profile.lastActiveAt) > new Date(Date.now() - 3600000)
            ? 'Online Now'
            : 'Active Recently'
          : 'Active Today',
        membershipTier: profile.membershipTier || 'Normal',
        verifiedStatus: profile.verificationStatus === 'verified',
        // From the member's own account: approved by their Local/Community Head, and Aadhaar check
        headVerified: profile.headVerified ?? profile.userId?.verificationStatus === 'verified',
        aadhaarVerified: profile.aadhaarVerified ?? !!profile.userId?.isAadharVerified,
        isNew: profile.createdAt ? new Date(profile.createdAt) > new Date(Date.now() - 7 * 24 * 3600000) : false,
        isRestricted: profile.isRestricted ?? true,
        visibility: profile.visibility || 'all_members'
      };
    });
  }, [dashboard]);

  // ─── filteredFeed — same filter logic, now on live data ──────────────────
  // Every filter runs on the server, over all matching profiles, not only the few
  // already loaded (most details aren't even sent for unconnected profiles).
  const filteredFeed = useMemo(
    () => feedProfiles.filter(profile => !ignoredIds.includes(profile.id)),
    [feedProfiles, ignoredIds]
  );

  // Typing in the search box asks the server once the user pauses
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 400);
    return () => clearTimeout(t);
  }, [searchText]);

  // Community pills chosen → only those groups (combined with the filter sheet's choices)
  const anyCommunityPill = ['other_community', 'my_community', 'my_subcommunity'].some(hasPill);
  const pillOwnSub = !anyCommunityPill || hasPill('my_community') || hasPill('my_subcommunity');
  const pillSiblings = !anyCommunityPill || hasPill('my_community');
  const pillOther = !anyCommunityPill || hasPill('other_community');
  const showOwn = !canPickCommunities || seeOwnSub;
  const showSiblings = !canPickCommunities || (seeSiblings && (siblingMode === 'all' || siblingPick.length > 0));
  const showOthers = !canPickCommunities || (seeOther && (otherMode === 'all' || otherPick.length > 0));
  const serverFilterKey = JSON.stringify({
    maritalStatus: selectedMaritalStatus !== 'All' ? selectedMaritalStatus : undefined,
    diet: selectedDiet !== 'All' ? selectedDiet : undefined,
    nearby: hasPill('nearby') ? '1' : undefined,
    manglikStatus: hasPill('manglik') ? 'manglik' : undefined,
    joined: hasPill('joined') ? '1' : undefined,
    verified: hasPill('verified') || verifiedOnlyFilter ? '1' : undefined,
    withPhoto: withPhotoOnlyFilter ? '1' : undefined,
    aadhaar: aadhaarOnlyFilter ? '1' : undefined,
    // Other members' age is never sent, so the age range is filtered on the server
    ageMin: ageRange.min > AGE_LIMITS.min ? ageRange.min : undefined,
    ageMax: ageRange.max < AGE_LIMITS.max ? ageRange.max : undefined,
    disability: selectedDisability !== 'Any' ? selectedDisability.toLowerCase() : undefined,
    q: debouncedSearch || undefined,
    // "Which members to see" ('selected' with nothing picked shows none of that group)
    showOwnSub: !showOwn || !pillOwnSub ? '0' : undefined,
    showSiblings: !showSiblings || !pillSiblings ? '0' : undefined,
    siblingSubs: canPickCommunities && seeSiblings && siblingMode === 'selected' && siblingPick.length ? siblingPick.join(',') : undefined,
    showOther: !showOthers || !pillOther ? '0' : undefined,
    otherCommunities: canPickCommunities && seeOther && otherMode === 'selected' && otherPick.length ? otherPick.join(',') : undefined
  });
  // One request when the filter sheet closes (not one per slider step while it's open).
  // Compared with what the shared feed was last loaded with, so coming back from a
  // profile keeps the filtered feed and a refresh loads it with the remembered filters.
  useEffect(() => {
    if (isFilterDrawerOpen) return;
    const filters = JSON.parse(serverFilterKey);
    if (!isFeedFilteredBy(filters)) fetchDashboard(filters);
  }, [serverFilterKey, isFilterDrawerOpen, fetchDashboard, isFeedFilteredBy]);

  // ─── Feed in batches (see FEED_BATCH) ─────────────────────────────────────
  const [feedShown, setFeedShown] = useState(() =>
    (feedShownMemory.key === serverFilterKey ? Math.max(FEED_BATCH, feedShownMemory.count) : FEED_BATCH));
  const [feedShownKey, setFeedShownKey] = useState(serverFilterKey);
  if (feedShownKey !== serverFilterKey) { // new filters: start again from the first batch
    setFeedShownKey(serverFilterKey);
    setFeedShown(FEED_BATCH);
  }
  useEffect(() => {
    feedShownMemory.key = serverFilterKey;
    feedShownMemory.count = feedShown;
  }, [serverFilterKey, feedShown]);
  const visibleFeed = useMemo(
    () => filteredFeed.slice(0, feedShown), [filteredFeed, feedShown]);
  const hasMoreFeed = visibleFeed.length < filteredFeed.length;
  const feedScrollRef = useRef(null);
  const showMoreFeed = useCallback(() => {
    // Multiple scroll events before the next render should reveal only one batch.
    setFeedShown(feedShown + FEED_BATCH);
  }, [feedShown]);
  const checkFeedPosition = useCallback(() => {
    const list = feedScrollRef.current;
    if (!hasMoreFeed || !list || !list.clientHeight) return;
    const remaining = list.scrollHeight - list.scrollTop - list.clientHeight;
    if (remaining <= Math.max(1600, list.clientHeight * 3)) showMoreFeed();
  }, [hasMoreFeed, showMoreFeed]);
  // New filters: the new results start from the top (and from the first batch)
  const feedFirstKeyRef = useRef(serverFilterKey);
  useEffect(() => {
    if (feedFirstKeyRef.current === serverFilterKey) return; // not on opening the page
    feedFirstKeyRef.current = serverFilterKey;
    // Instant, not smooth: while a smooth scroll runs, the end of the shortened list is
    // still in view and would load the next batch straight away
    feedScrollRef.current?.scrollTo({ top: 0, behavior: 'instant' });
  }, [serverFilterKey]);
  // Recheck after returning to matches or removing cards without scrolling.
  useEffect(() => {
    checkFeedPosition();
  }, [checkFeedPosition, visibleFeed.length, activeBottomTab, currentSubView, serverFilterKey]);
  const activeFilterCount = [
    selectedMaritalStatus !== 'All', selectedDiet !== 'All', selectedDisability !== 'Any',
    verifiedOnlyFilter, withPhotoOnlyFilter, aadhaarOnlyFilter,
    ageRange.min > AGE_LIMITS.min || ageRange.max < AGE_LIMITS.max,
    canPickCommunities && (!seeOwnSub || !seeSiblings || !seeOther || siblingMode === 'selected' || otherMode === 'selected')
  ].filter(Boolean).length;

  // Other communities for the "Selected communities" chooser — loaded the first time
  // the filter sheet opens
  useEffect(() => {
    if (!isFilterDrawerOpen || otherOptions) return;
    let cancelled = false;
    matrimonialProfileService.getAvailableCommunitiesWithCounts()
      .then(res => { if (!cancelled) setOtherOptions(Array.isArray(res.data?.data) ? res.data.data : []); })
      .catch(() => { if (!cancelled) setOtherOptions([]); });
    return () => { cancelled = true; };
  }, [isFilterDrawerOpen, otherOptions]);

  // ─── Profile visit cards (visitors of me / profiles I visited) ─────────────
  // Built from the profile the server sent, which already follows its privacy rules.
  const toVisitCard = useCallback((p, when, key) => {
    const photos = p?.photos || [];
    return {
      key,
      id: p?._id,          // profile id: used by Interest / Shortlist / Chat
      _id: p?._id,
      isConnected: !!p?.isConnected,
      name: p?.personal?.fullName || '',
      age: p?.age ?? null,
      height: p?.personal?.height ? `${p.personal.height} cm` : '',
      city: p?.location?.city || '',
      community: p?.personal?.community || '',
      profession: p?.education?.profession || p?.education?.occupation || '',
      income: p?.education?.annualIncome || '',
      education: p?.education?.highestQualification || '',
      avatar: (photos.find(x => x.isPrimary) || photos[0])?.url || null,
      photoCount: p?.photoCount ?? photos.length,
      managedByFamily: !!p?.managedByFamily,
      activeStatus: p?.lastActiveAt
        ? (new Date(p.lastActiveAt) > new Date(Date.now() - 3600000) ? 'Online Now' : 'Active Recently')
        : '',
      visitedDate: when ? formatVisitTime(when) : 'Recently'
    };
  }, []);

  // Visitors without a (visible) matrimonial profile still count in the total, so show
  // them too — as a small card with their account name/photo — instead of dropping them.
  const dynamicVisitors = useMemo(
    () => visitors.map(v => v.visitorProfile
      ? toVisitCard(v.visitorProfile, v.lastVisited, v._id)
      : {
          key: v._id,
          noProfile: true,
          name: v.visitorId?.name || 'A member',
          avatar: v.visitorId?.avatar || null,
          visitCount: v.visitCount || 1,
          visitedDate: v.lastVisited ? formatVisitTime(v.lastVisited) : 'Recently'
        }),
    [visitors, toVisitCard]
  );
  const dynamicVisited = useMemo(
    () => (visited || []).filter(v => v.profile).map(v => toVisitCard(v.profile, v.lastVisited, v._id)),
    [visited, toVisitCard]
  );

  // The chat list updates live; opening the Chat tab also reloads it quietly
  useEffect(() => {
    if (activeBottomTab === 'messenger') refreshConversations();
  }, [activeBottomTab, refreshConversations]);

  // Listener for simulated interest acceptance event
  useEffect(() => {
    const handleAccepted = (e) => {
      showToast(`${e.detail.name} accepted your interest! Connection established. 💖`);
    };
    window.addEventListener('matrimonialInterestAccepted', handleAccepted);
    return () => window.removeEventListener('matrimonialInterestAccepted', handleAccepted);
  }, []);

  const isMyProfileLive = Boolean(
    myProfile &&
    myProfile.status === 'active' &&
    !myProfile.isClosed &&
    (myProfile.photos || []).some(p => !p.isDeleted) &&
    (myProfile.profileCompletion?.percentage ?? 0) >= 50
  );

  // Same header (avatar, "My matches", settings, Upgrade) on every tab
  const renderMatrimonialHeaderMain = () => (
    <>
                <div className="flex items-center gap-2.5 min-w-0">
                  <div 
                    onClick={() => nav.openTab('my-profile')}
                    className="w-10 h-10 shrink-0 rounded-full bg-slate-200 border-2 border-rose-100 flex items-center justify-center text-slate-500 cursor-pointer relative shadow-sm active:scale-95 transition-transform"
                  >
                    {currentUser?.avatar ? (
                      <img src={currentUser.avatar} alt="Me" className="w-full h-full object-cover rounded-full" />
                    ) : (
                      <span className="text-[12.5px] font-black text-rose-500 uppercase">{currentUser?.initials || 'RA'}</span>
                    )}
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-2">
                      <h1 className="text-[17px] sm:text-[20px] font-black text-slate-900 tracking-tight leading-tight whitespace-nowrap">
                        {isCombo 
                          ? (sub.activeProfileType === 'groom' ? "Son's Matches" : "Daughter's Matches") 
                          : "My matches"}
                      </h1>
                      {myProfile !== undefined && (
                        isMyProfileLive ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-extrabold shrink-0">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            Live
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-extrabold shrink-0">
                            Not Live
                          </span>
                        )
                      )}
                      {isCombo && (
                        <button
                          onClick={handleToggleComboActiveProfile}
                          className="px-2 py-0.5 bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 rounded-full text-[8.5px] font-black uppercase tracking-tight flex items-center gap-0.5 active:scale-95 transition-all"
                          title="Switch active search profile"
                        >
                          <SwitchCamera size={10} /> Switch
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    className="text-slate-700 hover:text-rose-600 active:scale-95 transition-transform p-1"
                    title="Matrimonial settings"
                    onClick={() => nav.openTab('my-profile')}
                  >
                    <Settings size={20} className="stroke-[1.8]" />
                  </button>
                  <button
                    onClick={() => navigate('/member/matrimonial/subscription')}
                    className="flex items-center gap-1 px-3 py-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full text-[12.5px] font-bold shadow-sm active:scale-95 transition-all whitespace-nowrap shrink-0"
                  >
                    <Crown size={13} /> {isCurrentlySubscribed ? 'Premium' : 'Upgrade'}
                  </button>
                </div>
    </>
  );

  const renderMatrimonialHeader = () => (
    <div className="bg-white/80 backdrop-blur-xl sticky top-0 z-45 border-b border-purple-100/30 shrink-0 px-4 h-15 flex items-center justify-between shadow-[0_2px_12px_rgba(244,63,94,0.03)]">
      {renderMatrimonialHeaderMain()}
    </div>
  );

  const renderMatrimonialSubTabs = () => {
    const tab = (key, label, Icon, badge, locked = false) => {
      const active = activeBottomTab === key;
      return (
        <button
          key={key}
          onClick={() => nav.openTab(key)}
          className={`flex-1 min-w-0 flex items-center justify-center gap-1.5 px-2 py-1.5 sm:py-2 rounded-xl text-[12.5px] sm:text-[13.5px] font-bold transition-all active:scale-[0.97] ${
            active ? 'bg-white text-rose-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Icon size={15} className={`shrink-0 ${active ? 'text-rose-500' : 'text-slate-500'}`} />
          <span className="truncate">{label}</span>
          {locked && <Lock size={11} className="shrink-0 text-amber-500" />}
          {!locked && badge > 0 && (
            <span className="min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[9.5px] font-bold rounded-full flex items-center justify-center shrink-0">
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </button>
      );
    };
    return (
      <div className="bg-white px-3 py-1.5 border-b border-slate-100 shrink-0 z-40">
        <div className="flex items-center gap-1 p-1 bg-slate-100/80 rounded-2xl max-w-md mx-auto">
          {tab('matches', 'Matches', Users, 0)}
          {tab('activity', 'Activity', Clock, receivedCount)}
          {tab('messenger', 'Chat', MessageCircle, chatUnread, isLocked('chat'))}
        </div>
      </div>
    );
  };

  return (
    <div className="h-[100dvh] bg-slate-50 flex flex-col overflow-hidden relative select-none w-full">

      {/* ─── MAIN MATCHES FEED VIEW ─── */}
      {activeBottomTab === 'matches' && (
        <>
          {/* Header Bar — Glass morphism */}
          <div className="bg-white/80 backdrop-blur-xl sticky top-0 z-45 border-b border-purple-100/30 shrink-0 px-4 h-15 flex items-center justify-between shadow-[0_2px_12px_rgba(244,63,94,0.03)]">
            {isSearchOpen ? (
              <div className="flex-1 flex items-center gap-3 bg-rose-50/40 border border-rose-100/30 px-3.5 py-2 rounded-xl">
                <Search size={18} className="text-rose-450" />
                <input
                  type="text"
                  placeholder="Search matches..."
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  className="bg-transparent outline-none w-full text-[14px] text-slate-800 font-semibold"
                  autoFocus
                />
                <button onClick={() => { setSearchText(''); setIsSearchOpen(false); }} className="text-slate-400 p-0.5">
                  <X size={18} />
                </button>
              </div>
            ) : (
              <>
                {renderMatrimonialHeaderMain()}
              </>
            )}
          </div>

          {/* ─── MATRIMONIAL SUB-NAVIGATION TABS (Balanced across all devices) ─── */}
          {renderMatrimonialSubTabs()}

          {/* Scrollable feed */}
          <div ref={feedScrollRef} onScroll={checkFeedPosition} className="flex-1 overflow-y-auto pb-24 bg-slate-50 flex flex-col">
            <div className="px-4 py-3 bg-white border-b border-slate-100/80 flex items-center gap-2 overflow-x-auto scrollbar-hide shrink-0 font-sans">
              <button
                onClick={() => nav.push({ sheet: 'filter' })}
                className="px-3.5 py-1.5 rounded-full border border-slate-200 bg-white text-slate-800 text-[12.5px] font-bold flex items-center gap-1.5 shrink-0 active:scale-95 transition-transform"
              >
                <SlidersHorizontal size={14} className="text-slate-600" /> Filters
                {activeFilterCount > 0 && (
                  <span className="ml-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">{activeFilterCount}</span>
                )}
              </button>
              
              {[
                { label: 'All matches', key: 'all' },
                { label: 'Other Communities', key: 'other_community' },
                { label: 'My Community', key: 'my_community' },
                ...((dashboard?.subscription?.features?.communityFilter === true || dashboard?.subscription?.features?.allSubCommunitiesAccess === true) && (subCommunityInfo.subCommunityName || dashboard?.community?.mySubCommunity)
                  ? [{ label: 'My Sub-Community', key: 'my_subcommunity' }]
                  : []),
                { label: 'Verified', key: 'verified' },
                { label: 'Just Joined', key: 'joined' },
                { label: 'Manglik', key: 'manglik' },
                { label: 'Nearby', key: 'nearby' }
              ].filter(({ key }) => key !== 'other_community' || dashboard?.subscription?.canSeeOtherCommunities !== false).map(({ label, key }) => (
                <button
                  key={key}
                  onClick={() => {
                    // Other communities are a plan feature; offer the upgrade instead of an empty list.
                    if (key === 'other_community' && dashboard?.subscription?.canSeeOtherCommunities === false) {
                      showToast('Your plan does not include other communities. Upgrade to see them.');
                      navigate('/member/matrimonial/subscription');
                      return;
                    }
                    // "All matches" clears every pill; any other pill switches on / off
                    setActivePills(prev => (key === 'all' ? [] : prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]));
                  }}
                  className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-bold transition-all shrink-0 active:scale-95 border flex items-center gap-1 ${
                    (key === 'all' ? activePills.length === 0 : hasPill(key))
                      ? 'bg-rose-500 border-rose-500 text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-655 hover:bg-slate-50'
                  }`}
                >
                  {key === 'other_community' && <Users size={14} className={hasPill(key) ? 'text-white' : 'text-rose-500'} />}
                  {key !== 'all' && hasPill(key) && <Check size={13} className="text-white" />}
                  {label}
                </button>
              ))}
            </div>

            <div className="px-4 pt-3 pb-1 bg-white">
              <div className="flex items-center gap-3 border border-slate-200 rounded-full px-4 py-3 bg-white focus-within:border-rose-300">
                <Search size={20} className="text-slate-600 shrink-0" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder="Search by name, location, gothra, etc..."
                  className="flex-1 bg-transparent outline-none text-[14px] text-slate-800 placeholder:text-slate-400"
                />
                {searchText && (
                  <button onClick={() => setSearchText('')} className="text-slate-400"><X size={16} /></button>
                )}
              </div>
            </div>

            {showReopenSheet && (
              <ReopenProfileSheet
                onClose={() => nav.goBack()}
                onSubmit={async (data) => {
                  const res = await matrimonialMarriageService.reopenProfile(data);
                  await Promise.all([fetchMyProfile?.(), fetchDashboard?.()]);
                  nav.goBack();
                  showToast(res.data?.message || 'Your profile is active again!');
                }}
              />
            )}

            {/* ─── MARRIED / CLOSED PROFILE BANNER ─── */}
            {myProfile?.isClosed && (
              <div
                className="mx-4 mt-4 mb-2 rounded-3xl p-6 text-white relative overflow-hidden"
                style={{ background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)' }}
              >
                <div className="absolute inset-0 flex items-center justify-center opacity-5 pointer-events-none">
                  <span style={{ fontSize: '180px', lineHeight: 1 }}>💍</span>
                </div>
                <div className="relative z-10 text-center">
                  <span style={{ fontSize: '40px', lineHeight: 1, display: 'block', marginBottom: '8px' }}>💍🎊</span>
                  <h2 className="text-[18px] font-black mb-1">Congratulations!</h2>
                  <p className="text-white/80 text-[12px] font-semibold leading-relaxed">
                    Your matrimonial profile is now <strong className="text-yellow-200">closed</strong>. You have been removed from matchmaking. We wish you a happy married life!
                  </p>
                  <button
                    onClick={() => navigate('/member/matrimonial/interests')}
                    className="mt-4 px-5 py-2.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-[12px] font-bold border border-white/30 active:scale-95 transition-all"
                    id="married-view-history-btn"
                  >
                    View Your Journey 💑
                  </button>
                  {/* Marriage ended (divorce / separation / widowed) → back into matchmaking */}
                  <button
                    onClick={() => nav.push({ sheet: 'reopen' })}
                    className="block mx-auto mt-3 text-[11.5px] font-bold text-white/80 underline underline-offset-2"
                  >
                    Marriage didn't work out? Update marital status
                  </button>
                </div>
              </div>
            )}

            <div className="p-4 space-y-5 flex-1 max-w-md mx-auto w-full">
              {/* Hide matchmaking feed for married users */}
              {myProfile?.isClosed ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <span style={{ fontSize: '60px', lineHeight: 1 }} className="mb-4">🎊</span>
                  <h3 className="text-[16px] font-black text-slate-800 mb-2">You're Married! 💑</h3>
                  <p className="text-[12px] text-slate-400 font-semibold max-w-[240px] leading-relaxed">
                    Your profile is closed. You no longer appear in matchmaking or search results.
                  </p>
                  <button
                    onClick={() => nav.push({ sheet: 'reopen' })}
                    className="mt-4 px-4 py-2 rounded-xl border border-slate-200 text-[12px] font-bold text-slate-600 bg-white active:scale-95"
                  >
                    Divorced / Separated? Reopen my profile
                  </button>
                </div>
              ) : !dashboardLoading && !isMyProfileLive ? (
                <div className="flex flex-col items-center justify-center py-12 text-center px-4 bg-white rounded-3xl border border-rose-100 shadow-sm">
                  <Lock size={38} className="text-rose-400 mb-3" />
                  <h3 className="text-[16px] font-black text-slate-800 mb-2">
                    {!myProfile ? 'Create Your Matrimonial Profile' : 'Your Profile Is Not Live Yet'}
                  </h3>
                  <p className="text-[12.5px] text-slate-500 font-semibold max-w-[270px] leading-relaxed">
                    {!myProfile
                      ? 'Create your matrimonial profile and make it live before viewing other members.'
                      : 'Complete your profile (including a photo) and make it active to view other members.'}
                  </p>
                  <button
                    onClick={() => nav.push({ tab: 'my-profile', screen: 'edit-profile' })}
                    className="mt-5 px-6 py-2.5 bg-rose-500 text-white rounded-xl text-[13px] font-bold shadow-sm active:scale-95"
                  >
                    {!myProfile ? 'Create Profile' : 'Complete / Activate Profile'}
                  </button>
                </div>
              ) : (
              <>
              {!isCurrentlySubscribed && hasPaidPlans && (
                <div className="p-5 bg-gradient-to-r from-rose-50 to-pink-50 rounded-3xl text-slate-800 shadow-[0_4px_18px_rgba(244,63,94,0.06)] flex flex-col gap-3 relative overflow-hidden border border-rose-100">
                  <div className="absolute -right-6 -bottom-6 opacity-5 text-rose-500">
                    <Heart size={90} fill="currentColor" />
                  </div>
                  <div className="relative z-10">
                    <span className="bg-rose-100 text-rose-600 text-[8.5px] font-black uppercase px-2 py-0.5 rounded-full tracking-wider border border-rose-200">
                      Premium Matches
                    </span>
                    <h3 className="text-[14.5px] font-black mt-2 leading-tight text-indigo-950">Matrimonial Premium Plans</h3>
                    <p className="text-[10px] text-slate-450 font-bold leading-normal mt-1">
                      Access specialized directories, view contact details, search by gotra, and manage dual profiles!
                    </p>
                  </div>
                  <button 
                    onClick={() => navigate('/member/matrimonial/subscription')}
                    className="self-start px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-[10.5px] font-black shadow-sm active:scale-95 transition-all uppercase tracking-wider"
                  >
                    Upgrade Now
                  </button>
                </div>
              )}
              {dashboardLoading && visibleFeed.length > 0 && (
                <div className="flex items-center justify-center gap-2 text-[11.5px] font-bold text-slate-400" role="status">
                  <span className="w-3.5 h-3.5 rounded-full border-2 border-rose-300 border-t-transparent animate-spin" />
                  Updating matches…
                </div>
              )}
              {visibleFeed.length > 0 && (
                <p className="text-[12.5px] font-black text-slate-700">
                  {filteredFeed.length} {filteredFeed.length === 1 ? 'profile' : 'profiles'}
                </p>
              )}
              {visibleFeed.length > 0 ? (
                <>
                {visibleFeed.map((profile, feedIndex) => {
                  const targetProfileId = profile._id || profile.id;
                  const interestStatus = getProfileInterestStatus(profile);
                  const isAccepted = interestStatus === 'accepted';
                  const receivedPending = isAccepted ? null : getReceivedPendingInterest(profile);
                  const isReceived = !!receivedPending;
                  const isSent = !isReceived && interestStatus === 'sent';
                  const isSentOrAccepted = isAccepted || isSent;
                  const isShort = isShortlisted(targetProfileId);

                  const userRank = viewerRank(userMembership, isCurrentlySubscribed);
                  const targetRank = membershipRanks[profile.membershipTier] || 0;
                  const hasMembershipAccess = userRank >= targetRank;

                  // Connection status comes from the API-enriched profile
                  const isConnected = profile.isConnected || false;
                  const isPhotoVisible = !profile.photoBlurred || isConnected;

                  const hasAccess = hasMembershipAccess && isPhotoVisible;

                  const handleCardClick = () => {
                    if (!hasMembershipAccess) {
                      navigate('/member/matrimonial/subscription');
                      setSelectedPlanToUpgrade(profile.membershipTier);
                    } else {
                      navigate(`/member/matrimonial/${profile.id}`);
                    }
                  };

                  const getTierStyle = (tier) => {
                    if (tier === 'Pro Supreme') return 'bg-[#E53E3E] text-white';
                    if (tier === 'Pro Max') return 'bg-[#ED8936] text-white';
                    if (tier === 'Pro') return 'bg-[#3182CE] text-white';
                    return 'bg-slate-500 text-white';
                  };

                  return (
                    <div
                      key={profile.id}
                      className="bg-white rounded-[32px] overflow-hidden border border-slate-250/20 shadow-[0_8px_24px_rgba(0,0,0,0.08)] flex flex-col font-sans relative"
                    >
                      <div
                        className="relative aspect-[3/4.5] overflow-hidden bg-slate-900 cursor-pointer flex flex-col justify-end"
                        style={{ minHeight: '520px' }}
                        onClick={handleCardClick}
                      >
                        <PhotoGuard enabled={profile.photoProtection !== false && !!profile.photos?.[0]?.url} className="absolute inset-0">
                        <img
                          src={profile.photos?.[0]?.url || profile.userId?.avatar || profile.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(profile.name || 'Member')}&background=0f172a&color=fff&size=400`}
                          alt={profile.name || 'Matrimonial profile'}
                          draggable={false}
                          // The first photo loads straight away; the others only when they come near the screen
                          loading={feedIndex === 0 ? 'eager' : 'lazy'}
                          fetchPriority={feedIndex === 0 ? 'high' : 'auto'}
                          decoding="async"
                          className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 ${
                            !hasMembershipAccess ? 'blur-[3px] brightness-95 scale-105' : ''
                          }`}
                        />
                        </PhotoGuard>
                        
                        <span className="absolute top-4 left-4 z-20 pointer-events-none inline-flex min-w-7 h-7 items-center justify-center rounded-full bg-black/65 px-2 text-xs font-bold tabular-nums text-white ring-1 ring-white/30">
                          <span className="sr-only">Profile </span>{feedIndex + 1}
                          <span className="sr-only"> of {filteredFeed.length}</span>
                        </span>

                        <div className="absolute top-4 right-4 flex flex-col items-end gap-2 pointer-events-none z-10">
                          {/* Premium profile: big golden tick */}
                          {profile.isPremium && (
                            <div
                              className="w-12 h-12 rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 border-2 border-white/90 shadow-lg shadow-amber-500/40 flex items-center justify-center"
                              title="Premium profile"
                              aria-label="Premium profile"
                            >
                              <BadgeCheck size={30} className="text-white fill-amber-500" strokeWidth={2.2} />
                            </div>
                          )}
                          <div className="bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                            <Image size={12} className="text-white" />
                            <span className="text-[10px] font-black text-white">
                              {profile.photos?.length || profile.photoCount || 1}
                            </span>
                          </div>
                        </div>

                        {/* Membership Lock Overlay */}
                        {!hasMembershipAccess && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-black/35 backdrop-blur-xs z-15">
                            <EyeOff size={28} className="text-white/90 mb-3" />
                            <p className="text-white text-[13.5px] font-black leading-snug tracking-wide px-4">
                              Photo visible to paid members only
                            </p>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate('/member/matrimonial/subscription');
                                setSelectedPlanToUpgrade(profile.membershipTier);
                              }}
                              className="mt-4 px-5 py-2.5 bg-transparent hover:bg-white/10 text-white border-2 border-white rounded-full text-[12.5px] font-black tracking-wide transition-all active:scale-95"
                            >
                              Upgrade to view
                            </button>
                          </div>
                        )}

                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-36 pb-26 px-5 pointer-events-none z-5" />

                        <div className="relative z-10 px-5 pb-3 pointer-events-none flex flex-col justify-end">
                          <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
                            {/* Paid members carry the crown badge above; their package name is private */}
                            {!profile.isPremium && (
                              <span className={`px-3 py-1 text-[10px] font-black uppercase tracking-wider rounded-full shadow-sm ${getTierStyle(profile.membershipTier)}`}>
                                {profile.membershipTier}
                              </span>
                            )}
                            {profile.community && (
                              <span className="px-2.5 py-1 text-[10.5px] font-extrabold rounded-full bg-white/20 backdrop-blur-md text-white border border-white/30 shadow-sm flex items-center gap-1">
                                🏷️ {profile.community}
                              </span>
                            )}
                            {profile.headVerified && (
                              <span className="px-2.5 py-1 text-[10.5px] font-extrabold rounded-full bg-green-600 text-white border border-green-400/60 shadow-sm flex items-center gap-1" title="Verified by Samaj Head">
                                <BadgeCheck size={12} /> Head Verified
                              </span>
                            )}
                            {profile.aadhaarVerified && (
                              // Indian flag colours: saffron → white → green, navy (Ashoka Chakra) text
                              <span className="px-2.5 py-1 text-[10.5px] font-extrabold rounded-full bg-gradient-to-r from-[#FF9933] via-white to-[#138808] text-[#000080] border border-white/70 shadow-sm flex items-center gap-1" title="Aadhaar verified">
                                <ShieldCheck size={12} /> Aadhaar Verified
                              </span>
                            )}
                          </div>

                          <span className="text-[11px] text-white/80 font-bold uppercase tracking-wider">
                            {profile.activeStatus}
                          </span>

                          <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                            <h2 className="text-white text-[24px] font-black tracking-tight leading-none">
                              {profile.name ? `${profile.name}${profile.age ? `, ${profile.age}` : ''}` : (profile.age ? `${profile.age} yrs` : '')}
                            </h2>
                            {profile.headVerified && (
                              <BadgeCheck size={20} className="text-green-500 fill-white shrink-0" aria-label="Head verified" />
                            )}
                            {profile.aadhaarVerified && (
                              <ShieldCheck size={19} className="text-[#FF9933] fill-white/90 shrink-0" aria-label="Aadhaar verified" />
                            )}
                          </div>
                          
                          {[profile.height, profile.city, profile.community].some(Boolean) && (
                            <p className="text-white/85 text-[13.5px] font-bold mt-2.5 leading-none">
                              {[profile.height, profile.city, profile.community].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          
                          <p className="text-white/80 text-[12.5px] font-semibold mt-1.5 leading-none">
                            {[profile.profession, profile.income ? `Earns ${profile.income}` : null].filter(Boolean).join(' · ')}
                          </p>
                          
                          <p className="text-white/70 text-[12px] font-semibold mt-1.5 leading-none">
                            {profile.education}
                          </p>
                          {profile.managedBy && (
                            <p className="mt-1.5 text-[12px] font-semibold leading-tight text-white/90">
                              Profile managed by {profile.managedBy}
                            </p>
                          )}
                        </div>

                        <div className="relative z-10 py-4 px-4 flex justify-around items-center select-none bg-transparent">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isAccepted) {
                                openChatWithProfile(profile._id || profile.id);
                              } else if (isReceived) {
                                handleInterestResponse(receivedPending._id, 'accept');
                              } else if (isSent) {
                                showToast('Interest already sent and is pending! 💕');
                              } else {
                                handleInterest(profile);
                              }
                            }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                              isAccepted
                                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/40 ring-2 ring-emerald-300'
                                : isReceived && receivedPending.isSuper
                                ? 'bg-gradient-to-br from-amber-400 to-yellow-500 text-amber-950 shadow-lg shadow-amber-500/40 ring-2 ring-amber-200'
                                : isReceived
                                ? 'bg-rose-500 text-white shadow-lg shadow-rose-500/40 ring-2 ring-rose-300'
                                : isSent
                                ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/30'
                                : 'bg-[#9E2045] text-white hover:bg-[#B82B55]'
                            }`}>
                              {isAccepted ? (
                                <CheckCheck size={22} strokeWidth={2.8} />
                              ) : isReceived && receivedPending.isSuper ? (
                                <Star size={20} fill="currentColor" />
                              ) : isReceived ? (
                                <Heart size={20} fill="currentColor" />
                              ) : isSent ? (
                                <Check size={20} strokeWidth={2.8} />
                              ) : (
                                <Mail size={20} />
                              )}
                            </div>
                            <span className={`text-[10px] tracking-wide ${
                              isSentOrAccepted ? 'font-black text-emerald-400' : isReceived && receivedPending.isSuper ? 'font-black text-amber-300' : 'font-bold text-white'
                            }`}>
                              {isAccepted ? 'Accepted' : isReceived ? (receivedPending.isSuper ? 'Accept ⭐' : 'Accept') : isSent ? 'Sent' : 'Interest'}
                            </span>
                          </button>

                          <button
                            onClick={(e) => { e.stopPropagation(); handleShortlist(profile.id); }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all`}>
                              <Star size={20} className={isShort ? 'text-amber-400 fill-amber-400' : 'text-white'} />
                            </div>
                            <span className="text-[10px] font-bold text-white tracking-wide">Shortlist</span>
                          </button>

                          <button
                            onClick={(e) => { e.stopPropagation(); handleIgnore(profile.id); }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                              <X size={20} />
                            </div>
                            <span className="text-[10px] font-bold text-white tracking-wide">Ignore</span>
                          </button>

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isConnected) {
                                openChatWithProfile(profile._id);
                              } else {
                                showToast("Connection pending. You can message once they accept your interest!");
                              }
                            }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                              <MessageCircle size={20} />
                            </div>
                            <span className="text-[10px] font-bold text-white tracking-wide">Chat</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {hasMoreFeed && (
                  <button
                    type="button"
                    onClick={showMoreFeed}
                    className="w-full rounded-full bg-rose-50 py-3 text-sm font-bold text-rose-700"
                  >
                    Show more profiles
                  </button>
                )}
                </>
              ) : dashboardLoading ? (
                // Still loading: placeholders, not "No matching profiles"
                <div className="space-y-5" role="status" aria-label="Loading matches">
                  {[0, 1].map(i => (
                    <div key={i} className="bg-white rounded-[32px] overflow-hidden border border-slate-200/60 shadow-[0_8px_24px_rgba(0,0,0,0.06)] animate-pulse">
                      <div className="bg-slate-200" style={{ minHeight: '520px' }} />
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-20 px-6 text-center">
                  <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mb-4 text-slate-400 font-sans">
                    <ShieldAlert size={28} />
                  </div>
                  <h3 className="text-[15px] font-black text-slate-800">No matching profiles left</h3>
                  <p className="text-[12px] text-slate-400 max-w-[200px] mt-1 font-semibold leading-relaxed">
                    Try resetting active filter parameters or check back later for new profiles.
                  </p>
                </div>
              )}
              </>
              )}
            </div>
          </div>
        </>
      )}

      {/* ─── ACTIVITY HUB VIEW (Matches reference Image 2) ─── */}
      {activeBottomTab === 'activity' && currentSubView === null && (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
          {/* Header — same as the Matches tab */}
          {renderMatrimonialHeader()}

          {renderMatrimonialSubTabs()}

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5 pb-28">
            {/* Stat Cards (Cloned from Image 2) */}
            <div className="flex gap-2.5">
              {/* Profile Visits Card */}
              <div 
                onClick={() => nav.push({ view: 'visits' })}
                className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-200/50 shadow-[0_2px_8px_rgba(0,0,0,0.03)] text-center cursor-pointer active:scale-95 transition-all"
              >
                <span className="text-[26px] font-black text-indigo-600 leading-none flex items-center justify-center gap-1">
                  {visitorsLocked || isLocked('visitorHistory') ? <Lock size={20} className="text-amber-500" /> : visitorsTotal}
                </span>
                <span className="text-[11.5px] font-bold text-slate-650 mt-1.5 block leading-tight">Profile<br/>Visits</span>
              </div>

              {/* Shortlisted Profiles Card */}
              <div 
                onClick={() => nav.push({ view: 'shortlisted' })}
                className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-200/50 shadow-[0_2px_8px_rgba(0,0,0,0.03)] text-center cursor-pointer active:scale-95 transition-all"
              >
                <span className="text-[26px] font-black text-amber-500 block leading-none">{dashboard?.shortlist ?? 0}</span>
                <span className="text-[11.5px] font-bold text-slate-650 mt-1.5 block leading-tight">Shortlisted<br/>Profiles</span>
              </div>

              {/* Contact Views Card */}
              <div 
                onClick={() => nav.push({ view: 'contacts' })}
                className="flex-1 bg-white rounded-2xl p-3.5 border border-slate-200/50 shadow-[0_2px_8px_rgba(0,0,0,0.03)] text-center cursor-pointer active:scale-95 transition-all"
              >
                <span className="text-[26px] font-black text-emerald-600 leading-none flex items-center justify-center">
                  {isLocked('contactDetailsAccess') ? <Lock size={20} className="text-amber-500" /> : 0}
                </span>
                <span className="text-[11.5px] font-bold text-slate-650 mt-1.5 block leading-tight">Contact<br/>Views</span>
              </div>
            </div>

            {/* Interests Section */}
            <div>
              <div className="flex justify-between items-center mb-3">
                <h3 className="text-[15px] font-black text-slate-800">Interests</h3>
                <button 
                  onClick={() => nav.push({ view: 'interests' })}
                  className="text-[12px] font-extrabold text-rose-500 hover:text-rose-600"
                >
                  View All
                </button>
              </div>

              {/* Horizontal Pill subtabs */}
              <div className="flex gap-2 mb-4 overflow-x-auto scrollbar-hide" data-swipe-block="true">
                {[
                  { key: 'Received', label: `Received (${receivedCount})` },
                  { key: 'Accepted', label: `Accepted (${acceptedCount})` },
                  { key: 'Sent', label: `Sent (${sentCount})` }
                ].map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => nav.setList(tab.key)}
                    className={`px-4.5 py-2 rounded-full border text-[12px] font-bold shrink-0 transition-all ${
                      activityInterestTab === tab.key
                        ? 'border-rose-500 bg-rose-50 text-rose-600 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-650 hover:border-slate-350'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Declined / cancelled interests (Jeevansathi-style) */}
              <button
                onClick={() => navigate('/member/matrimonial/declined')}
                className="-mt-1.5 mb-3.5 text-[12px] font-bold text-slate-500 hover:text-rose-600 flex items-center gap-1"
              >
                Declined / Cancelled interests <ChevronRight size={14} />
              </button>

              {/* Dynamic list rendering or Spotlight fallback */}
              {activeList.length > 0 ? (
                // One below another: the page itself scrolls through the profiles
                <div className="flex flex-col items-center gap-4">
                  {activeList.map(item => {
                    const otherProfile = item.senderProfile || item.receiverProfile;
                    const profileId = otherProfile?._id || item._id || item.id;
                    const interestId = item._id || item.id;
                    return (
                      <div
                        key={interestId}
                        className="w-full max-w-[380px]"
                      >
                        <InterestProfileCard
                          item={item}
                          tab={activityInterestTab}
                          onOpen={() => navigate(`/member/matrimonial/${profileId}`)}
                          onAccept={() => handleInterestResponse(interestId, 'accept')}
                          onDecline={() => handleInterestResponse(interestId, 'decline')}
                          onChat={() => openChatWithProfile(profileId)}
                          onCancel={async () => {
                            if (!window.confirm('Cancel this interest?')) return;
                            const result = await cancelInterestAPI(interestId);
                            if (result.success) showToast('Interest request cancelled.');
                            else showToast(result.error || 'Could not cancel interest.');
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
              ) : (
                /* Spotlight empty state card box (Cloned from Image 2) */
                <div className="bg-white rounded-3xl border border-slate-200/50 p-6 text-center shadow-[0_4px_16px_rgba(0,0,0,0.03)]">
                  {/* Illustration cards mock stack */}
                  <div className="flex justify-center items-center gap-1.5 mb-5 select-none pointer-events-none">
                    <div className="w-10 h-14 bg-rose-50 border border-rose-100 rounded-lg transform -rotate-12 opacity-60 flex items-center justify-center text-rose-350">
                      <User size={16} />
                    </div>
                    <div className="w-12 h-16 bg-rose-100/50 border-2 border-rose-200 rounded-xl shadow-md z-10 flex flex-col justify-end p-1">
                      <div className="w-2 h-2 bg-emerald-400 rounded-full mb-1 border border-white" />
                    </div>
                    <div className="w-10 h-14 bg-rose-50 border border-rose-100 rounded-lg transform rotate-12 opacity-60 flex items-center justify-center text-rose-350">
                      <User size={16} />
                    </div>
                  </div>

                  <h4 className="text-[14.5px] font-black text-slate-800">
                    Receive interest with Spotlight!
                  </h4>
                  
                  <p className="text-[12px] text-slate-500 font-semibold mt-1.5 leading-relaxed max-w-[260px] mx-auto">
                    Remain on top of the list and increase your chances of receiving more interests
                  </p>

                  <button 
                    onClick={() => {
                      navigate('/member/matrimonial/subscription');
                      setSelectedPlanToUpgrade('Pro Supreme');
                    }}
                    className="mt-4 text-[12.5px] font-black text-rose-500 hover:text-rose-600 select-none block mx-auto active:scale-95"
                  >
                    Tell me more
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─── SUBVIEW 1: PROFILE VISITS PAGE (Cloned from Images 1 & 3) ─── */}
      {currentSubView === 'visits' && (
        <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden font-sans">
          {/* Header Bar — Glass morphism */}
          <div className="bg-white/80 backdrop-blur-xl border-b border-purple-100/30 px-4 h-14 flex items-center gap-3 sticky top-0 z-35 shrink-0 shadow-[0_2px_12px_rgba(244,63,94,0.02)]">
            <button onClick={() => nav.goBack()} className="w-8 h-8 rounded-xl bg-gray-50 flex items-center justify-center text-slate-800 hover:bg-rose-50 hover:text-rose-600 transition-colors press-scale">
              <ArrowLeft size={18} strokeWidth={2.5} />
            </button>
            <h1 className="text-[17px] font-bold text-text-primary tracking-tight">Profile Visits</h1>
          </div>

          {/* Sub-tabs */}
          <div className="flex border-b border-slate-100 bg-white shrink-0">
            <button
              onClick={() => nav.setList('visitors')}
              className={`flex-1 py-3.5 text-center text-[12px] font-extrabold tracking-wider uppercase relative ${
                visitsTab === 'visitors' ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              Profile Visitors{visitorsLocked ? '' : ` (${visitorsTotal})`}
              {visitsTab === 'visitors' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
            </button>
            <button
              onClick={() => nav.setList('visited')}
              className={`flex-1 py-3.5 text-center text-[12px] font-extrabold tracking-wider uppercase relative ${
                visitsTab === 'visited' ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              Profiles I Visited ({dynamicVisited.length})
              {visitsTab === 'visited' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
            </button>
          </div>

          {/* List Scroll Area */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {visitsTab === 'visitors' ? (
              <div className="space-y-6">
                {dynamicVisitors.length === 0 && (
                  <div className="text-center py-16 px-6">
                    <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 flex items-center justify-center mb-3">
                      {visitorsLocked ? <Lock size={22} className="text-rose-500" /> : <Eye size={22} className="text-rose-500" />}
                    </div>
                    <p className="text-[14px] font-bold text-slate-700">
                      {visitorsLocked ? 'See who visited your profile' : 'No visitors yet'}
                    </p>
                    <p className="text-[12px] text-slate-400 mt-1">
                      {visitorsLocked
                        ? 'Upgrade your plan to see members who viewed your profile.'
                        : "When someone views your profile, they'll show up here."}
                    </p>
                    {visitorsLocked && (
                      <button
                        onClick={() => navigate('/member/matrimonial/subscription')}
                        className="mt-4 px-5 py-2.5 bg-rose-500 text-white rounded-full text-[12.5px] font-black active:scale-95"
                      >
                        Upgrade to view
                      </button>
                    )}
                  </div>
                )}
                {dynamicVisitors.map((visitor) => visitor.noProfile ? (
                  <div key={visitor.key} className="bg-white rounded-2xl border border-slate-200/60 shadow-sm p-4 flex items-center gap-3">
                    <img
                      src={visitor.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(visitor.name)}&background=f43f5e&color=fff&size=128`}
                      alt={visitor.name}
                      className="w-14 h-14 rounded-full object-cover border border-slate-200"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-black text-slate-800 truncate">{visitor.name}</p>
                      <p className="text-[11.5px] text-slate-400 font-semibold mt-0.5">
                        Visited {visitor.visitedDate}{visitor.visitCount > 1 ? ` · ${visitor.visitCount} times` : ''}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">No matrimonial profile yet</p>
                    </div>
                  </div>
                ) : (
                  <div key={visitor.key} className="bg-white rounded-[32px] overflow-hidden border border-slate-200/40 shadow-md relative">
                    <div className="relative aspect-[3/4.5] overflow-hidden bg-slate-900 cursor-pointer flex flex-col justify-end" style={{ minHeight: '480px' }}>
                      {/* Photo base */}
                      <img
                        src={visitor.photos?.[0]?.url || visitor.userId?.avatar || visitor.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(visitor.name || 'User')}&background=0f172a&color=fff&size=400`}
                        alt={visitor.name}
                        className={`absolute inset-0 w-full h-full object-cover transition-all duration-300 ${
                          visitor.requiresUpgrade || visitor.photoBlurred ? 'blur-[3px] brightness-95 scale-105' : ''
                        }`}
                      />
                      
                      {/* If requires upgrade, show locked blur overlay */}
                      {visitor.requiresUpgrade ? (
                        <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 bg-black/35 backdrop-blur-xs z-15">
                          <Lock size={28} className="text-white/90 mb-3" />
                          <p className="text-white text-[13.5px] font-black leading-snug tracking-wide px-4">
                            Photo visible to paid members only
                          </p>
                          <button
                            onClick={() => navigate('/member/matrimonial/subscription')}
                            className="mt-4 px-5 py-2.5 bg-transparent hover:bg-white/10 text-white border-2 border-white rounded-full text-[12.5px] font-black tracking-wide transition-all active:scale-95"
                          >
                            Upgrade to view
                          </button>
                        </div>
                      ) : null}

                      {/* Header Badge: Visited Time */}
                      <div className="absolute top-4 left-4 text-white text-[11.5px] font-extrabold tracking-wide text-left bg-black/35 backdrop-blur-xs px-2.5 py-1.5 rounded-lg z-10">
                        Visited {visitor.visitedDate}
                      </div>

                      {/* Top Right Photo Count Badge */}
                      <div className="absolute top-4 right-4 bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 pointer-events-none z-10">
                        <Image size={12} className="text-white" />
                        <span className="text-[10px] font-black text-white">
                          {visitor.photoCount}
                        </span>
                      </div>

                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-36 pb-26 px-5 z-5" />

                      {/* Text parameters on top of the image */}
                      <div className="relative z-10 px-5 pb-3 pointer-events-none">
                        <span className="text-[11px] text-white/80 font-bold uppercase tracking-wider">
                          {visitor.activeStatus}
                        </span>
                        <h2 className="text-white text-[23px] font-black mt-1 leading-none">
                          {visitor.requiresUpgrade ? 'XXXXX' : visitor.name}{visitor.age ? `, ${visitor.age}` : ''}
                        </h2>
                        <p className="text-white/80 text-[13px] font-bold mt-2 leading-none">
                          {visitor.height} · {visitor.city} · {visitor.community}
                        </p>
                        <p className="text-white/85 text-[12.5px] font-semibold mt-1.5 leading-none">
                          {visitor.profession} · {visitor.income}
                        </p>
                        <p className="text-white/70 text-[12px] font-semibold mt-1.5 leading-none">
                          {visitor.education}
                        </p>
                      </div>


                      {/* Action Circle overlays */}
                      <div className="relative z-10 py-4 px-4 flex justify-around items-center select-none bg-transparent">
                        {(() => {
                          const status = getProfileInterestStatus(visitor);
                          const isVisAccepted = status === 'accepted';
                          const visReceived = isVisAccepted ? null : getReceivedPendingInterest(visitor);
                          const isVisSent = !visReceived && status === 'sent';
                          const isVisSentOrAccepted = isVisAccepted || isVisSent;

                          return (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                if (isVisAccepted) {
                                  openChatWithProfile(visitor._id || visitor.id);
                                } else if (visReceived) {
                                  handleInterestResponse(visReceived._id, 'accept');
                                } else if (isVisSent) {
                                  showToast('Interest already sent and is pending! 💕');
                                } else {
                                  handleInterest(visitor);
                                }
                              }}
                              className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                            >
                              <div className={`w-12 h-12 rounded-full flex items-center justify-center transition-all ${
                                isVisAccepted
                                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/40 ring-2 ring-emerald-300'
                                  : isVisSent
                                  ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/30'
                                  : 'bg-[#9E2045] text-white hover:bg-[#B82B55]'
                              }`}>
                                {isVisAccepted ? (
                                  <CheckCheck size={22} strokeWidth={2.8} />
                                ) : isVisSent ? (
                                  <Check size={20} strokeWidth={2.8} />
                                ) : (
                                  <Mail size={20} />
                                )}
                              </div>
                              <span className={`text-[10px] tracking-wide ${
                                isVisSentOrAccepted ? 'font-black text-emerald-400' : 'font-bold text-white'
                              }`}>
                                {isVisAccepted ? 'Accepted' : visReceived ? 'Accept' : isVisSent ? 'Sent' : 'Interest'}
                              </span>
                            </button>
                          );
                        })()}
                        
                        <button
                          onClick={(e) => { e.stopPropagation(); handleShortlist(visitor.id); }}
                          className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                        >
                          <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                            <Star size={20} className={isShortlisted(visitor.id) ? 'text-amber-400 fill-amber-400' : 'text-white'} />
                          </div>
                          <span className="text-[10px] font-bold text-white tracking-wide">Shortlist</span>
                        </button>
                        
                        <button
                          onClick={(e) => { e.stopPropagation(); handleIgnore(visitor.id); }}
                          className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                        >
                          <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                            <X size={20} />
                          </div>
                          <span className="text-[10px] font-bold text-white tracking-wide">Ignore</span>
                        </button>
                        
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!visitor.requiresUpgrade) {
                              openChatWithProfile(visitor._id);
                            } else {
                              showToast('Upgrade to chat with this profile!');
                            }
                          }}
                          className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                        >
                          <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                            <MessageCircle size={20} />
                          </div>
                          <span className="text-[10px] font-bold text-white tracking-wide">Chat</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-6">
                {dynamicVisited.length > 0 ? (
                  dynamicVisited.map((visited) => (
                    <div key={visited.id} className="bg-white rounded-[32px] overflow-hidden border border-slate-200/40 shadow-md relative">
                      <div className="relative aspect-[3/4.5] overflow-hidden bg-slate-900 cursor-pointer flex flex-col justify-end" style={{ minHeight: '480px' }}>
                        
                        {/* Dynamic background photo */}
                        <img
                          src={visited.photos?.[0]?.url || visited.userId?.avatar || visited.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(visited.name || 'User')}&background=0f172a&color=fff&size=400`}
                          alt={visited.name}
                          className="absolute inset-0 w-full h-full object-cover"
                        />
                        
                        <div className="absolute top-4 left-4 text-white text-[11.5px] font-extrabold tracking-wide text-left bg-black/30 backdrop-blur-xs px-2.5 py-1.5 rounded-lg z-10">
                          Visited on {visited.visitedDate}
                        </div>

                        {/* Top Right Photo Count Badge */}
                        <div className="absolute top-4 right-4 bg-black/45 backdrop-blur-xs px-2.5 py-1 rounded-lg flex items-center gap-1.5 pointer-events-none z-10">
                          <Image size={12} className="text-white" />
                          <span className="text-[10px] font-black text-white">
                            {visited.photos?.length || visited.photoCount || 1}
                          </span>
                        </div>

                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/60 to-transparent pt-36 pb-26 px-5 z-5" />

                        {/* Text parameters on top of the image */}
                        <div className="relative z-10 px-5 pb-3 pointer-events-none">
                          <span className="text-[11.5px] text-white/80 font-bold uppercase tracking-wider">
                            {visited.activeStatus}
                          </span>
                          <h2 className="text-white text-[23px] font-black mt-1 leading-none">
                            {visited.name}{visited.age ? `, ${visited.age}` : ''}
                          </h2>
                          <p className="text-white/80 text-[13px] font-bold mt-2 leading-none">
                            {visited.height} · {visited.city} · {visited.community}
                          </p>
                          <p className="text-white/85 text-[12.5px] font-semibold mt-1.5 leading-none">
                            {visited.profession} · {visited.income}
                          </p>
                          <p className="text-white/70 text-[12px] font-semibold mt-1.5 leading-none">
                            {visited.education}
                          </p>
                        </div>


                        {/* Action Circular Buttons (Chat, Contact, Cancel) */}
                        <div className="relative z-10 py-4 px-4 flex justify-around items-center select-none bg-transparent">
                          {/* Chat */}
                          <button
                            onClick={(e) => { e.stopPropagation(); openChatWithProfile(visited._id); }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                              <MessageCircle size={20} />
                            </div>
                            <span className="text-[10px] font-bold text-white tracking-wide">Chat</span>
                          </button>

                          {/* Contact details */}
                          <button
                            onClick={(e) => { e.stopPropagation(); showToast(`Opening contact phone for ${visited.name}`); }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                              <Phone size={20} />
                            </div>
                            <span className="text-[10px] font-bold text-white tracking-wide">Contact</span>
                          </button>

                          {/* Cancel visited */}
                          <button
                            onClick={(e) => { e.stopPropagation(); nav.goBack(); }}
                            className="flex flex-col items-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                          >
                            <div className="w-12 h-12 rounded-full flex items-center justify-center bg-black/40 backdrop-blur-xs text-white hover:bg-black/50 transition-all">
                              <X size={20} />
                            </div>
                            <span className="text-[10px] font-bold text-white tracking-wide">Cancel</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-16 text-slate-400 font-bold text-sm bg-white rounded-3xl border border-slate-200/50 p-6 shadow-sm">
                    No recently viewed profiles.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── SUBVIEW 2: CONTACT VIEWS PAGE (Cloned from Image 4) ─── */}
      {currentSubView === 'contacts' && isLocked('contactDetailsAccess') && (
        <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden font-sans">
          <div className="bg-white/80 backdrop-blur-xl border-b border-purple-100/30 px-4 h-14 flex items-center gap-3 shrink-0">
            <button onClick={() => nav.goBack()} className="w-8 h-8 rounded-xl bg-gray-50 flex items-center justify-center text-slate-800">
              <ArrowLeft size={18} strokeWidth={2.5} />
            </button>
            <h1 className="text-[17px] font-bold text-text-primary tracking-tight">Contact Views</h1>
          </div>
          <div className="flex-1 overflow-y-auto bg-white">
            <PlanLockScreen
              title="Contact details are locked"
              description="See phone numbers of your matches and who viewed your contact. Upgrade your plan to unlock contact details."
            />
          </div>
        </div>
      )}

      {currentSubView === 'contacts' && !isLocked('contactDetailsAccess') && (
        <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden font-sans">
          {/* Header Bar — Glass morphism */}
          <div className="bg-white/80 backdrop-blur-xl border-b border-purple-100/30 px-4 h-14 flex items-center gap-3 sticky top-0 z-35 shrink-0 shadow-[0_2px_12px_rgba(244,63,94,0.02)]">
            <button onClick={() => nav.goBack()} className="w-8 h-8 rounded-xl bg-gray-50 flex items-center justify-center text-slate-800 hover:bg-rose-50 hover:text-rose-600 transition-colors press-scale">
              <ArrowLeft size={18} strokeWidth={2.5} />
            </button>
            <h1 className="text-[17px] font-bold text-text-primary tracking-tight">Contact Views</h1>
          </div>

          {/* Subtabs */}
          <div className="flex border-b border-slate-100 bg-white shrink-0">
            <button
              onClick={() => nav.setList('contacts-i-viewed')}
              className={`flex-1 py-3.5 text-center text-[12px] font-extrabold tracking-wider uppercase relative ${
                contactsTab === 'contacts-i-viewed' ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              Contacts I Viewed
              {contactsTab === 'contacts-i-viewed' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
            </button>
            <button
              onClick={() => nav.setList('viewed-my')}
              className={`flex-1 py-3.5 text-center text-[12px] font-extrabold tracking-wider uppercase relative ${
                contactsTab === 'viewed-my' ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              Viewed My Contact
              {contactsTab === 'viewed-my' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
            </button>
          </div>

          {/* Pink Alert Banner & Empty state layout (Cloned from Image 4) */}
          <div className="flex-1 bg-white p-4 flex flex-col overflow-y-auto">
            {(() => {
              const isOfMe = contactsTab === 'viewed-my';
              const data = isOfMe ? contactViewsOfMe : (contactsIViewed ? { items: contactsIViewed, total: contactsIViewed.length, locked: false } : null);
              if (data === null) {
                return <p className="text-slate-400 text-center py-10 font-semibold text-[13px]">Loading...</p>;
              }
              if (isOfMe && data.locked && data.total > 0) {
                return (
                  <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                    <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 flex items-center justify-center mb-3">
                      <Lock size={22} className="text-rose-500" />
                    </div>
                    <p className="text-[14px] font-bold text-slate-700">
                      {data.total} {data.total === 1 ? 'person has' : 'people have'} viewed your contact
                    </p>
                    <p className="text-[12px] text-slate-400 mt-1 max-w-[260px] mx-auto">Upgrade your plan to see who they are.</p>
                    <button onClick={() => navigate('/member/matrimonial/subscription')}
                      className="mt-4 px-5 py-2.5 bg-rose-500 text-white rounded-full text-[12.5px] font-black active:scale-95">
                      Upgrade to view
                    </button>
                  </div>
                );
              }
              if (data.items.length > 0) {
                return (
                  <div className="space-y-3">
                    {data.items.map(item => (
                      <ShortlistRow
                        key={item._id}
                        profile={item.profileId}
                        date={item.viewedAt}
                        dateLabel={isOfMe ? 'Viewed your contact on' : 'You viewed on'}
                        onOpen={() => navigate(`/member/matrimonial/${item.profileId._id}`)}
                      />
                    ))}
                  </div>
                );
              }
              return (
                <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                  <div className="w-20 h-20 bg-rose-50/50 rounded-full flex items-center justify-center mb-6 relative">
                    <div className="w-14 h-14 bg-rose-100 rounded-2xl flex items-center justify-center text-rose-500 shadow-sm">
                      <PhoneCall size={24} />
                    </div>
                  </div>
                  <h4 className="text-[15px] font-black text-slate-850">
                    {isOfMe ? 'No one has viewed your contact yet' : "You haven't viewed any contacts yet"}
                  </h4>
                  <p className="text-[12px] text-slate-400 font-semibold mt-2 leading-relaxed max-w-[260px] mx-auto">
                    {isOfMe
                      ? 'When a match you are connected with views your contact details, they appear here.'
                      : 'When you call a connected match from their profile, they appear here.'}
                  </p>
                </div>
              );
            })()}

            {/* Old static placeholder (kept hidden) */}
            <div className="hidden">
              <div className="w-20 h-20 bg-rose-50/50 rounded-full flex items-center justify-center mb-6 relative">
                <div className="w-14 h-14 bg-rose-100 rounded-2xl flex items-center justify-center text-rose-500 shadow-sm">
                  <PhoneCall size={24} />
                </div>
                <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-white rounded-full flex items-center justify-center shadow-md">
                  <Search size={14} className="text-slate-700 stroke-[3]" />
                </div>
              </div>

              <h4 className="text-[15px] font-black text-slate-850">
                Find out who viewed your contact
              </h4>
              
              <p className="text-[12px] text-slate-400 font-semibold mt-2 leading-relaxed max-w-[260px] mx-auto">
                Discover & connect with matches who looked up your contact details
              </p>

              <button
                onClick={() => navigate('/member/matrimonial/subscription')}
                className="mt-6 text-[13px] font-black text-rose-500 hover:text-rose-600 block active:scale-95"
              >
                Upgrade Membership
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── SUBVIEW 3: SHORTLISTED LISTS (Cloned from Image 5) ─── */}
      {currentSubView === 'shortlisted' && (
        <div className="flex-1 flex flex-col bg-slate-50 overflow-hidden font-sans">
          {/* Header Bar — Glass morphism */}
          <div className="bg-white/80 backdrop-blur-xl border-b border-purple-100/30 px-4 h-14 flex items-center gap-3 sticky top-0 z-35 shrink-0 shadow-[0_2px_12px_rgba(244,63,94,0.02)]">
            <button onClick={() => nav.goBack()} className="w-8 h-8 rounded-xl bg-gray-50 flex items-center justify-center text-slate-800 hover:bg-rose-50 hover:text-rose-600 transition-colors press-scale">
              <ArrowLeft size={18} strokeWidth={2.5} />
            </button>
            <h1 className="text-[17px] font-bold text-text-primary tracking-tight">Shortlisted</h1>
          </div>

          {/* Subtabs */}
          <div className="flex border-b border-slate-100 bg-white shrink-0">
            <button
              onClick={() => nav.setList('they-shortlisted')}
              className={`flex-1 py-3.5 text-center text-[12px] font-extrabold tracking-wider uppercase relative ${
                shortlistTab === 'they-shortlisted' ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              They Shortlisted{shortlistedMe ? ` (${shortlistedMe.total})` : ''}
              {shortlistTab === 'they-shortlisted' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
            </button>
            <button
              onClick={() => nav.setList('i-shortlisted')}
              className={`flex-1 py-3.5 text-center text-[12px] font-extrabold tracking-wider uppercase relative ${
                shortlistTab === 'i-shortlisted' ? 'text-slate-800' : 'text-slate-400'
              }`}
            >
              I Shortlisted{myShortlist ? ` (${myShortlist.length})` : ''}
              {shortlistTab === 'i-shortlisted' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
            </button>
          </div>

          {/* List or Empty states */}
          <div className="flex-1 bg-white p-4 flex flex-col overflow-y-auto">
            {shortlistTab === 'they-shortlisted' && shortlistedMe === null ? (
              <p className="text-slate-400 text-center py-10 font-semibold text-[13px]">Loading...</p>
            ) : shortlistTab === 'they-shortlisted' && shortlistedMe.locked && shortlistedMe.total > 0 ? (
              /* Plan without visitor history: how many, not who */
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                <div className="w-14 h-14 mx-auto rounded-full bg-rose-50 flex items-center justify-center mb-3">
                  <Lock size={22} className="text-rose-500" />
                </div>
                <p className="text-[14px] font-bold text-slate-700">
                  {shortlistedMe.total} {shortlistedMe.total === 1 ? 'person has' : 'people have'} shortlisted you
                </p>
                <p className="text-[12px] text-slate-400 mt-1 max-w-[260px] mx-auto">Upgrade your plan to see who they are.</p>
                <button
                  onClick={() => navigate('/member/matrimonial/subscription')}
                  className="mt-4 px-5 py-2.5 bg-rose-500 text-white rounded-full text-[12.5px] font-black active:scale-95"
                >
                  Upgrade to view
                </button>
              </div>
            ) : shortlistTab === 'they-shortlisted' && shortlistedMe.items.length > 0 ? (
              <div className="space-y-3">
                {shortlistedMe.items.map(item => (
                  <ShortlistRow
                    key={item._id}
                    profile={item.profileId}
                    date={item.shortlistedAt}
                    dateLabel="Shortlisted you on"
                    onOpen={() => navigate(`/member/matrimonial/${item.profileId._id}`)}
                  />
                ))}
              </div>
            ) : shortlistTab === 'they-shortlisted' ? (
              /* Nobody yet: tips to get noticed */
              <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
                <div className="w-20 h-20 bg-rose-50/50 rounded-full flex items-center justify-center mb-6 relative">
                  <div className="w-14 h-14 bg-rose-100 rounded-2xl flex items-center justify-center text-rose-500 shadow-sm">
                    <Star size={24} fill="currentColor" />
                  </div>
                </div>

                <h4 className="text-[15px] font-black text-slate-850">
                  Get noticed by the right people!
                </h4>
                
                <p className="text-[12px] text-slate-400 font-semibold mt-2 leading-relaxed max-w-[260px] mx-auto">
                  Boost the possibility of getting shortlisted by ensuring that your profile is updated
                </p>

                <button
                  onClick={() => nav.push({ tab: 'my-profile', screen: 'edit-profile' })}
                  className="mt-6 text-[13px] font-black text-rose-500 hover:text-rose-600 block active:scale-95"
                >
                  Update profile
                </button>
              </div>
            ) : (
              /* Profiles I shortlisted */
              <div className="space-y-3">
                {myShortlist === null ? (
                  <p className="text-slate-400 text-center py-10 font-semibold text-[13px]">Loading...</p>
                ) : myShortlist.length > 0 ? (
                  myShortlist.map(item => (
                    <ShortlistRow
                      key={item._id}
                      profile={item.profileId}
                      date={item.createdAt}
                      dateLabel="Shortlisted on"
                      onOpen={() => navigate(`/member/matrimonial/${item.profileId._id}`)}
                      onRemove={() => {
                        setMyShortlist(list => (list || []).filter(i => i._id !== item._id));
                        toggleShortlist(item.profileId._id);
                      }}
                    />
                  ))
                ) : (
                  <div className="text-center py-10">
                    <p className="text-slate-400 font-semibold text-[13px]">You haven't shortlisted any matches yet.</p>
                    <p className="text-slate-400 text-[12px] mt-1">Tap the star on a profile to save it here.</p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── ALL INTERESTS (Activity → View All) — same fixed header & tabs on top ─── */}
      {activeBottomTab === 'activity' && currentSubView === 'interests' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50">
          {renderMatrimonialHeader()}

          {renderMatrimonialSubTabs()}

          <div className="flex-1 overflow-y-auto pb-24">
            <div className="px-4 pt-3 flex items-center gap-2">
              <button
                onClick={() => nav.goBack()}
                aria-label="Back to Activity"
                className="w-8 h-8 rounded-xl bg-white border border-slate-100 flex items-center justify-center text-slate-800 hover:bg-rose-50 hover:text-rose-600 transition-colors press-scale"
              >
                <ArrowLeft size={16} />
              </button>
              <h2 className="text-[15px] font-black text-slate-800">All Interests</h2>
            </div>
            <InterestsPage isHub />
          </div>
        </div>
      )}

      {/* ─── MESSENGER VIEW (Cloned from Images 1 & 2) ─── */}
      {activeBottomTab === 'messenger' && isLocked('chat') && (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 font-sans">
          {renderMatrimonialHeader()}
          {renderMatrimonialSubTabs()}
          <div className="flex-1 overflow-y-auto pb-28">
            <PlanLockScreen
              title="Chat is a premium feature"
              description="Message your matches directly once you upgrade. Your accepted interests will be waiting here."
            />
          </div>
        </div>
      )}

      {activeBottomTab === 'messenger' && !isLocked('chat') && (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 font-sans">
          {/* Header — same as the Matches tab */}
          {renderMatrimonialHeader()}

          {renderMatrimonialSubTabs()}

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-6 pb-28">
            
            {/* Online Matches Section (Image 1) */}
            <div>
              <div className="flex justify-between items-center mb-1">
                <div className="flex items-center gap-2">
                  <h3 className="text-[15px] font-black text-slate-800">Your Matches</h3>
                  <span className="text-[12px] font-bold text-slate-400">{onlineMatchInterests.length}</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 font-semibold mb-4 leading-none">
                Initiate a chat with your matches to get faster response
              </p>

              {/* Horizontal Scroll list */}
              <div className="flex gap-4 overflow-x-auto scrollbar-hide py-2" data-swipe-block="true">
                {onlineMatchInterests.map((interest) => {
                  const otherUser = String(interest.senderId?._id || interest.senderId) === String(currentUser?._id || currentUser?.id)
                    ? interest.receiverId 
                    : interest.senderId;
                  if (!otherUser) return null;
                  return (
                    <div 
                      key={interest._id} 
                      onClick={() => openChatWithProfile(otherUser._id)}
                      className="flex flex-col items-center gap-1.5 cursor-pointer shrink-0 active:scale-95 transition-transform"
                    >
                      <div className="w-13 h-13 rounded-full bg-slate-200 border-2 border-slate-100 flex items-center justify-center text-slate-500 relative shadow-sm">
                        {otherUser.avatar ? (
                          <img src={otherUser.avatar} alt={otherUser.name} className="w-full h-full rounded-full object-cover" />
                        ) : (
                          <User size={22} />
                        )}
                        <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 rounded-full border-2 border-white shadow-xs" />
                      </div>
                      <span className="text-[10.5px] font-bold text-slate-700 max-w-[70px] truncate text-center">
                        {otherUser.name?.split(' ')[0]}
                      </span>
                    </div>
                  );
                })}
                {onlineMatchInterests.length === 0 && (
                  <p className="text-[12px] text-slate-400">No matches online right now.</p>
                )}
              </div>
            </div>

            {/* My Conversations Section */}
            <div>
              <h3 className="text-[15.5px] font-black text-slate-800 mb-3">My Conversations</h3>

              {/* Sub tabs Accepted / Interests */}
              <div className="flex border-b border-slate-100 bg-white mb-4">
                <button
                  onClick={() => nav.setList('accepted')}
                  className={`flex-1 py-3.5 text-center text-[12.5px] font-extrabold tracking-wide relative ${
                    messengerTab === 'accepted' ? 'text-slate-800' : 'text-slate-450'
                  }`}
                >
                  Accepted ({conversations.length})
                  {messengerTab === 'accepted' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
                </button>
                <button
                  onClick={() => nav.setList('interests')}
                  className={`flex-1 py-3.5 text-center text-[12.5px] font-extrabold tracking-wide relative ${
                    messengerTab === 'interests' ? 'text-slate-800' : 'text-slate-450'
                  }`}
                >
                  Interests
                  {messengerTab === 'interests' && <div className="absolute bottom-0 inset-x-0 h-0.5 bg-rose-500" />}
                </button>
              </div>

              {/* Accepted list container (Image 1) */}
              {messengerTab === 'accepted' && (
                <div className="divide-y divide-slate-100 bg-white rounded-3xl border border-slate-200/50 shadow-sm p-2">
                  {conversationsLoading ? (
                    <div className="p-4 text-center text-slate-400 text-[13px]">Loading...</div>
                  ) : conversations.length > 0 ? (
                    conversations.map((conv) => {
                      // The server sends the other person (`partner`); the fallback compares ids as
                      // strings — currentUser may carry `id` instead of `_id`, which made
                      // the viewer show up as their own chat partner.
                      const myId = String(currentUser?._id || currentUser?.id || '');
                      const otherUser = conv.partner
                        || conv.participants?.find(p => String(p?._id || p) !== myId)
                        || conv.participants?.[0];
                      const lastMsg = conv.lastMessageId;
                      const msgText = previewOf(conv);
                      // ✓ sent · ✓✓ delivered · blue ✓✓ seen — only when the last message is mine
                      const tick = msgText && lastMsg?.type !== 'deleted' ? conv.lastMessageStatus : null;
                      const unread = Number(conv.unreadCount) || 0;
                      let dateStr = '';
                      if (lastMsg) {
                        const d = new Date(lastMsg.createdAt);
                        dateStr = d.toDateString() === new Date().toDateString()
                          ? d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })
                          : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
                      }

                      return (
                        <div
                          key={conv._id}
                          onClick={() => navigate(`/member/matrimonial/chat/${conv._id}`)}
                          className="p-3.5 flex gap-3.5 items-center cursor-pointer hover:bg-slate-50/50 active:bg-slate-50 transition-colors first:rounded-t-3xl last:rounded-b-3xl"
                        >
                          {otherUser?.avatar ? (
                            <img src={otherUser.avatar} alt={otherUser.name} className="w-12 h-12 rounded-full object-cover border border-slate-100 shadow-xs" />
                          ) : (
                            <div className="w-12 h-12 rounded-full bg-slate-200 border-2 border-slate-100 flex items-center justify-center text-slate-500 shadow-xs"><User size={20} /></div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex justify-between items-baseline">
                              <h4 className="text-[13.5px] font-black text-slate-850 truncate">{otherUser?.name || 'Unknown User'}</h4>
                              <span className={`text-[10px] font-bold shrink-0 pl-2 ${unread > 0 ? 'text-rose-500' : 'text-slate-400'}`}>{dateStr}</span>
                            </div>
                            <div className="flex justify-between items-center gap-2 mt-1">
                              <p className={`min-w-0 flex items-center gap-1 text-[11.5px] ${unread > 0 ? 'font-extrabold text-slate-900' : 'font-semibold text-slate-500'}`}>
                                {tick === 'seen' && <CheckCheck size={15} className="shrink-0 text-[#53bdeb]" aria-label="Seen" />}
                                {tick === 'delivered' && <CheckCheck size={15} className="shrink-0 text-slate-400" aria-label="Delivered" />}
                                {tick === 'sent' && <Check size={15} className="shrink-0 text-slate-400" aria-label="Sent" />}
                                {msgText
                                  ? <span translate="no" className="notranslate truncate">{msgText}</span>
                                  : <span className="truncate">No messages yet</span>}
                              </p>
                              {unread > 0 && (
                                <span aria-label={`${unread} unread`} className="min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center shrink-0">
                                  {unread > 99 ? '99+' : unread}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="p-8 text-center text-slate-400 text-[13px] font-semibold">
                      No conversations yet. Start a chat from your matches!
                    </div>
                  )}
                </div>
              )}

              {/* Interests list container (Image 2) */}
              {messengerTab === 'interests' && (
                <div className="space-y-3">
                  {/* Toggle filter bar */}
                  <div className="flex items-center justify-between bg-slate-100 rounded-xl px-4 py-2 mb-3">
                    <span className="text-[11px] font-extrabold text-slate-500">Only pending interests</span>
                  </div>

                  <div className="divide-y divide-slate-100 bg-white rounded-3xl border border-slate-200/50 shadow-sm p-2">
                    {receivedInterests.length > 0 ? (
                      receivedInterests.map((interest) => {
                        const user = interest.senderId;
                        if (!user) return null;
                        return (
                          <div key={interest._id} className="p-3.5 flex gap-3 items-start relative hover:bg-slate-50/50 transition-colors first:rounded-t-3xl last:rounded-b-3xl">
                            {user.avatar ? (
                              <img src={user.avatar} alt={user.name} className="w-12 h-12 rounded-full object-cover border border-slate-100 shadow-xs mt-1" />
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-slate-200 border-2 border-slate-100 flex items-center justify-center text-slate-500 shadow-xs mt-1"><User size={20} /></div>
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <h4 className="text-[13px] font-black text-slate-850 truncate">{user.name}</h4>
                                {interest.isSuper && (
                                  <span className="shrink-0 inline-flex items-center gap-0.5 bg-amber-100 text-amber-700 border border-amber-200 text-[9.5px] font-black px-1.5 py-0.5 rounded-full">
                                    <Star size={9} className="fill-amber-500 text-amber-500" /> Super Interest
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] font-semibold text-slate-400 mt-0.5 leading-tight flex items-center gap-1.5 flex-wrap">
                                <span>{user.matrimonialProfile?.age ? `${user.matrimonialProfile.age} Yrs` : ''}</span>
                                {user.matrimonialProfile?.height && <span>• {user.matrimonialProfile.height}</span>}
                                {user.matrimonialProfile?.occupation && <span>• {user.matrimonialProfile.occupation}</span>}
                              </p>
                              <div className="flex items-center gap-2 mt-2.5">
                                <button 
                                  onClick={() => handleInterestResponse(interest._id, 'accept')}
                                  className="flex-1 h-8 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-lg text-[11px] font-bold transition-colors"
                                >
                                  Accept
                                </button>
                                <button 
                                  onClick={() => handleInterestResponse(interest._id, 'reject')}
                                  className="w-8 h-8 flex items-center justify-center border border-slate-200 hover:bg-slate-50 rounded-lg text-slate-400 transition-colors"
                                >
                                  <X size={15} />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="p-8 text-center text-slate-400 text-[13px] font-semibold">
                        No pending interests received.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>
      )}

      {/* ─── PREMIUM PLANS Upgrade popup modal (Simulated from images) ─── */}
      {isMembershipPopupOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center animate-fade-in" data-swipe-block="true">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-xs" onClick={() => setIsMembershipPopupOpen(false)} />
          <div className="bg-white text-slate-800 w-full rounded-t-[32px] p-5 pb-safe z-10 shadow-2xl max-w-md animate-slide-up flex flex-col font-sans max-h-[85vh] overflow-y-auto">
            <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto mb-4 shrink-0" />
            
            <div className="text-center mb-4">
              <h3 className="text-[17px] font-black text-slate-800">Upgrade Membership</h3>
              <p className="text-[12px] text-slate-400 mt-0.5">Unlock all premium match features</p>
            </div>

            {/* Comparison Table */}
            <div className="border border-slate-100 rounded-2xl overflow-hidden mb-4 shrink-0">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-100">
                    <th className="p-2.5 font-bold text-slate-400 uppercase tracking-wider">Benefit</th>
                    <th className="p-2.5 font-bold text-center text-slate-800">Pro</th>
                    <th className="p-2.5 font-bold text-center text-[#ED8936]">Pro Max</th>
                    <th className="p-2.5 font-bold text-center text-[#E53E3E]">Pro Supreme</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[11.5px] font-semibold text-slate-700">
                  <tr>
                    <td className="p-2.5">Contact Sharing</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                  </tr>
                  <tr className="bg-slate-50/50">
                    <td className="p-2.5">Engage+</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                  </tr>
                  <tr>
                    <td className="p-2.5">Contact Details</td>
                    <td className="p-2.5 text-center font-bold">25</td>
                    <td className="p-2.5 text-center font-bold">50</td>
                    <td className="p-2.5 text-center font-bold">80</td>
                  </tr>
                  <tr className="bg-slate-50/50">
                    <td className="p-2.5">Super Interest</td>
                    <td className="p-2.5 text-center font-bold text-slate-400">0</td>
                    <td className="p-2.5 text-center font-bold">50</td>
                    <td className="p-2.5 text-center font-bold">80</td>
                  </tr>
                  <tr>
                    <td className="p-2.5">Spotlights</td>
                    <td className="p-2.5 text-center font-bold text-slate-400">0</td>
                    <td className="p-2.5 text-center font-bold">1</td>
                    <td className="p-2.5 text-center font-bold">3</td>
                  </tr>
                  <tr className="bg-slate-50/50">
                    <td className="p-2.5">Gold Badge</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                    <td className="p-2.5 text-center text-emerald-500">✓</td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-rose-50 border border-rose-100 rounded-xl py-2 px-4 text-center mb-4 shrink-0">
              <span className="text-[12px] font-black text-rose-600 uppercase tracking-widest">
                FLAT 70% OFF ON ALL PLANS
              </span>
            </div>

            <div className="flex flex-col gap-2 mt-auto shrink-0">
              <button
                onClick={() => {
                  // Upgrades only happen through real payment on the subscription page
                  setIsMembershipPopupOpen(false);
                  navigate('/member/matrimonial/subscription');
                }}
                className="w-full py-3.5 bg-rose-500 text-white rounded-2xl text-[13.5px] font-extrabold shadow-md active:scale-95 transition-transform"
              >
                Upgrade to {selectedPlanToUpgrade} Now
              </button>
              <button
                onClick={() => setIsMembershipPopupOpen(false)}
                className="w-full py-2.5 bg-slate-50 hover:bg-slate-100 text-slate-500 rounded-xl text-[12.5px] font-bold active:scale-95 transition-transform"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MATRIMONIAL PROFILE & VISIBILITY FLOW ─── */}
      {activeBottomTab === 'my-profile' && (
        <MatrimonialVisibilityManager
          initialScreen="menu"
          currentUser={currentUser}
          myProfile={myProfile}
          onClose={() => nav.openTab('matches')}
          onNavigateToTab={(tab) => {
            if (tab === 'home') nav.openTab('matches');
            else if (tab === 'search') navigate('/member/matrimonial/search');
            else if (tab === 'shortlist') navigate('/member/matrimonial/shortlist');
            else if (tab === 'messages') nav.openTab('messenger');
            else if (tab === 'profile') nav.openTab('my-profile');
          }}
        />
      )}
      {false && activeBottomTab === 'legacy-profile' && (
        <div className="flex-1 flex flex-col overflow-hidden bg-slate-50 font-sans">
          {/* Header */}
          <div className="bg-white sticky top-0 z-40 border-b border-slate-100/80 px-4 h-15 flex items-center gap-3 shrink-0">
            <button 
              onClick={() => nav.openTab('matches')} 
              className="p-1 active:opacity-60 text-slate-800"
            >
              <ArrowLeft size={22} />
            </button>
            <h1 className="text-[17px] font-black text-slate-800 tracking-tight leading-none">My Matrimonial Profile</h1>
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4 pb-24">
            
            {/* Quick Summary Card */}
            <div className="bg-white rounded-3xl border border-slate-200/50 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)] flex flex-col items-center text-center">
              <div className="relative mb-3">
                <div className="w-20 h-20 rounded-full bg-slate-200 border-4 border-rose-500/20 flex items-center justify-center text-slate-500 text-[26px] font-black shadow-md overflow-hidden">
                  <img src={myProfile?.photos?.[0]?.url || currentUser?.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser?.name || 'User')}&background=0f172a&color=fff&size=400`} alt="Me" className="w-full h-full object-cover" />
                </div>
                <div className="absolute -bottom-1.5 -right-1.5 bg-rose-500 text-white rounded-full px-2 py-0.5 text-[8px] font-black border-2 border-white uppercase tracking-wider shadow-sm">
                  {isCurrentlySubscribed ? `${sub.plan} Plan` : 'Normal'}
                </div>
              </div>
              
              <h3 className="text-[16px] font-black text-indigo-950">{currentUser?.name || 'Member Profile'}</h3>
              <p className="text-[12px] text-slate-400 font-bold mt-0.5">
                {currentUser?.city || 'City Not Set'}{currentUser?.gender ? ` · ${currentUser.gender}` : ''}{currentUser?.age ? ` · ${currentUser.age} Years` : ''}
              </p>

              {/* Dynamic status pill markers */}
              <p className="text-[10px] text-slate-450 font-semibold mt-2.5 flex flex-wrap justify-center gap-x-2">
                <span>Gotra: <strong className="text-slate-700">{myGotra}</strong></span>
                <span>•</span>
                <span>Diet: <strong className="text-slate-700">{myDiet}</strong></span>
                <span>•</span>
                <span>Income: <strong className="text-slate-700">{myIncome}</strong></span>
              </p>
              
              {/* Matrimony Subscription Status and Links */}
              <div className="mt-4 bg-rose-50/40 border border-rose-100 rounded-2xl p-3 w-full">
                <p className="text-[10px] text-rose-550 font-black uppercase tracking-wider">Matrimony Subscription</p>
                <p className="text-xs font-black text-slate-750 mt-1">
                  Plan: {isCurrentlySubscribed ? `${sub.plan} Membership` : 'Free Account'}
                </p>
                <button
                  onClick={() => navigate('/member/matrimonial/subscription')}
                  className="mt-2.5 w-full py-2 bg-rose-500 hover:bg-rose-600 text-white rounded-xl text-[10px] font-black uppercase tracking-wider shadow-xs transition-colors active:scale-97"
                >
                  Manage Subscription
                </button>
              </div>
            </div>

            {/* Combo Profile Switcher (Conditional) */}
            {isCombo && (
              <div className="bg-white rounded-3xl border border-slate-200/50 p-4 shadow-[0_2px_12px_rgba(0,0,0,0.02)] space-y-3">
                <p className="text-[10px] text-indigo-950 font-black uppercase tracking-wider text-center">Manage Dual Profiles</p>
                <div className="bg-slate-50 rounded-2xl p-1 flex items-center justify-between border border-slate-250/20">
                  <button
                    onClick={() => handleSwitchActiveProfileType('groom')}
                    className={`flex-1 text-center py-2 rounded-xl font-black text-[11px] border transition-all ${
                      sub.activeProfileType === 'groom'
                        ? 'bg-rose-500 border-rose-500 text-white shadow-sm'
                        : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    Son (Groom)
                  </button>
                  <button
                    onClick={() => handleSwitchActiveProfileType('bride')}
                    className={`flex-1 text-center py-2 rounded-xl font-black text-[11px] border transition-all ${
                      sub.activeProfileType === 'bride'
                        ? 'bg-rose-500 border-rose-500 text-white shadow-sm'
                        : 'bg-transparent border-transparent text-slate-500 hover:bg-slate-100'
                    }`}
                  >
                    Daughter (Bride)
                  </button>
                </div>
                <p className="text-[9.5px] text-slate-450 font-extrabold text-center leading-none">
                  Currently Editing Details For: <span className="text-rose-500 font-black">{sub.activeProfileType === 'groom' ? "Son's Profile" : "Daughter's Profile"}</span>
                </p>
              </div>
            )}

            {/* Photo Upload Manager */}
            {isCurrentlySubscribed && (
              <div className="bg-white rounded-3xl border border-slate-200/50 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
                <h4 className="text-[13.5px] font-black text-slate-800 mb-3 uppercase tracking-wider flex items-center gap-1.5">
                  <Image size={15} className="text-rose-500" /> Manage My Photos
                </h4>
                <div className="grid grid-cols-4 gap-2 mb-4">
                  {(myProfile?.photos || []).map((photo, i) => (
                    <div key={photo._id || i} className="aspect-[3/4] bg-slate-100 rounded-xl overflow-hidden relative border border-slate-200/50 flex items-center justify-center animate-fade-in">
                      <img src={photo.url} alt={`Uploaded ${i}`} className="w-full h-full object-cover" />
                      <button 
                        onClick={() => {
                          showToast('Photo removal requires opening full manage screen.');
                          navigate('/member/matrimonial/manage');
                        }}
                        className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                  {(myProfile?.photos || []).length < 4 && (
                    <button 
                      onClick={() => {
                        showToast('Navigating to full profile manager to upload real photos... 📸');
                        navigate('/member/matrimonial/manage');
                      }}
                      className="aspect-[3/4] border-2 border-dashed border-slate-200 hover:border-rose-400 rounded-xl flex flex-col items-center justify-center text-slate-400 active:scale-95 transition-transform"
                    >
                      <Plus size={16} />
                      <span className="text-[9px] font-bold mt-1">Add Photo</span>
                    </button>
                  )}
                </div>
                <p className="text-[10px] text-slate-400 font-medium">Currently showing {(myProfile?.photos || []).length} profile photos. Uploaded photos are visible to matched members.</p>
              </div>
            )}

            {/* Profile Bio Config */}
            <div className="bg-white rounded-3xl border border-slate-200/50 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
              <h4 className="text-[13.5px] font-black text-slate-800 mb-3 uppercase tracking-wider">About Me & Bio</h4>
              <textarea
                value={myMatrimonialBio}
                onChange={(e) => setMyMatrimonialBio(e.target.value)}
                placeholder="Describe your personality, hobbies, family background, and partner expectations..."
                className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-[13px] text-slate-700 focus:outline-none focus:ring-2 focus:ring-rose-500/20 font-bold min-h-[100px]"
              />
              <button 
                onClick={() => {
                  handleSaveDetails({ bio: myMatrimonialBio, matrimonialBio: myMatrimonialBio });
                  showToast('Matrimonial Bio Saved successfully! 💕');
                }}
                className="mt-3 w-full py-2.5 bg-rose-500 text-white rounded-xl text-[12px] font-black shadow-xs active:scale-95 transition-transform uppercase tracking-wider"
              >
                Save Bio Description
              </button>
            </div>
            {/* Basic Details Config */}
            <div className="bg-white rounded-3xl border border-slate-200/50 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
              <h4 className="text-[13.5px] font-black text-slate-800 mb-4 uppercase tracking-wider">Basic Details</h4>
              <div className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Height</label>
                    <input 
                      type="text" 
                      value={myHeight} 
                      onChange={(e) => setMyHeight(e.target.value)}
                      placeholder="e.g. 5'6&quot;"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-[12.5px] font-bold text-slate-750 focus:outline-none focus:border-rose-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Weight</label>
                    <input 
                      type="text" 
                      value={myWeight} 
                      onChange={(e) => setMyWeight(e.target.value)}
                      placeholder="e.g. 65 kg"
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-[12.5px] font-bold text-slate-750 focus:outline-none focus:border-rose-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Body Type</label>
                    <button 
                      onClick={() => setActivePickerSheet('bodyType')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30"
                    >
                      <span className="truncate mr-2">{myBodyType}</span>
                      <ChevronRight size={14} className="text-slate-400 rotate-90 shrink-0" />
                    </button>
                  </div>
                  <div>
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Complexion</label>
                    <button 
                      onClick={() => setActivePickerSheet('complexion')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30"
                    >
                      <span className="truncate mr-2">{myComplexion}</span>
                      <ChevronRight size={14} className="text-slate-400 rotate-90 shrink-0" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div>
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Blood Group</label>
                    <button 
                      onClick={() => setActivePickerSheet('bloodGroup')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30"
                    >
                      <span className="truncate mr-2">{myBloodGroup}</span>
                      <ChevronRight size={14} className="text-slate-400 rotate-90 shrink-0" />
                    </button>
                  </div>
                  <div>
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Marital Status</label>
                    <button 
                      onClick={() => setActivePickerSheet('maritalStatus')}
                      className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30"
                    >
                      <span className="truncate mr-2">{myMaritalStatus}</span>
                      <ChevronRight size={14} className="text-slate-400 rotate-90 shrink-0" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide block mb-1.5">Mother Tongue</label>
                  <input 
                    type="text" 
                    value={myMotherTongue} 
                    onChange={(e) => setMyMotherTongue(e.target.value)}
                    placeholder="e.g. Hindi, Marwari"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3 text-[12.5px] font-bold text-slate-750 focus:outline-none focus:border-rose-400"
                  />
                </div>
              </div>
              <button 
                onClick={() => {
                  handleSaveDetails({
                    height: myHeight,
                    weight: myWeight,
                    bodyType: myBodyType,
                    complexion: myComplexion,
                    bloodGroup: myBloodGroup,
                    maritalStatus: myMaritalStatus,
                    motherTongue: myMotherTongue
                  });
                  showToast('Basic Details Saved successfully! ✨');
                }}
                className="mt-4 w-full py-2.5 bg-rose-500 text-white rounded-xl text-[12px] font-black shadow-xs active:scale-95 transition-transform uppercase tracking-wider"
              >
                Save Basic Details
              </button>
            </div>

            {/* Detailed Parameters Config */}
            <div className="bg-white rounded-3xl border border-slate-200/50 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
              <h4 className="text-[13.5px] font-black text-slate-800 mb-4 uppercase tracking-wider">Matrimonial Details</h4>
              <div className="space-y-3.5">
                <div>
                  <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide">Gotra</label>
                  <button 
                    onClick={() => setActivePickerSheet('gotra')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30 active:scale-99 transition-all"
                  >
                    <span>{myGotra}</span>
                    <ChevronRight size={14} className="text-slate-400 rotate-90" />
                  </button>
                </div>

                <div>
                  <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide">Diet</label>
                  <button 
                    onClick={() => setActivePickerSheet('diet')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30 active:scale-99 transition-all"
                  >
                    <span>{myDiet}</span>
                    <ChevronRight size={14} className="text-slate-400 rotate-90" />
                  </button>
                </div>

                <div>
                  <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide">Annual Income Range</label>
                  <button 
                    onClick={() => setActivePickerSheet('income')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30 active:scale-99 transition-all"
                  >
                    <span>{myIncome}</span>
                    <ChevronRight size={14} className="text-slate-400 rotate-90" />
                  </button>
                </div>
              </div>
              <button 
                onClick={() => {
                  handleSaveDetails({
                    gotra: myGotra,
                    diet: myDiet,
                    income: myIncome
                  });
                  showToast('Profile Parameters Saved successfully! ⭐');
                }}
                className="mt-4 w-full py-2.5 bg-rose-500 text-white rounded-xl text-[12px] font-black shadow-xs active:scale-95 transition-transform uppercase tracking-wider"
              >
                Save Details
              </button>
            </div>

            {/* Dynamic Partner Preferences Filter Config */}
            <div className="bg-white rounded-3xl border border-slate-200/50 p-5 shadow-[0_2px_12px_rgba(0,0,0,0.02)]">
              <h4 className="text-[13.5px] font-black text-slate-800 mb-4 uppercase tracking-wider flex items-center gap-1.5">
                <Heart size={15} className="text-rose-500 fill-rose-500" /> Partner Preferences
              </h4>
              <div className="space-y-4">
                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide">Matches Gotra Filter</label>
                    <span className="text-[10.5px] font-black text-rose-500">{selectedGotra === 'All' ? 'All Gotras' : selectedGotra}</span>
                  </div>
                  <button 
                    onClick={() => setActivePickerSheet('partner-gotra')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30 active:scale-99 transition-all"
                  >
                    <span>{selectedGotra === 'All' ? 'Show All Gotras' : selectedGotra}</span>
                    <ChevronRight size={14} className="text-slate-400 rotate-90" />
                  </button>
                </div>

                <div>
                  <div className="flex justify-between items-center mb-1">
                    <label className="text-[10.5px] text-slate-400 font-extrabold uppercase tracking-wide">Matches Diet Filter</label>
                    <span className="text-[10.5px] font-black text-rose-500">{selectedDiet === 'All' ? 'All Diets' : `${selectedDiet} Only`}</span>
                  </div>
                  <button 
                    onClick={() => setActivePickerSheet('partner-diet')}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[12.5px] font-bold text-slate-750 flex items-center justify-between hover:bg-slate-100/30 active:scale-99 transition-all"
                  >
                    <span>{selectedDiet === 'All' ? 'Show All Diets' : `${selectedDiet} Only`}</span>
                    <ChevronRight size={14} className="text-slate-400 rotate-90" />
                  </button>
                </div>
              </div>
              <button 
                onClick={() => {
                  showToast('Preferences Saved! Feed matches updated. 💕');
                  nav.openTab('matches');
                }}
                className="mt-5 w-full py-3 bg-gradient-to-r from-rose-500 to-pink-500 text-white rounded-xl text-[12.5px] font-black shadow-md active:scale-95 transition-transform uppercase tracking-wider"
              >
                Apply Preferences & Search Matches
              </button>
            </div>
            
          </div>
        </div>
      )}

      {/* Custom Slide-Up Bottom Sheet Picker for Dropdowns on Mobile */}
      {activePickerSheet && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[80] flex items-end justify-center animate-fade-in font-sans" onClick={() => setActivePickerSheet(null)}>
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-3xl max-h-[70vh] flex flex-col shadow-2xl animate-slide-up border-t border-slate-100"
          >
            {/* Handle bar */}
            <div className="w-12 h-1.2 bg-slate-250 rounded-full mx-auto my-3.5 shrink-0" />
            
            {/* Header */}
            <div className="px-5 pb-3 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-[13.5px] font-black text-slate-800 uppercase tracking-wider">
                {activePickerSheet === 'gotra' && 'Select Your Gotra'}
                {activePickerSheet === 'diet' && 'Select Your Diet'}
                {activePickerSheet === 'income' && 'Select Annual Income'}
                {activePickerSheet === 'partner-gotra' && 'Preferred Gotra Filter'}
                {activePickerSheet === 'partner-diet' && 'Preferred Diet Filter'}
                {activePickerSheet === 'bodyType' && 'Select Body Type'}
                {activePickerSheet === 'complexion' && 'Select Complexion'}
                {activePickerSheet === 'bloodGroup' && 'Select Blood Group'}
                {activePickerSheet === 'maritalStatus' && 'Select Marital Status'}
              </h3>
              <button 
                onClick={() => setActivePickerSheet(null)}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-400 active:bg-slate-200"
              >
                <X size={15} />
              </button>
            </div>
            
            {/* Options list */}
            <div className="flex-1 overflow-y-auto px-3.5 py-4 space-y-1.5">
              {activePickerSheet === 'gotra' && ['Garg', 'Bansal', 'Mittal', 'Goyal', 'Jindal', 'Singhal', 'Kansal'].map(g => (
                <button
                  key={g}
                  onClick={() => { setMyGotra(g); updateProfile({ gotra: g }); setActivePickerSheet(null); showToast(`Selected Gotra: ${g}`); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myGotra === g ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {g}
                </button>
              ))}

              {activePickerSheet === 'diet' && ['Vegetarian', 'Non-Vegetarian', 'Eggetarian'].map(d => (
                <button
                  key={d}
                  onClick={() => { setMyDiet(d); updateProfile({ diet: d }); setActivePickerSheet(null); showToast(`Selected Diet: ${d}`); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myDiet === d ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {d}
                </button>
              ))}

              {activePickerSheet === 'income' && ['₹5-7.5 Lacs p.a', '₹7.5-10 Lacs p.a', '₹10-15 Lacs p.a', '₹15-20 Lacs p.a', '₹20+ Lacs p.a'].map(inc => (
                <button
                  key={inc}
                  onClick={() => { setMyIncome(inc); updateProfile({ income: inc }); setActivePickerSheet(null); showToast(`Selected Income: ${inc}`); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myIncome === inc ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {inc}
                </button>
              ))}

              {activePickerSheet === 'partner-gotra' && ['All', 'Garg', 'Bansal', 'Mittal', 'Goyal', 'Jindal', 'Dodiya', 'Saini', 'Jatav'].map(g => (
                <button
                  key={g}
                  onClick={() => { setSelectedGotra(g); setActivePickerSheet(null); showToast(`Partner Gotra filter set to: ${g}`); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    selectedGotra === g ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {g === 'All' ? 'Show All Gotras' : g}
                </button>
              ))}

              {activePickerSheet === 'partner-diet' && ['All', 'Vegetarian', 'Non-Vegetarian'].map(d => (
                <button
                  key={d}
                  onClick={() => { setSelectedDiet(d); setActivePickerSheet(null); showToast(`Partner Diet filter set to: ${d}`); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    selectedDiet === d ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {d === 'All' ? 'Show All Diets' : `${d} Only`}
                </button>
              ))}

              {activePickerSheet === 'bodyType' && ['Average', 'Slim', 'Athletic', 'Heavy'].map(b => (
                <button
                  key={b}
                  onClick={() => { setMyBodyType(b); setActivePickerSheet(null); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myBodyType === b ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {b}
                </button>
              ))}

              {activePickerSheet === 'complexion' && ['Fair', 'Very Fair', 'Wheatish', 'Dark'].map(c => (
                <button
                  key={c}
                  onClick={() => { setMyComplexion(c); setActivePickerSheet(null); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myComplexion === c ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {c}
                </button>
              ))}

              {activePickerSheet === 'bloodGroup' && ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(bg => (
                <button
                  key={bg}
                  onClick={() => { setMyBloodGroup(bg); setActivePickerSheet(null); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myBloodGroup === bg ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {bg}
                </button>
              ))}

              {activePickerSheet === 'maritalStatus' && ['Never Married', 'Divorced', 'Widowed'].map(ms => (
                <button
                  key={ms}
                  onClick={() => { setMyMaritalStatus(ms); setActivePickerSheet(null); }}
                  className={`w-full text-left px-4 py-3 rounded-xl text-[13.5px] font-extrabold transition-all border ${
                    myMaritalStatus === ms ? 'bg-rose-50 border-rose-200 text-rose-600' : 'bg-white border-slate-150 text-slate-650 hover:bg-slate-50'
                  }`}
                >
                  {ms}
                </button>
              ))}
            </div>
            
            {/* Close */}
            <div className="p-4 border-t border-slate-100 bg-slate-50">
              <button 
                onClick={() => setActivePickerSheet(null)}
                className="w-full py-3 bg-white border border-slate-200 rounded-xl text-[13px] font-black text-slate-500 uppercase tracking-wider active:scale-95 transition-transform"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── FILTERS DRAWER / SLIDE-UP MODAL ─── */}
      {isFilterDrawerOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-[80] flex items-end justify-center animate-fade-in font-sans" onClick={() => nav.goBack()}>
          <div 
            onClick={(e) => e.stopPropagation()}
            className="w-full bg-white rounded-t-3xl max-h-[85vh] flex flex-col shadow-2xl animate-slide-up border-t border-slate-100 max-w-md pb-safe"
          >
            {/* Handle bar */}
            <div className="w-12 h-1 bg-slate-200 rounded-full mx-auto my-3 shrink-0" />
            
            {/* Header */}
            <div className="px-5 pb-3 border-b border-slate-100 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal size={18} className="text-rose-500" />
                <h3 className="text-[15px] font-black text-slate-800 uppercase tracking-wider">Refine Matches</h3>
              </div>
              <button 
                onClick={() => nav.goBack()}
                className="w-7 h-7 rounded-full bg-slate-100 flex items-center justify-center text-slate-450 hover:bg-slate-200"
              >
                <X size={15} />
              </button>
            </div>
            
            {/* Scrollable Filters Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              
              {/* Age Range Slider Selection */}
              <div>
                <div className="flex justify-between items-center mb-2">
                  <label className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wide">Age Range</label>
                  <span className="text-[12px] font-black text-rose-500">
                    {ageRange.min === AGE_LIMITS.min && ageRange.max === AGE_LIMITS.max
                      ? 'Any age'
                      : `${ageRange.min} - ${ageRange.max}${ageRange.max === AGE_LIMITS.max ? '+' : ''} Years`}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <input
                    type="range"
                    min="18"
                    max="60"
                    value={ageRange.min}
                    onChange={(e) => setAgeRange(prev => ({ ...prev, min: Math.min(parseInt(e.target.value), prev.max) }))}
                    className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-rose-500"
                  />
                  <input 
                    type="range" 
                    min="18" 
                    max="60" 
                    value={ageRange.max}
                    onChange={(e) => setAgeRange(prev => ({ ...prev, max: Math.max(parseInt(e.target.value), prev.min) }))}
                    className="w-full h-1.5 bg-slate-100 rounded-lg appearance-none cursor-pointer accent-rose-500"
                  />
                </div>
                <div className="flex justify-between text-[9.5px] text-slate-400 font-bold mt-1.5 uppercase">
                  <span>Min: {ageRange.min} yrs</span>
                  <span>Max: {ageRange.max === AGE_LIMITS.max ? `${AGE_LIMITS.max}+` : ageRange.max} yrs</span>
                </div>
              </div>

              {/* ─── WHICH MEMBERS TO SEE — the same choices as the profile visibility
                  screen. Only for plans that include the community filter. ─── */}
              {(dashboard?.subscription?.features?.communityFilter === true || dashboard?.subscription?.features?.allSubCommunitiesAccess === true) && (() => {
                const ownSub = subCommunityInfo.subCommunityName || dashboard?.community?.mySubCommunity || '';
                const commName = subCommunityInfo.communityName || dashboard?.community?.name || 'My Samaj';
                const subs = subCommunityInfo.subCommunities?.length ? subCommunityInfo.subCommunities : (dashboard?.community?.subCommunities || []);
                const siblingOptions = subs.filter(s => s && s !== ownSub);
                const canSiblings = !!ownSub && siblingOptions.length > 0
                  && (dashboard?.subscription?.canSeeAllSubCommunities === true || dashboard?.subscription?.features?.allSubCommunitiesAccess === true);
                const canOther = dashboard?.subscription?.canSeeOtherCommunities === true;
                const bare = (n) => String(n || '').replace(/\s+samaj$/i, '').trim().toLowerCase();
                const otherList = (otherOptions || []).filter(c => c?.name && bare(c.name) !== bare(commName));
                const summary = [
                  ownSub && seeOwnSub ? ownSub : null,
                  canSiblings && seeSiblings ? (siblingMode === 'selected' ? `${siblingPick.length} sub-communit${siblingPick.length === 1 ? 'y' : 'ies'}` : `All ${commName}`) : null,
                  canOther && seeOther ? (otherMode === 'selected' ? `${otherPick.length} other` : 'Other communities') : null
                ].filter(Boolean);

                if (!ownSub && !canSiblings && !canOther) return null;
                return (
                  <div>
                    <div className="flex justify-between items-center mb-2 gap-2">
                      <label className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wide">Show matches from</label>
                      <span className="text-[11px] font-black text-rose-500 truncate">{summary.length ? summary.join(' · ') : 'Nobody selected'}</span>
                    </div>
                    <div className="space-y-2.5">
                      {ownSub && (
                        <FilterCard icon={<Users size={17} />} title={ownSub} subtitle="Members of your own sub-community" on={seeOwnSub} onToggle={setSeeOwnSub} />
                      )}
                      {canSiblings && (
                        <FilterCard icon={<Users size={17} />} title={`All ${commName} Members`} subtitle={`Other sub-communities in ${commName}`} on={seeSiblings} onToggle={setSeeSiblings}>
                          <div className="space-y-2 pl-1">
                            <FilterRadio checked={siblingMode === 'all'} onClick={() => setSiblingMode('all')}>All sub-communities ({siblingOptions.length})</FilterRadio>
                            <FilterRadio checked={siblingMode === 'selected'} onClick={() => setSiblingMode('selected')}>Selected sub-communities</FilterRadio>
                            {siblingMode === 'selected' && (
                              <FilterChips options={siblingOptions.map(s => ({ value: s, label: s }))} picked={siblingPick} onToggle={(v) => setSiblingPick(p => toggleIn(p, v))} />
                            )}
                          </div>
                        </FilterCard>
                      )}
                      {canOther && (
                        <FilterCard icon={<Home size={17} />} title="Other Community Members" subtitle="Profiles from other communities" on={seeOther} onToggle={setSeeOther}>
                          <div className="space-y-2 pl-1">
                            <FilterRadio checked={otherMode === 'all'} onClick={() => setOtherMode('all')}>All other communities</FilterRadio>
                            <FilterRadio checked={otherMode === 'selected'} onClick={() => setOtherMode('selected')}>Selected communities {otherPick.length ? `(${otherPick.length})` : ''}</FilterRadio>
                            {otherMode === 'selected' && (otherOptions === null
                              ? <p className="text-[11px] font-semibold text-slate-400 pt-1">Loading communities…</p>
                              : otherList.length === 0
                                ? <p className="text-[11px] font-semibold text-slate-400 pt-1">No other communities yet.</p>
                                : <FilterChips options={otherList.map(c => ({ value: c.name, label: `${c.name}${c.count ? ` (${c.count})` : ''}` }))} picked={otherPick} onToggle={(v) => setOtherPick(p => toggleIn(p, v))} />
                            )}
                          </div>
                        </FilterCard>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Marital Status Selection */}
              <div>
                <label className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wide block mb-2">Marital Status</label>
                <div className="grid grid-cols-2 gap-2">
                  {['All', 'Never Married', 'Divorced', 'Widowed', 'Separated'].map(ms => (
                    <button
                      key={ms}
                      onClick={() => setSelectedMaritalStatus(ms)}
                      className={`py-2 px-3 text-[11px] font-extrabold rounded-xl border transition-all text-center ${
                        selectedMaritalStatus === ms 
                          ? 'bg-rose-50 border-rose-350 text-rose-600 shadow-xs' 
                          : 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                      }`}
                    >
                      {ms}
                    </button>
                  ))}
                </div>
              </div>

              {/* Quick Toggle Filters (Verified Only & Photo Only) */}
              <div>
                <label className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wide block mb-2">Profile Verification & Photos</label>
                <div className="space-y-2">
                  <button
                    onClick={() => setVerifiedOnlyFilter(prev => !prev)}
                    className={`w-full p-3 rounded-xl border flex items-center justify-between transition-all ${
                      verifiedOnlyFilter 
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700 font-bold' 
                        : 'bg-white border-slate-200 text-slate-600 font-semibold hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck size={16} className={verifiedOnlyFilter ? 'text-emerald-600' : 'text-slate-400'} />
                      <span className="text-[12px]">Verified Profiles Only</span>
                    </div>
                    <div className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                      verifiedOnlyFilter ? 'bg-emerald-500 border-emerald-500 text-white' : 'border-slate-300'
                    }`}>
                      {verifiedOnlyFilter && <Check size={11} strokeWidth={3} />}
                    </div>
                  </button>

                  <button
                    onClick={() => setAadhaarOnlyFilter(prev => !prev)}
                    className={`w-full p-3 rounded-xl border flex items-center justify-between transition-all ${
                      aadhaarOnlyFilter
                        ? 'bg-blue-50 border-blue-300 text-blue-700 font-bold'
                        : 'bg-white border-slate-200 text-slate-600 font-semibold hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-left">
                      <BadgeCheck size={16} className={aadhaarOnlyFilter ? 'text-blue-600' : 'text-slate-400'} />
                      <span>
                        <span className="block text-[12px]">Aadhaar Verified Only</span>
                        <span className="block text-[10px] font-medium text-slate-400">Identity confirmed with Aadhaar OTP</span>
                      </span>
                    </div>
                    <div className={`w-4 h-4 rounded-md border flex items-center justify-center shrink-0 ${
                      aadhaarOnlyFilter ? 'bg-blue-500 border-blue-500 text-white' : 'border-slate-300'
                    }`}>
                      {aadhaarOnlyFilter && <Check size={11} strokeWidth={3} />}
                    </div>
                  </button>

                  <button
                    onClick={() => setWithPhotoOnlyFilter(prev => !prev)}
                    className={`w-full p-3 rounded-xl border flex items-center justify-between transition-all ${
                      withPhotoOnlyFilter 
                        ? 'bg-rose-50 border-rose-300 text-rose-700 font-bold' 
                        : 'bg-white border-slate-200 text-slate-600 font-semibold hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Image size={16} className={withPhotoOnlyFilter ? 'text-rose-600' : 'text-slate-400'} />
                      <span className="text-[12px]">Profiles With Photo Only</span>
                    </div>
                    <div className={`w-4 h-4 rounded-md border flex items-center justify-center ${
                      withPhotoOnlyFilter ? 'bg-rose-500 border-rose-500 text-white' : 'border-slate-300'
                    }`}>
                      {withPhotoOnlyFilter && <Check size={11} strokeWidth={3} />}
                    </div>
                  </button>
                </div>
              </div>

              {/* Diet Selection */}
              <div>
                <label className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wide block mb-2">Diet Preference</label>
                <div className="flex gap-2">
                  {['All', 'Vegetarian', 'Non-Vegetarian', 'Eggetarian'].map(d => (
                    <button
                      key={d}
                      onClick={() => setSelectedDiet(d)}
                      className={`flex-1 py-2 text-[10.5px] font-extrabold rounded-xl border transition-all ${
                        selectedDiet === d 
                          ? 'bg-rose-50 border-rose-350 text-rose-600 shadow-xs' 
                          : 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                      }`}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>

              {/* Physically Challenged */}
              <div>
                <label className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wide block mb-2">Physically Challenged</label>
                <div className="flex gap-2">
                  {[['Any', 'Any'], ['No', 'Not Challenged'], ['Yes', 'Challenged']].map(([value, label]) => (
                    <button
                      key={value}
                      onClick={() => setSelectedDisability(value)}
                      aria-pressed={selectedDisability === value}
                      className={`flex-1 py-2 text-[10.5px] font-extrabold rounded-xl border transition-all ${
                        selectedDisability === value
                          ? 'bg-rose-50 border-rose-350 text-rose-600 shadow-xs'
                          : 'bg-white border-slate-200 text-slate-650 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Bottom Actions */}
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex gap-3">
              <button 
                onClick={() => {
                  setAgeRange(AGE_LIMITS);
                  setSelectedMaritalStatus('All');
                  setSelectedDiet('All');
                  setSelectedDisability('Any');
                  setActivePills([]);
                  setVerifiedOnlyFilter(false);
                  setWithPhotoOnlyFilter(false);
                  setAadhaarOnlyFilter(false);
                  setSeeOwnSub(true); setSeeSiblings(true); setSiblingMode('all'); setSiblingPick([]);
                  setSeeOther(true); setOtherMode('all'); setOtherPick([]);
                  showToast('Filters reset to default.');
                }}
                className="flex-1 py-3 bg-white border border-slate-200 rounded-xl text-[12.5px] font-black text-slate-500 uppercase tracking-wider active:scale-95 transition-transform"
              >
                Reset
              </button>
              <button 
                onClick={() => {
                  nav.goBack(); // closing the sheet loads the filtered matches
                  showToast(activeFilterCount ? 'Filters applied 🔍' : 'Showing all matches');
                }}
                className="flex-1 py-3 bg-rose-500 text-white rounded-xl text-[12.5px] font-black uppercase tracking-wider active:scale-95 transition-transform shadow-md shadow-rose-500/10"
              >
                Apply Filters
              </button>
            </div>
          </div>
        </div>
      )}

  
      {/* ─── TOAST NOTIFICATION ─── */}
      <CenterAlertModal message={toastMessage} onClose={() => setToastMessage('')} />

    </div>
  );
};

export default MatrimonialHomePage;
