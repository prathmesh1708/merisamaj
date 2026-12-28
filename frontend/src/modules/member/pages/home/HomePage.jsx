import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { authService } from '../../../../core/auth/authService';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useDraggableScroll } from '../../../../hooks/useDraggableScroll';
import { Bell, Search, Calendar, Heart, Users, BookOpen, Briefcase, Vote, ChevronRight, MapPin, Shield, Crown, ArrowRight, Plus, Sparkles, GraduationCap, HeartHandshake, Flame, User, Smile, Phone, MessageCircle, Clock, CalendarDays, Mail, Home, Wallet, Megaphone, X, Fingerprint, ScanFace } from 'lucide-react';
import * as LucideIcons from 'lucide-react';
import { Avatar } from '../../components/common/Avatar';
import { Badge } from '../../components/common/Badge';
import { useData } from '../../context/DataProvider';
import { t } from '../../utils/translations';
import { StoryViewer } from '../../components/common/StoryViewer';
import { CityLandscape } from '../../components/common/CityLandscape';
import { mockAdmins as mockAdminsRaw } from '../../data/mockUsers';
import ReferAndEarnBanner from './ReferAndEarnBanner';
import DynamicPromoSlider from './DynamicPromoSlider';
import HowToUseIntroCard from './HowToUseIntroCard';
import donationService from '../../../../core/api/donationService';
import { notificationService, successStoryService } from '../../../../core/api/matrimonialService';
import { axiosPrivate } from '../../../../core/api/axiosPrivate';
import { AnimatedIconCards } from '../../components/common/AnimatedIconCards';
import { useAuth } from '../../../../core/auth/useAuth';
import { useNotifications } from '../../context/NotificationContext';
import { isMemberApproved, showApprovalRequiredNotice } from '../../utils/approvalUtils';
import { isRealPhoto, getInitials } from '../../../../core/utils/photo';
import { optimizeImage } from '../../../../core/utils/optimizeImage';
import LanguageSwitcher from '../../../../core/i18n/LanguageSwitcher';
import { useReferralProgramActive } from '../../hooks/useReferralProgram';



const OmIcon = ({ size, className }) => (
  <span style={{ fontSize: `${size}px`, lineHeight: 1 }} className={`${className} font-serif select-none`}>
    ॐ
  </span>
);

const DiyaIcon = ({ size, className }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path d="M12 2.5s-3 4-3 7.5c0 1.9 1.2 3.5 3 3.5s3-1.6 3-3.5c0-3.5-3-7.5-3-7.5z" />
    <path d="M4 14.5c0 3 3.5 5.5 8 5.5s8-2.5 8-5.5H4z" />
  </svg>
);

const quickActions = [
  { 
    icon: Briefcase, 
    label: 'Professional Network', 
    path: '/member/professional', 
    iconBg: 'bg-gradient-to-br from-[#D500F9] to-[#FF1744]', 
    hoverBorder: 'hover:border-[#D500F9]/40',
    hoverText: 'group-hover:text-[#FF1744]',
    hoverChevronBg: 'group-hover:bg-[#D500F9]',
    desc: 'Find jobs & hire within the community',
    bgImage: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=400&q=80'
  },
  { 
    icon: BookOpen, 
    label: 'Directory', 
    path: '/member/directory', 
    iconBg: 'bg-gradient-to-br from-[#2979FF] to-[#00E5FF]', 
    hoverBorder: 'hover:border-[#2979FF]/40',
    hoverText: 'group-hover:text-[#2979FF]',
    hoverChevronBg: 'group-hover:bg-[#2979FF]',
    desc: 'Browse Samaj Members',
    bgImage: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=400&q=80'
  },
  { 
    icon: Users, 
    label: 'Groups', 
    path: '/member/social', 
    state: { tab: 'groups' },
    iconBg: 'bg-gradient-to-br from-[#E91E63] to-[#9C27B0]', 
    hoverBorder: 'hover:border-[#E91E63]/40',
    hoverText: 'group-hover:text-[#E91E63]',
    hoverChevronBg: 'group-hover:bg-[#E91E63]',
    desc: 'Discussions',
    bgImage: 'https://images.unsplash.com/photo-1577563908411-5077b6dc7624?auto=format&fit=crop&w=400&q=80'
  },
  { 
    icon: Vote, 
    label: 'Voting', 
    path: '/member/voting', 
    iconBg: 'bg-gradient-to-br from-[#651FFF] to-[#3D5AFE]', 
    hoverBorder: 'hover:border-[#651FFF]/40',
    hoverText: 'group-hover:text-[#651FFF]',
    hoverChevronBg: 'group-hover:bg-[#651FFF]',
    desc: 'Community Polls',
    bgImage: 'https://images.unsplash.com/photo-1540910419892-4a36d2c3266c?auto=format&fit=crop&w=400&q=80'
  },
  { 
    icon: Home, 
    label: 'Dharmashala', 
    path: '/member/dharmashala', 
    iconBg: 'bg-gradient-to-br from-[#00BFA5] to-[#00E676]', 
    hoverBorder: 'hover:border-[#00BFA5]/40',
    hoverText: 'group-hover:text-[#00BFA5]',
    hoverChevronBg: 'group-hover:bg-[#00BFA5]',
    desc: 'Book Rooms',
    bgImage: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=400&q=80'
  },
  { 
    icon: Wallet, 
    label: 'Samaj Fund', 
    path: '/member/fund', 
    iconBg: 'bg-gradient-to-br from-[#FF9100] to-[#FFD600]', 
    hoverBorder: 'hover:border-[#FF9100]/40',
    hoverText: 'group-hover:text-[#FF9100]',
    hoverChevronBg: 'group-hover:bg-[#FF9100]',
    desc: 'Community Fund',
    bgImage: 'https://images.unsplash.com/photo-1579621970563-ebec7560ff3e?auto=format&fit=crop&w=400&q=80'
  }
];

const getFeatureModuleKey = (action) => {
  if (!action) return 'home';
  const path = (action.path || '').toLowerCase();
  const label = (action.label || '').toLowerCase();
  const desc = (action.desc || '').toLowerCase();

  if (path.includes('fund') || label.includes('fund') || desc.includes('fund')) return 'fund';
  if (path.includes('voting') || label.includes('voting') || label.includes('poll') || label.includes('election')) return 'voting';
  if (path.includes('dharmashala') || path.includes('dharamshala') || label.includes('dharmashala') || label.includes('dharamshala')) return 'dharmashala';
  if (path.includes('professional') || label.includes('professional') || label.includes('business') || label.includes('job')) return 'professional';
  if (path.includes('directory') || label.includes('directory')) return 'directory';
  if (path.includes('groups') || label.includes('group') || action.state?.tab === 'groups') return 'groups';
  if (path.includes('matrimonial') || label.includes('matrimonial')) return 'matrimonial';
  if (path.includes('nimantran') || label.includes('nimantran') || label.includes('invitation')) return 'nimantran';
  if (path.includes('donation') || label.includes('donation')) return 'donation';
  if (path.includes('shradhanjali') || label.includes('shradhanjali') || label.includes('obituary')) return 'shradhanjali';
  if (path.includes('event') || label.includes('event')) return 'event';
  
  return label.replace(/\s+/g, '_');
};

const VerificationPrompt = ({ user, navigate }) => {
  const { setAuth } = useAuth();

  // The admin can switch a verification off while the app is open or in the background,
  // so re-read the community's settings each time Home is shown again.
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') return;
      authService.getMe()
        .then(res => {
          const communityModuleSettings = res?.user?.communityModuleSettings;
          if (communityModuleSettings) {
            setAuth(prev => (prev.user ? { ...prev, user: { ...prev.user, communityModuleSettings } } : prev));
          }
        })
        .catch(() => {});
    };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [setAuth]);

  const pendingChecks = [
    user?.communityModuleSettings?.aadharVerificationEnabled !== false && !user?.isAadharVerified && { title: 'Aadhaar Verification', description: 'Verify your identity with UIDAI', badge: 'UIDAI Enabled', Icon: Fingerprint, kind: 'aadhaar' },
    user?.communityModuleSettings?.faceVerificationEnabled !== false && !user?.isFaceVerified && { title: 'Face Verification', description: 'Verify your identity using live face capture', badge: 'AI Powered & Secure', Icon: ScanFace, kind: 'face' },
  ].filter(Boolean);
  if (!pendingChecks.length) return null;

  return (
    <div className="px-3 mb-4 animate-fade-in-up">
      <div className="relative overflow-hidden rounded-[24px] border border-violet-100 bg-gradient-to-br from-white via-violet-50 to-indigo-50 p-4 shadow-[0_10px_30px_rgba(91,33,182,0.10)]">
        <div className="absolute -right-8 -top-10 h-28 w-28 rounded-full bg-violet-200/40 blur-2xl" />
        <div className="relative">
          <div className="mb-3 flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-300/60"><Shield size={16} /></span>
            <div>
              <h3 className="text-[13px] font-black tracking-tight text-slate-900">Get verified</h3>
              <p className="text-[10px] font-medium text-slate-500">Build trust with your community</p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2.5">
            {pendingChecks.map(({ title, description, badge, Icon, kind }) => (
              <button
                key={title}
                onClick={() => {
                  localStorage.setItem('merisamaj_onboarding_from_home', 'true');
                  localStorage.removeItem('merisamaj_onboarding_resume_step');
                  navigate(`/member/onboarding?verification=${kind}`);
                }}
                className={`group relative flex min-h-[106px] items-center gap-3 overflow-hidden rounded-[22px] border p-3.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${kind === 'aadhaar' ? 'border-orange-200 bg-gradient-to-br from-[#fffaf4] via-[#fff8ef] to-[#fff1dc] hover:border-orange-300' : 'border-blue-200 bg-gradient-to-br from-[#f5f9ff] via-[#eff6ff] to-[#e1f0ff] hover:border-blue-300'}`}
              >
                <span className={`pointer-events-none absolute -bottom-8 -right-4 h-20 w-32 rotate-[-12deg] rounded-full opacity-40 blur-xl ${kind === 'aadhaar' ? 'bg-gradient-to-r from-orange-300 via-white to-emerald-300' : 'bg-gradient-to-r from-sky-300 to-blue-400'}`} />
                <span className={`relative flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-2xl border bg-white/80 shadow-sm ${kind === 'aadhaar' ? 'border-orange-100 text-orange-600' : 'border-blue-100 text-blue-600'}`}><Icon size={32} strokeWidth={1.9} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-black tracking-tight text-slate-900">{title}</span>
                  <span className="mt-0.5 block max-w-[220px] text-[10px] font-medium leading-snug text-slate-600">{description}</span>
                  <span className={`mt-2 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-extrabold ${kind === 'aadhaar' ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-blue-200 bg-blue-50 text-blue-700'}`}><Shield size={10} /> {badge}</span>
                </span>
                <span className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-white/75 transition-transform group-hover:translate-x-0.5 ${kind === 'aadhaar' ? 'border-orange-300 text-orange-600' : 'border-blue-300 text-blue-600'}`}><ArrowRight size={17} /></span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Admin announcement popup rules ───
// It appears only within 24 hours of the broadcast being sent; after that the
// announcement stays in Notifications but no longer pops up. Closed once = never again.
const BROADCAST_POPUP_TTL_MS = 24 * 60 * 60 * 1000;
const broadcastSentAt = (n) => new Date(n?.createdAt || n?.sentAt || 0).getTime();
const popupDismissed = (notification) => {
  const key = notification?._id || notification?.referenceId;
  if (!key) return false;
  try { return localStorage.getItem(`admin_broadcast_popup_dismissed_${key}`) === '1'; }
  catch { return false; }
};
const popupExpired = (n) => {
  const sentAt = broadcastSentAt(n);
  return !sentAt || Date.now() - sentAt > BROADCAST_POPUP_TTL_MS;
};
const canPopUp = (n) => n?.type === 'admin_broadcast' && !popupDismissed(n) && !popupExpired(n);

const HomePage = () => {
  // Admin's referral program ON/OFF (hides Refer & Earn when OFF)
  const referralProgramActive = useReferralProgramActive();
  const navigate = useNavigate();
  const { auth } = useAuth();
  const { latestNotification, decrementUnreadCount } = useNotifications();
  const { currentUser, members: mockMembers, admins: contextAdmins, posts: mockPosts, events: mockEvents, notifications, getUnreadCountForModule, markModuleAsVisited } = useData();
  const effectiveUser = auth?.isAuthenticated ? auth?.user : currentUser;
  // Stable keys for the home data effect (see below)
  const homeCommunityKey = String(currentUser?.communityId?._id || currentUser?.communityId || (typeof currentUser?.community === 'string' ? currentUser.community : '') || '');
  const homeCityKey = String(currentUser?.city || '').trim();
  const [adminBroadcastPopup, setAdminBroadcastPopup] = useState(null);
  const isApproved = isMemberApproved(effectiveUser);
  const mockAdmins = contextAdmins && contextAdmins.length > 0 ? contextAdmins : mockAdminsRaw;
  const subHeadsRef = useDraggableScroll();
  const updatesScrollRef = useDraggableScroll();
  
  const [liveTopDonors, setLiveTopDonors] = useState([]);
  const [liveSuccessStories, setLiveSuccessStories] = useState([]);
  // Stories the admin published from Matrimonial → Success Stories
  const [publishedMatrimonialStories, setPublishedMatrimonialStories] = useState([]);
  useEffect(() => {
    let cancelled = false;
    successStoryService.getPublishedStories()
      .then(res => { if (!cancelled) setPublishedMatrimonialStories(res.data?.data?.stories || []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const [censusSummary, setCensusSummary] = useState(null);
  const [totalFundsAmount, setTotalFundsAmount] = useState(0);
  const [liveCommunityHead, setLiveCommunityHead] = useState(null);
  const [liveSubLeaders, setLiveSubLeaders] = useState([]);
  const [homeVisibleGroups, setHomeVisibleGroups] = useState([]); // every Community/Local Head group admin set to show on Home
  const [leadershipLoading, setLeadershipLoading] = useState(true);
  const [liveCensusBanner, setLiveCensusBanner] = useState(null);
  // Hero image from /member/app-content: undefined = loading, null = request failed,
  // string ('' = no banner). Once loaded it is the only source of truth, so a banner
  // removed by the Head never lingers from localStorage or the cached login user.
  const [serverHeroImage, setServerHeroImage] = useState(undefined);
  const [liveFooterArtwork, setLiveFooterArtwork] = useState(null);
  const [footerImageAspectRatio, setFooterImageAspectRatio] = useState(null);

  useEffect(() => {
    let active = true;
    notificationService.getAll({ page: 1, limit: 20, isRead: false, type: 'admin_broadcast' })
      .then(res => {
        if (!active) return;
        const pending = (res.data?.data?.notifications || []).find(n => canPopUp({ type: 'admin_broadcast', ...n }));
        if (pending) setAdminBroadcastPopup(current => current || pending);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [effectiveUser?._id]);

  useEffect(() => {
    if (!canPopUp(latestNotification)) return;
    setAdminBroadcastPopup(current => current || latestNotification);
  }, [latestNotification]);

  // A popup left open past its 24 hours closes by itself
  useEffect(() => {
    if (!adminBroadcastPopup) return undefined;
    const sentAt = broadcastSentAt(adminBroadcastPopup);
    if (!sentAt) return undefined;
    const msLeft = sentAt + BROADCAST_POPUP_TTL_MS - Date.now();
    const timer = setTimeout(() => setAdminBroadcastPopup(null), Math.max(0, msLeft));
    return () => clearTimeout(timer);
  }, [adminBroadcastPopup]);

  const closeAdminBroadcastPopup = async (openNotification = false) => {
    const notification = adminBroadcastPopup;
    if (!notification) return;
    const key = notification._id || notification.referenceId;
    if (key) {
      try { localStorage.setItem(`admin_broadcast_popup_dismissed_${key}`, '1'); } catch {}
    }
    setAdminBroadcastPopup(null);
    if (notification._id) {
      notificationService.markRead(notification._id).catch(() => {});
      decrementUnreadCount();
    }
    if (openNotification) {
      const actionUrl = notification.actionUrl && notification.actionUrl !== '/member/home'
        ? notification.actionUrl
        : '/member/notifications?module=announcement';
      navigate(actionUrl);
    }
  };

  // Home census card shows only the member's own city (e.g. Indore members → Indore counts)
  const censusCity = (effectiveUser?.city || '').trim();
  useEffect(() => {
    let isMounted = true;
    axiosPrivate.get('/member/census/summary', { params: censusCity ? { city: censusCity } : {} })
      .then(res => {
        if (isMounted && res.data?.data?.summary) {
          setCensusSummary(res.data.data.summary);
        }
      })
      .catch(() => {});
    return () => { isMounted = false; };
  }, [censusCity]);

  useEffect(() => {
    let isMounted = true;

    donationService.getStats()
      .then(res => {
        if (isMounted) {
          // Today's top donors — the list starts fresh every day
          setLiveTopDonors(Array.isArray(res.data?.todayTopDonors) ? res.data.todayTopDonors : []);
          const rawAmount = res.data?.totalDonatedAmount || res.data?.summary?.totalDonatedAmount || 0;
          setTotalFundsAmount(rawAmount);
        }
      })
      .catch(() => {});
      
    // Fetch real community leadership for accurate user IDs
    const userCity = (currentUser?.city || '').trim();
    axiosPrivate.get('/member/leadership', { params: userCity ? { city: userCity } : {} })
      .then(res => {
        if (isMounted && res.data?.success && res.data?.data) {
          if (res.data.data.communityHead) {
            setLiveCommunityHead(res.data.data.communityHead);
          }
          if (Array.isArray(res.data.data.subLeaders) && res.data.data.subLeaders.length > 0) {
            setLiveSubLeaders(res.data.data.subLeaders);
          }
          const communityGroups = Array.isArray(res.data.data.homeVisibleCommunityGroups) ? res.data.data.homeVisibleCommunityGroups : [];
          let localGroups = Array.isArray(res.data.data.homeVisibleLocalGroups) ? res.data.data.homeVisibleLocalGroups : [];

          // Double safeguard: local head banners on Home must be of the user's SAME location
          if (userCity) {
            const uCity = userCity.toLowerCase();
            const uCityMain = uCity.split(',')[0].trim();
            localGroups = localGroups.filter(g => {
              const hCity = (g.head?.city || '').trim().toLowerCase();
              const hCityMain = hCity.split(',')[0].trim();
              return hCity === uCity || hCityMain === uCityMain;
            });
          }

          setHomeVisibleGroups([...communityGroups, ...localGroups]);
        }
      })
      .catch(() => {});

    const targetCommId = currentUser?.communityId?._id || currentUser?.communityId || (typeof currentUser?.community === 'string' && currentUser.community) || '';
    axiosPrivate.get('/member/app-content', { params: targetCommId ? { communityId: targetCommId } : {} })
      .then(res => {
        if (isMounted && res.data?.success && res.data?.data) {
          const appData = res.data.data;
          setServerHeroImage(appData.heroBanner?.backgroundImage || '');
          if (appData.heroBanner ||appData.promotionalBanners || appData.exclusiveFeatures) {
            setHomepageContentSettings(prev => ({
              ...(prev || {}),
              hero: appData.heroBanner || prev?.hero,
              exclusiveFeatures: appData.exclusiveFeatures || prev?.exclusiveFeatures,
              promotionalBanners: appData.promotionalBanners || prev?.promotionalBanners
            }));
          }
          if (Array.isArray(appData.successStories) && appData.successStories.length > 0) {
            setLiveSuccessStories(appData.successStories);
          }
          // Intentionally NOT falling back to appData.coreMembers here — that's
          // Head-configured showcase content (unrelated stock names/photos), not real
          // leadership data. Doing so used to hide the real Community Head / sub-heads
          // (from /member/leadership) behind fake ones whenever this request happened
          // to resolve first, or whenever the community genuinely has no sub-heads yet.
          // The Core Members widget should only ever show real data or an honest empty state.
          if (appData.censusBanner) {
            setLiveCensusBanner(appData.censusBanner);
          }
          if (appData.footerArtwork) {
            setLiveFooterArtwork(appData.footerArtwork);
          }
        }
      })
      .catch(() => { if (isMounted) setServerHeroImage(null); })
      .finally(() => {
        if (isMounted) setLeadershipLoading(false);
      });

    return () => { isMounted = false; };
    // Plain-string keys: communityId is an id in the cached user but an object after
    // /auth/me refreshes, which used to re-run this whole effect (duplicate requests).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeCommunityKey, homeCityKey]);

  const displayTopDonors = liveTopDonors;

  // Dynamic counts for quick actions (with 0 default if no unread)
  const invitationCount = getUnreadCountForModule('nimantran') || 0;
  const donationCount = getUnreadCountForModule('donation') || 0;
  const shradhanjaliCount = getUnreadCountForModule('shradhanjali') || 0;

  // Dynamic counts for summary cards
  const newBookingsCount = notifications?.filter(n => (n.type === 'booking' || n.category === 'dharamshala') && !n.isRead)?.length || 0;
  const newDonationsCount = notifications?.filter(n => n.type === 'donation' && !n.isRead)?.length || 0;
  const newNoticesCount = notifications?.filter(n => n.type === 'announcement' && !n.isRead)?.length || 0;
  const newEventsCount = notifications?.filter(n => n.type === 'event' && !n.isRead)?.length || 0;
  const totalUpdatesCount = notifications?.filter(n => !n.isRead)?.length || (newBookingsCount + newDonationsCount + newNoticesCount + newEventsCount);

  const formattedFunds = useMemo(() => {
    if (!totalFundsAmount || totalFundsAmount === 0) return '₹0';
    if (totalFundsAmount >= 100000) return `₹${(totalFundsAmount / 1000).toFixed(0)}k`;
    if (totalFundsAmount >= 1000) return `₹${(totalFundsAmount / 1000).toFixed(1)}k`;
    return `₹${totalFundsAmount}`;
  }, [totalFundsAmount]);

  const unreadCount = getUnreadCountForModule('home');
  const userCommunity = currentUser?.community || '';

  // Deriving isolated community ID
  const communityId = useMemo(() => {
    const comName = currentUser?.community;
    if (comName) {
      return comName.toLowerCase().replace(/\s/g, '_');
    }
    return 'cm_123';
  }, [currentUser]);

  const [homepageContentSettings, setHomepageContentSettings] = useState(null);

  const loadHomepageSettings = useCallback(() => {
    // 1. Check global key first
    const globalSaved = localStorage.getItem('merisamaj_global_homepage_content');
    if (globalSaved) {
      try {
        const parsed = JSON.parse(globalSaved);
        if (parsed && (parsed.hero || parsed.exclusiveFeatures)) {
          setHomepageContentSettings(parsed);
          return;
        }
      } catch (e) {}
    }

    // 2. Fallback to community specific key
    const keysToTry = [
      `community_settings_${communityId}`,
      `community_settings_${currentUser?.communityId}`,
      'community_settings_cm_123'
    ];

    for (const key of keysToTry) {
      if (!key) continue;
      const saved = localStorage.getItem(key);
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (parsed.homepageContent) {
            setHomepageContentSettings(parsed.homepageContent);
            return;
          }
        } catch (e) {}
      }
    }
  }, [communityId, currentUser]);

  useEffect(() => {
    loadHomepageSettings();
    const handleUpdate = () => loadHomepageSettings();
    window.addEventListener('storage', handleUpdate);
    window.addEventListener('merisamaj_homepage_updated', handleUpdate);
    return () => {
      window.removeEventListener('storage', handleUpdate);
      window.removeEventListener('merisamaj_homepage_updated', handleUpdate);
    };
  }, [loadHomepageSettings]);

  const moduleSettings = effectiveUser?.communityModuleSettings || effectiveUser?.communityId?.settings || {};
  const directoryEnabled = moduleSettings.directoryEnabled !== false;
  // Home sections the admin can switch on/off per community
  const showTodayUpdates = moduleSettings.homeTodayUpdatesEnabled !== false;
  const showUpcomingEvents = moduleSettings.homeUpcomingEventsEnabled !== false && moduleSettings.eventEnabled !== false;
  const showCommunityFeed = moduleSettings.homeCommunityFeedEnabled !== false && moduleSettings.socialFeedEnabled !== false;
  const isFeatureEnabled = (path) => {
    if (path === '/member/professional') return directoryEnabled;
    if (path === '/member/directory') return directoryEnabled && moduleSettings.memberDirectoryEnabled !== false;
    if (path === '/member/social' || path === '/member/groups') return moduleSettings.socialFeedEnabled !== false;
    if (path.startsWith('/member/events')) return moduleSettings.eventEnabled !== false;
    if (path.startsWith('/member/invitations')) return moduleSettings.invitationEnabled !== false;
    if (path.startsWith('/member/donation')) return moduleSettings.donationEnabled !== false;
    if (path.startsWith('/member/obituary')) return moduleSettings.obituaryEnabled !== false;
    if (path.startsWith('/member/dharmashala')) return moduleSettings.dharmashalaEnabled !== false;
    if (path.startsWith('/member/fund')) return moduleSettings.fundEnabled !== false;
    if (path.startsWith('/member/voting')) return moduleSettings.votingEnabled !== false;
    if (path.startsWith('/member/census')) return moduleSettings.censusEnabled !== false;
    if (path.startsWith('/member/professional')) return moduleSettings.directoryEnabled !== false; // Professional Network = Directory module
    if (path.startsWith('/member/leadership')) return moduleSettings.leadershipEnabled !== false;
    if (path.startsWith('/member/family') || path.startsWith('/member/profile/family')) return moduleSettings.familyEnabled !== false;
    if (path.startsWith('/member/referral')) return moduleSettings.referralEnabled !== false && referralProgramActive !== false;
    if (path.includes('/success-stories')) return moduleSettings.successStoriesEnabled !== false && moduleSettings.matrimonialEnabled !== false;
    if (path.startsWith('/member/matrimonial')) return moduleSettings.matrimonialEnabled !== false;
    if (path.startsWith('/member/chat')) return moduleSettings.chatEnabled !== false;
    return true;
  };

  const mergedFeatures = useMemo(() => {
    const content = homepageContentSettings?.exclusiveFeatures;
    const base = (!Array.isArray(content) || content.length === 0)
      ? quickActions
      : [...content]
        .filter(f => f.enabled)
        .sort((a, b) => (a.displayOrder || 99) - (b.displayOrder || 99))
        .map(f => {
        const matchedStatic = quickActions.find(qa => qa.path === f.path || qa.label.toLowerCase().includes(f.label.toLowerCase().substring(0, 4)));
        const isGroupFeature = f.path === '/member/groups' || f.label?.toLowerCase() === 'groups';
        const isFundFeature = f.path === '/member/fund' || f.id === 'feature_fund' || (f.label && f.label.toLowerCase().includes('fund'));

        let resolvedPath = f.path;
        let resolvedState = f.state || matchedStatic?.state;

        if (isGroupFeature) {
          resolvedPath = '/member/social';
          resolvedState = { tab: 'groups' };
        } else if (isFundFeature) {
          resolvedPath = '/member/fund';
          resolvedState = null;
        }

        return {
          label: f.label,
          desc: f.desc,
          path: resolvedPath,
          state: resolvedState,
          icon: LucideIcons[f.icon] || Briefcase,
          bgImage: f.bgImage || matchedStatic?.bgImage || 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&w=400&q=80'
        };
        });
    return base.filter(feature => isFeatureEnabled(feature.path));
  }, [homepageContentSettings, quickActions, moduleSettings, isFeatureEnabled]);

  const communityPosts = [...mockPosts].sort((a, b) => {
    const aMatch = a.community === userCommunity ? 1 : 0;
    const bMatch = b.community === userCommunity ? 1 : 0;
    return bMatch - aMatch;
  }).slice(0, 10);

  const personalizedEvents = [...mockEvents].sort((a, b) => {
    const aInCity = currentUser?.city && a.venue?.toLowerCase().includes(currentUser.city.toLowerCase()) ? 1 : 0;
    const bInCity = currentUser?.city && b.venue?.toLowerCase().includes(currentUser.city.toLowerCase()) ? 1 : 0;
    return bInCity - aInCity;
  });

  const displaySuccessStories = [...publishedMatrimonialStories, ...liveSuccessStories];

  const resolveBannerUrl = (url) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:image/') || url.startsWith('blob:')) {
      return url;
    }
    if (url.startsWith('/uploads')) {
      const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5001/api/v1';
      const backendBase = apiBase.replace(/\/api(\/v\d+)?\/?$/, '');
      return `${backendBase}${url}`;
    }
    return url;
  };

  // The AppContent-resolved banner is checked first since it already accounts
  // for a Local Head's per-city override (most specific); the plain
  // Community.bannerUrl is a community-wide fallback used only when nothing
  // more specific has been customized.
  const rawHeroBannerSrc =
    typeof serverHeroImage === 'string' ? serverHeroImage :
    serverHeroImage === undefined ? '' :
    (homepageContentSettings?.hero?.backgroundImage && !homepageContentSettings.hero.backgroundImage.includes('photo-1590050752117-238cb0fb12b1')
      ? homepageContentSettings.hero.backgroundImage
      : null) ||
    effectiveUser?.communityId?.bannerUrl ||
    effectiveUser?.communityBanner ||
    currentUser?.communityId?.bannerUrl ||
    currentUser?.communityBanner ||
    '';

  const heroBannerSrc = resolveBannerUrl(rawHeroBannerSrc);
  const [failedHeroBannerSrc, setFailedHeroBannerSrc] = useState(null);
  const showHeroBanner = Boolean(heroBannerSrc) && failedHeroBannerSrc !== heroBannerSrc;
  const heroLocation = effectiveUser?.city || currentUser?.city || '';

  const handleDonorClick = (donor) => {
    let targetUserId = donor.userId;
    if (!targetUserId) {
      const found = (mockMembers || []).find(m => m.name?.toLowerCase() === donor.name?.toLowerCase() || m.id === donor.id || m._id === donor.id) ||
                    (mockAdmins || []).find(a => a.name?.toLowerCase() === donor.name?.toLowerCase() || a.id === donor.id || a._id === donor.id) ||
                    (liveSubLeaders || []).find(sl => sl.name?.toLowerCase() === donor.name?.toLowerCase() || sl._id === donor.id) ||
                    (liveCommunityHead && liveCommunityHead.name?.toLowerCase() === donor.name?.toLowerCase() ? liveCommunityHead : null);
      if (found) {
        targetUserId = found._id || found.id;
      }
    }
    if (targetUserId) {
      navigate(`/member/directory/${targetUserId}`);
    } else {
      navigate('/member/directory');
    }
  };

  return (
    <div className="min-h-screen bg-surface pb-28">
      {/* ─── TOP HEADER BAR (Scrolls with page so it hides on scroll) ─── */}
      <div className="relative w-full bg-white border-b border-slate-100/90 px-4 py-2.5 flex items-center justify-between">
        {/* Profile Info (Clickable to profile) */}
        <div 
          className="flex items-center gap-3 cursor-pointer group active:scale-[0.98] transition-transform min-w-0" 
          onClick={() => navigate('/member/profile')}
        >
          {/* Square User Avatar */}
          <div className="relative shrink-0">
            {currentUser?.avatar ? (
              <img 
                src={optimizeImage(currentUser.avatar, 160)} 
                decoding="async"
                alt={currentUser.name} 
                className="w-14 h-14 rounded-2xl object-cover border-2 border-purple-100 shadow-xs group-hover:scale-105 transition-transform duration-200"
              />
            ) : (
              <div 
                className="w-14 h-14 rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 text-white font-black text-[20px] flex items-center justify-center shadow-xs border border-purple-200/50 group-hover:scale-105 transition-transform duration-200"
              >
                {(currentUser?.name || userCommunity || 'M').substring(0, 1).toUpperCase()}
              </div>
            )}
          </div>

          <div className="text-left min-w-0">
            <h1 className="text-[16px] sm:text-[18px] font-black text-slate-900 tracking-tight leading-tight truncate">
              {currentUser?.name || 'Member'}
            </h1>
            {/* Sub-community, then location on its own line */}
            {(currentUser?.subCommunity || userCommunity) && (
              <p className="text-[12px] font-bold text-slate-600 truncate mt-0.5">
                {currentUser?.subCommunity || userCommunity}
              </p>
            )}
            {currentUser?.city && (
              <p className="text-[11px] font-semibold text-slate-500 truncate leading-tight">
                📍 {currentUser.city}
              </p>
            )}
          </div>
        </div>

        {/* Right Actions: Language Switcher & Notification Bell */}
        <div className="flex items-center gap-2 shrink-0">
          <LanguageSwitcher />
          <button 
            className="relative w-9 h-9 rounded-xl flex items-center justify-center press-scale transition-all bg-slate-100/90 hover:bg-purple-50 hover:text-purple-700 hover:border-purple-200 text-slate-700 border border-slate-200/80 shadow-2xs"
            onClick={() => navigate('/member/notifications?module=home')}
            title="Notifications"
          >
            <Bell size={18} />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 bg-rose-600 text-white font-black text-[9.5px] rounded-full border-2 border-white flex items-center justify-center shadow-xs">
                {unreadCount > 99 ? '99+' : unreadCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* ─── SAMAJ HERO BANNER ─── */}
      {!showHeroBanner ? (
        <div className="w-full bg-white border-b border-slate-100 px-4 py-8 flex flex-col items-center justify-center text-center">
          {userCommunity && (
            <h2 className="text-[22px] font-black text-purple-700 tracking-tight leading-tight">{userCommunity}</h2>
          )}
          {heroLocation && (
            <p className="text-[14px] font-bold text-purple-600 mt-1">📍 {heroLocation}</p>
          )}
        </div>
      ) : (
      <div className="relative w-full overflow-hidden bg-slate-900 shadow-sm" style={{ minHeight: '180px', maxHeight: '300px' }}>
        {/* Background Image — 100% natural, crisp, untouched as uploaded */}
        <img
          src={optimizeImage(heroBannerSrc, 1200)}
          fetchPriority="high"
          decoding="async"
          alt={userCommunity}
          onError={() => setFailedHeroBannerSrc(heroBannerSrc)}
          className="w-full h-full object-cover object-center"
          style={{ minHeight: '180px', maxHeight: '300px' }}
        />

        {/* Samaj Identity Content — bottom of hero */}
        {(homepageContentSettings?.hero?.title || homepageContentSettings?.hero?.subtitle) && (
          <div className="absolute inset-0 z-10 p-4 flex flex-col justify-end text-left bg-gradient-to-t from-black/70 via-black/20 to-transparent">
            <div className="bg-black/40 backdrop-blur-md p-3 rounded-2xl border border-white/25 max-w-fit shadow-lg space-y-1">
              {homepageContentSettings?.hero?.title && (
                <h2 className="text-white text-[15px] font-extrabold tracking-tight drop-shadow-md">{homepageContentSettings.hero.title}</h2>
              )}
              {homepageContentSettings?.hero?.subtitle && (
                <p className="text-white/90 text-[11px] font-medium leading-snug drop-shadow-sm max-w-xs">{homepageContentSettings.hero.subtitle}</p>
              )}
              {homepageContentSettings?.hero?.buttonText && (
                <button 
                  onClick={() => navigate(homepageContentSettings.hero.buttonLink || '/member/directory')}
                  className="mt-1 px-3.5 py-1.5 bg-[#FF2162] hover:bg-[#E0144C] text-white text-[11px] font-bold rounded-xl flex items-center gap-1 transition-all press-scale shadow-md"
                >
                  {homepageContentSettings.hero.buttonText} <ChevronRight size={12} strokeWidth={2.5} />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* Spacer */}
      <div className="h-4" />

      {/* Everything between the banner and Core Members. Each section renders nothing
          when it has nothing to show, so when ALL are off (e.g. modules switched off for
          the community) this box is empty and the divider after it hides itself. */}
      <div className="home-mid-sections">
      <VerificationPrompt user={{ ...(currentUser || {}), ...(effectiveUser || {}) }} navigate={navigate} />

      {/* ─── APPROVAL PENDING NOTICE BANNER (Visible ONLY when not approved) ─── */}
      {!isApproved && (
        <div className="px-3 mb-5 animate-fade-in-up">
          <div className="bg-gradient-to-br from-amber-500 via-orange-500 to-amber-600 rounded-[24px] p-4 text-white shadow-[0_8px_30px_rgb(245,158,11,0.25)] relative overflow-hidden border border-amber-300/30">
            <div className="absolute -right-4 -bottom-4 w-28 h-28 bg-white/10 rounded-full blur-xl pointer-events-none" />
            <div className="flex items-start gap-3.5 relative z-10">
              <div className="w-10 h-10 bg-white/20 backdrop-blur-md rounded-2xl flex items-center justify-center shrink-0 border border-white/25 shadow-sm mt-0.5">
                <Shield className="text-white animate-pulse" size={20} />
              </div>
              <div className="flex-1 min-w-0 text-left">
                <div className="flex items-center gap-2">
                  <span className="bg-black/25 text-white text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-white/20 backdrop-blur-sm">
                    Approval Pending / अनुमोदन प्रतीक्षित
                  </span>
                </div>
                <h3 className="text-[14px] font-black tracking-tight leading-snug mt-1 text-white">
                  Account Under Community Head Review
                </h3>
                <p className="text-[11px] text-amber-100/90 font-medium mt-1 leading-relaxed">
                  You can call or message leaders, explore Samaj Banner, Core Leaders, Success Stories, and Matrimony. Full access to Social Feed, Directory, and other features will be active once approved by the Community Head.
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    onClick={() => navigate('/member/leadership')}
                    className="px-3.5 py-1.5 bg-white hover:bg-amber-50 text-amber-900 text-[11px] font-extrabold rounded-xl flex items-center gap-1.5 transition-all press-scale shadow-sm"
                  >
                    <Users size={12} /> View Samaj Leaders <ArrowRight size={12} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ─── FULL MEMBER SECTIONS (Visible ONLY when approved by Community Head) ─── */}
      {isApproved && (
        <>
      {/* ─── INTERACTIVE HIGHLIGHTS MODULE ─── */}
      <AnimatedIconCards
        invitationCount={invitationCount}
        donationCount={donationCount}
        shradhanjaliCount={shradhanjaliCount}
        moduleSettings={moduleSettings}
        onNavigate={(path) => {
          if (!path) return;
          if (path.includes('invitation') || path.includes('nimantran')) {
            if (markModuleAsVisited) markModuleAsVisited('nimantran');
          } else if (path.includes('shradhanjali') || path.includes('obituary')) {
            if (markModuleAsVisited) markModuleAsVisited('shradhanjali');
          } else if (path.includes('donation') || path.includes('contribution')) {
            if (markModuleAsVisited) markModuleAsVisited('donation');
          }
          navigate(path);
        }}
      />


      {/* ─── TOP 5 DONORS SECTION ─── */}
      {displayTopDonors.length > 0 && (
      <div className="px-3 mt-6 relative z-10 animate-fade-in-up">
        {/* Header */}
        <div className="flex items-center justify-between mb-3 px-1">
          <div className="flex items-center gap-2">
            <div className="relative">
              <div className="w-7 h-7 rounded-xl flex items-center justify-center bg-gradient-to-br from-[#FF2162] to-[#FF4D85] shadow-[0_4px_12px_rgba(255,33,98,0.25)] border border-[#FF2162]/20">
                <Heart className="text-white animate-pulse" size={13} fill="currentColor" />
              </div>
            </div>
            <h3 className="text-[15px] font-extrabold text-text-primary tracking-tight">Today's Top 5 Donors</h3>
          </div>
          <button 
            onClick={() => navigate('/member/donation/donors')} 
            className="text-[11px] font-bold text-[#FF2162] flex items-center gap-0.5 hover:underline press-scale"
          >
            View All <ChevronRight size={13} strokeWidth={2.5} />
          </button>
        </div>

        {displayTopDonors.length === 0 ? (
          <div className="py-6 px-3 text-center bg-white rounded-2xl border border-slate-100 shadow-xs">
            <div className="w-10 h-10 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center mx-auto mb-2">
              <Heart size={18} className="text-[#FF2162]" fill="currentColor" />
            </div>
            <p className="text-xs font-bold text-slate-800">No Donations Today</p>
            <p className="text-[10px] font-medium text-slate-400 mt-0.5 max-w-[220px] mx-auto">
              No one has donated today yet. Be the first to contribute today!
            </p>
            <button
              onClick={() => navigate('/member/donation')}
              className="mt-3 px-4 py-2 bg-[#FF2162] hover:bg-[#E0144C] text-white text-[11px] font-bold rounded-xl press-scale shadow-sm"
            >
              Explore Campaigns
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {[...displayTopDonors].sort((a, b) => b.amount - a.amount).slice(0, 5).map((donor, idx) => {
              // Select color themes and icons for purposes
              const purposeStr = (donor.purpose || '').toLowerCase();
              const paymentModeStr = (donor.paymentMode || 'Online (UPI)').toLowerCase();
              let purposeIcon = <Home size={11} className="text-amber-500" />;
              let purposeBg = 'bg-amber-50';
              if (purposeStr.includes('schola') || purposeStr.includes('chhatra')) {
                purposeIcon = <GraduationCap size={11} className="text-purple-500" />;
                purposeBg = 'bg-purple-50';
              } else if (purposeStr.includes('gaushala') || purposeStr.includes('cow')) {
                purposeIcon = <span className="text-[10px] leading-none">🐄</span>;
                purposeBg = 'bg-orange-50';
              } else if (purposeStr.includes('vivah') || purposeStr.includes('marri')) {
                purposeIcon = <Heart size={10} className="text-rose-500" fill="currentColor" />;
                purposeBg = 'bg-rose-50';
              } else if (purposeStr.includes('shiksha') || purposeStr.includes('edu')) {
                purposeIcon = <BookOpen size={11} className="text-blue-500" />;
                purposeBg = 'bg-blue-50';
              }

              // Badges for payments
              let paymentBadge = (
                <div className="flex items-center gap-1 text-[9px] font-black text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-100/50">
                  <span>Online (UPI)</span>
                </div>
              );
              if (paymentModeStr.includes('bank')) {
                paymentBadge = (
                  <div className="flex items-center gap-1 text-[9px] font-black text-blue-600 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100/50">
                    <span>Bank Transfer</span>
                  </div>
                );
              } else if (paymentModeStr.includes('cash')) {
                paymentBadge = (
                  <div className="flex items-center gap-1 text-[9px] font-black text-amber-600 bg-amber-50 px-2 py-0.5 rounded-lg border border-amber-100/50">
                  <span>Cash</span>
                </div>
                );
              }

              // Rank Badge color & 3D styling
              const rankGradients = [
                'from-[#FF2162] to-[#FF4D85] shadow-[0_3px_8px_rgba(255,33,98,0.25)]',
                'from-[#A78BFA] to-[#C4B5FD] shadow-[0_3px_8px_rgba(167,139,250,0.2)]',
                'from-[#F59E0B] to-[#FBBF24] shadow-[0_3px_8px_rgba(245,158,11,0.2)]',
                'from-[#94A3B8] to-[#CBD5E1] shadow-[0_3px_6px_rgba(148,163,184,0.15)]',
                'from-[#94A3B8] to-[#CBD5E1] shadow-[0_3px_6px_rgba(148,163,184,0.15)]'
              ];
              const rankGrad = rankGradients[idx] || rankGradients[4];

              return (
                <motion.div
                  key={donor.id || `donor-${idx}`}
                  whileHover={{ y: -2, scale: 1.01, boxShadow: '0 6px 20px rgba(124,58,237,0.06)' }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => handleDonorClick(donor)}
                  className="group/donor flex items-center justify-between p-3 rounded-2xl bg-white border border-slate-100/80 hover:border-purple-200/90 shadow-xs hover:shadow-md transition-all duration-300 cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    {/* 3D Rank Badge */}
                    <div className={`w-[22px] h-[22px] rounded-lg bg-gradient-to-br ${rankGrad} text-white flex items-center justify-center text-[10px] font-black tracking-tight border border-white/20 select-none shrink-0`}>
                      {idx + 1}
                    </div>

                    {/* Square Avatar with Glow Rings */}
                    <div className="relative shrink-0">
                      <div className="w-[42px] h-[42px] rounded-xl overflow-hidden border border-purple-100/80 group-hover/donor:border-[#FF2162]/50 p-[1.5px] bg-white transition-colors shadow-2xs">
                        {donor.avatar ? (
                          <img src={optimizeImage(donor.avatar, 120)} loading="lazy" decoding="async" alt={donor.name} className="w-full h-full object-cover rounded-[9px] group-hover/donor:scale-105 transition-transform duration-300" />
                        ) : (
                          <div className="w-full h-full rounded-[9px] bg-purple-50 text-brand-primary flex items-center justify-center text-[11px] font-black uppercase">
                            {donor.initials}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Details: Name, Purpose, Date */}
                    <div className="flex flex-col text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[13px] font-extrabold text-slate-800 group-hover/donor:text-[#FF2162] tracking-tight leading-tight transition-colors">
                          {donor.name}
                        </span>
                        <span className="text-[9px] font-bold text-purple-600/75 opacity-0 group-hover/donor:opacity-100 transition-opacity flex items-center">
                          Profile <ChevronRight size={10} strokeWidth={3} />
                        </span>
                      </div>
                      <div className="flex flex-col gap-0.5">
                        {/* Purpose badge */}
                        <div className="flex items-center gap-1 mt-0.5">
                          <span className={`w-4 h-4 rounded flex items-center justify-center shrink-0 ${purposeBg} border border-purple-100/10`}>
                            {purposeIcon}
                          </span>
                          <span className="text-[9px] font-bold text-slate-500 truncate max-w-[130px] leading-tight">
                            {donor.purpose}
                          </span>
                        </div>
                        {/* Date info */}
                        <div className="flex items-center gap-1 text-[8.5px] font-semibold text-slate-400 leading-tight">
                          <Calendar size={8} className="text-slate-400" />
                          <span>{donor.date}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Amount and Payment Mode */}
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className="text-[14px] font-black text-emerald-600 leading-none tracking-tight">
                      ₹{new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(donor.amount)}
                    </span>
                    {paymentBadge}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      )}
      {/* ─── DYNAMIC PROMOTIONAL & ANNOUNCEMENT SLIDING BANNERS ─── */}
      <DynamicPromoSlider customBanners={homepageContentSettings?.promotionalBanners} />

      {/* ─── "Watch how the app works" (admin's Home intro video, new members, once) ─── */}
      <HowToUseIntroCard joinedAt={currentUser?.createdAt || currentUser?.joinedAt} />

      {/* ─── TODAY'S UPDATES SECTION ─── */}
      {showTodayUpdates && (
      <div className="mt-5 relative z-10">
        {/* Header */}
        <div className="px-3 flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="relative">
              <div className="w-7 h-7 rounded-xl flex items-center justify-center" style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.15)' }}>
                <Bell className="text-brand-primary" size={14} strokeWidth={2.5} />
              </div>
              {totalUpdatesCount > 0 && (
                <div className="absolute -top-1 -right-1 w-[14px] h-[14px] rounded-full bg-gradient-to-br from-red-400 to-rose-600 border border-white flex items-center justify-center">
                  <span className="text-[7px] text-white font-black">{totalUpdatesCount > 9 ? '9+' : totalUpdatesCount}</span>
                </div>
              )}
            </div>
            <h3 className="text-[15px] font-bold text-text-primary tracking-tight">Today's Updates</h3>
          </div>
          <button onClick={() => navigate('/member/notifications')} className="flex items-center gap-1 text-[11px] font-bold text-brand-primary press-scale px-2.5 py-1 rounded-xl" style={{ background: 'rgba(124,58,237,0.07)', border: '1px solid rgba(124,58,237,0.12)' }}>
            View All <ChevronRight size={13} />
          </button>
        </div>

        {/* Premium metric pill cards */}
        <div className="mx-3 rounded-[24px] overflow-hidden" style={{ background: 'rgba(255,255,255,0.92)', border: '1px solid rgba(124,58,237,0.06)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.9), 0 4px 20px -4px rgba(124,58,237,0.08), 0 12px 32px -8px rgba(124,58,237,0.05)' }}>
          <div className="flex items-stretch">
            {/* New Bookings */}
            <div onClick={() => navigate('/member/dharmashala')} className="flex flex-col items-center justify-center text-center cursor-pointer press-scale flex-1 py-3.5 gap-1.5 relative overflow-hidden group">
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'radial-gradient(ellipse at center, rgba(16,185,129,0.06) 0%, transparent 70%)' }} />
              <div className="w-8 h-8 rounded-[12px] flex items-center justify-center" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.15)' }}>
                <Home className="text-emerald-500" size={14} strokeWidth={2.5} />
              </div>
              <span className="text-[14px] font-black text-text-primary leading-none">{newBookingsCount}</span>
              <span className="text-[8px] font-semibold text-text-muted leading-tight">Bookings</span>
            </div>

            <div className="w-[1px] self-stretch my-3" style={{ background: 'linear-gradient(180deg, transparent, rgba(124,58,237,0.1), transparent)' }} />

            {/* New Funds Received */}
            <div onClick={() => navigate('/member/fund')} className="flex flex-col items-center justify-center text-center cursor-pointer press-scale flex-1 py-3.5 gap-1.5 relative overflow-hidden group">
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'radial-gradient(ellipse at center, rgba(124,58,237,0.06) 0%, transparent 70%)' }} />
              <div className="w-8 h-8 rounded-[12px] flex items-center justify-center" style={{ background: 'rgba(124,58,237,0.1)', border: '1px solid rgba(124,58,237,0.15)' }}>
                <Wallet className="text-brand-primary" size={14} strokeWidth={2.5} />
              </div>
              <span className="text-[14px] font-black text-text-primary leading-none tracking-tight">{formattedFunds}</span>
              <span className="text-[8px] font-semibold text-text-muted leading-tight">Funds</span>
            </div>

            <div className="w-[1px] self-stretch my-3" style={{ background: 'linear-gradient(180deg, transparent, rgba(124,58,237,0.1), transparent)' }} />

            {/* New Contributions */}
            <div onClick={() => navigate('/member/donation')} className="flex flex-col items-center justify-center text-center cursor-pointer press-scale flex-1 py-3.5 gap-1.5 relative overflow-hidden group">
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'radial-gradient(ellipse at center, rgba(244,63,94,0.06) 0%, transparent 70%)' }} />
              <div className="w-8 h-8 rounded-[12px] flex items-center justify-center" style={{ background: 'rgba(244,63,94,0.1)', border: '1px solid rgba(244,63,94,0.15)' }}>
                <Heart className="text-rose-500" size={14} strokeWidth={2.5} />
              </div>
              <span className="text-[14px] font-black text-text-primary leading-none">{newDonationsCount}</span>
              <span className="text-[8px] font-semibold text-text-muted leading-tight">Donations</span>
            </div>

            <div className="w-[1px] self-stretch my-3" style={{ background: 'linear-gradient(180deg, transparent, rgba(124,58,237,0.1), transparent)' }} />

            {/* Important Notice */}
            <div onClick={() => navigate('/member/notifications')} className="flex flex-col items-center justify-center text-center cursor-pointer press-scale flex-1 py-3.5 gap-1.5 relative overflow-hidden group">
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'radial-gradient(ellipse at center, rgba(245,158,11,0.06) 0%, transparent 70%)' }} />
              <div className="w-8 h-8 rounded-[12px] flex items-center justify-center" style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.15)' }}>
                <Megaphone className="text-amber-500" size={14} strokeWidth={2.5} />
              </div>
              <span className="text-[14px] font-black text-text-primary leading-none">{newNoticesCount}</span>
              <span className="text-[8px] font-semibold text-text-muted leading-tight">Notices</span>
            </div>

            <div className="w-[1px] self-stretch my-3" style={{ background: 'linear-gradient(180deg, transparent, rgba(124,58,237,0.1), transparent)' }} />

            {/* New Events */}
            <div onClick={() => navigate('/member/events')} className="flex flex-col items-center justify-center text-center cursor-pointer press-scale flex-1 py-3.5 gap-1.5 relative overflow-hidden group">
              <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300" style={{ background: 'radial-gradient(ellipse at center, rgba(59,130,246,0.06) 0%, transparent 70%)' }} />
              <div className="w-8 h-8 rounded-[12px] flex items-center justify-center" style={{ background: 'rgba(59,130,246,0.1)', border: '1px solid rgba(59,130,246,0.15)' }}>
                <Calendar className="text-blue-500" size={14} strokeWidth={2.5} />
              </div>
              <span className="text-[14px] font-black text-text-primary leading-none">{newEventsCount}</span>
              <span className="text-[8px] font-semibold text-text-muted leading-tight">Events</span>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* ─── CENSUS DASHBOARD BANNER ─── */}
      {/* Census banner: needs the Census module (Admin → Communities → Modules) AND its own User App Edits switch */}
      {moduleSettings.censusEnabled !== false && liveCensusBanner?.enabled !== false && (
        <div className="px-3 mt-5 relative z-10">
          <div
            onClick={() => navigate('/member/census')}
            className="w-full rounded-[28px] shadow-xl shadow-purple-500/15 border border-purple-400/20 text-white relative overflow-hidden cursor-pointer press-scale"
            style={{
              background: liveCensusBanner?.backgroundImage
                ? `url("${optimizeImage(liveCensusBanner.backgroundImage, 1000)}") center/cover no-repeat`
                : 'linear-gradient(135deg, #4C1D95 0%, #6D28D9 50%, #7C3AED 100%)'
            }}
          >
            {/* Darkness & Tint Gradient Overlay */}
            <div 
              className="absolute inset-0 z-0 pointer-events-none" 
              style={{
                background: liveCensusBanner?.overlayGradient === 'dark'
                  ? `linear-gradient(135deg, rgba(15,23,42,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 0%, rgba(30,27,75,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 100%)`
                  : liveCensusBanner?.overlayGradient === 'royal'
                  ? `linear-gradient(135deg, rgba(30,17,69,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 0%, rgba(49,46,129,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 100%)`
                  : liveCensusBanner?.overlayGradient === 'magenta'
                  ? `linear-gradient(135deg, rgba(131,24,67,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 0%, rgba(76,5,25,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 100%)`
                  : `linear-gradient(135deg, rgba(76,29,149,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 0%, rgba(109,40,217,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 50%, rgba(124,58,237,${(liveCensusBanner?.overlayOpacity ?? 75)/100}) 100%)`
              }}
            />

            <div className="absolute top-0 right-0 w-48 h-48 bg-white/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/4 pointer-events-none" />
            <div className="absolute bottom-0 left-0 w-32 h-32 bg-purple-300/10 rounded-full blur-2xl translate-y-1/2 -translate-x-1/4 pointer-events-none" />

            <div className="relative z-10 p-4 pb-2 flex items-center justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <span className="bg-white/15 text-white text-[9px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider border border-white/10 backdrop-blur-md">
                  {censusCity ? `${censusCity} Census` : 'Community Census'}
                </span>
              </div>
              <h3 className="text-[19px] font-bold leading-tight tracking-tight">
                Community Census Dashboard
              </h3>
              <p className="text-white/65 text-[11px] mt-1.5 font-medium leading-snug">
                {censusCity
                  ? <>Members of {censusCity} — men, women &amp; children with percentage</>
                  : <>Detailed breakdown of total members, men, women &amp; children with percentage</>}
              </p>
              
              <button
                onClick={(e) => { e.stopPropagation(); navigate('/member/census'); }}
                className="mt-3 mb-1 px-4 py-1.5 bg-white/12 hover:bg-white/20 border border-white/20 rounded-xl text-white text-[11px] font-bold flex items-center gap-1.5 transition-colors backdrop-blur-md"
              >
                View Details <ArrowRight size={12} />
              </button>
            </div>

            <div className="relative w-[110px] h-[110px] shrink-0 flex items-center justify-center select-none pointer-events-none mr-1">
              <svg viewBox="0 0 160 160" className="w-full h-full">
                <rect x="35" y="25" width="90" height="110" rx="8" fill="#ffffff" />
                <path d="M65 25c0-4 3-7 7-7h26c4 0 7 3 7 7v4H65v-4z" fill="#cbd5e1" />
                <rect x="73" y="15" width="14" height="6" rx="2" fill="#94a3b8" />
                <circle cx="70" cy="55" r="18" fill="#7C3AED" />
                <path d="M70 55 L70 37 A18 18 0 0 1 88 55 Z" fill="#F59E0B" />
                <path d="M70 55 L88 55 A18 18 0 0 1 70 73 Z" fill="#10b981" />
                <path d="M70 55 L70 73 A18 18 0 0 1 52 55 Z" fill="#A78BFA" />
                <rect x="43" y="80" width="30" height="3" rx="1.5" fill="#e2e8f0" />
                <rect x="43" y="87" width="20" height="3" rx="1.5" fill="#e2e8f0" />
                <rect x="97" y="65" width="5" height="25" rx="1" fill="#93c5fd" />
                <rect x="105" y="55" width="5" height="35" rx="1" fill="#8B5CF6" />
                <rect x="113" y="72" width="5" height="18" rx="1" fill="#c084fc" />
                <g transform="translate(10, 10)">
                  <line x1="120" y1="120" x2="145" y2="145" stroke="#374151" strokeWidth="9" strokeLinecap="round" />
                  <circle cx="105" cy="105" r="22" fill="#ffffff" stroke="#374151" strokeWidth="6" />
                  <circle cx="105" cy="105" r="19" fill="#f8fafc" />
                  <rect x="95" y="105" width="4" height="12" rx="1" fill="#10b981" />
                  <rect x="102" y="96" width="4" height="21" rx="1" fill="#f59e0b" />
                  <rect x="109" y="101" width="4" height="16" rx="1" fill="#7C3AED" />
                </g>
              </svg>
              
              <div className="absolute bottom-1 left-0 flex items-end">
                <svg viewBox="0 0 24 32" className="w-8 h-10 drop-shadow-md -mr-1.5">
                  <circle cx="12" cy="7" r="6" fill="#7C3AED" />
                  <path d="M2 28c0-6 4-11 10-11s10 5 10 11" fill="#7C3AED" />
                </svg>
                <svg viewBox="0 0 24 32" className="w-8 h-10 drop-shadow-md z-10 -mr-1.5">
                  <circle cx="12" cy="6" r="6" fill="#ec4899" />
                  <path d="M4 30c0-7 3-12 8-12s8 5 8 12" fill="#ec4899" />
                </svg>
                <svg viewBox="0 0 24 32" className="w-6 h-8 drop-shadow-md">
                  <circle cx="12" cy="6" r="5" fill="#10b981" />
                  <path d="M4 28c0-5 3-9 8-9s8 4 8 9" fill="#10b981" />
                </svg>
              </div>

              <div className="absolute top-1 right-1 w-7 h-7 rounded-full bg-purple-400/80 border border-white/20 flex items-center justify-center shadow-md">
                <Users size={12} className="text-white" />
              </div>
            </div>
          </div>

          <div className="relative z-10 mx-2 mb-2 bg-white/8 backdrop-blur-md rounded-2xl border border-white/10 grid grid-cols-4 divide-x divide-white/10">
            {(() => {
              const total = censusSummary?.totalMembers || 0;
              const males = censusSummary?.malesCount || 0;
              const females = censusSummary?.femalesCount || 0;
              const kids = censusSummary?.kidsCount || 0;

              const malePct = total > 0 ? Math.round((males / total) * 100) : 52;
              const femalePct = total > 0 ? Math.round((females / total) * 100) : 38;
              const kidsPct = total > 0 ? Math.round((kids / total) * 100) : 10;

              return [
                {
                  icon: <Users size={15} className="text-white" />,
                  iconBg: 'bg-purple-400/30',
                  value: total > 0 ? `${total}` : '100%',
                  label: 'Total Members',
                  sublabel: total > 0 ? 'Verified Count' : 'Total Count',
                  bar: 'bg-purple-300',
                  barPct: 100
                },
                {
                  icon: <User size={15} className="text-white" />,
                  iconBg: 'bg-blue-400/30',
                  value: `${malePct}%`,
                  label: 'Men',
                  sublabel: total > 0 ? `${males} members` : '% of Total',
                  bar: 'bg-blue-300',
                  barPct: malePct
                },
                {
                  icon: <User size={15} className="text-white" />,
                  iconBg: 'bg-pink-400/30',
                  value: `${femalePct}%`,
                  label: 'Women',
                  sublabel: total > 0 ? `${females} members` : '% of Total',
                  bar: 'bg-pink-300',
                  barPct: femalePct
                },
                {
                  icon: <Smile size={15} className="text-white" />,
                  iconBg: 'bg-green-400/30',
                  value: `${kidsPct}%`,
                  label: 'Children',
                  sublabel: total > 0 ? `${kids} kids` : '(0-17 yrs)',
                  bar: 'bg-green-300',
                  barPct: kidsPct
                },
              ];
            })().map((stat, i) => (
              <div key={i} className="flex flex-col items-center py-2.5 px-1 gap-0.5">
                <div className={`w-8 h-8 rounded-xl ${stat.iconBg} flex items-center justify-center mb-0.5 border border-white/10`}>
                  {stat.icon}
                </div>
                <span className="text-[14px] font-bold text-white leading-none">{stat.value}</span>
                <span className="text-[8px] font-medium text-white/80 text-center leading-tight">{stat.label}</span>
                <div className="w-full px-1 mt-0.5">
                  <div className="h-[2px] w-full bg-white/10 rounded-full overflow-hidden">
                    <div className={`h-full ${stat.bar} rounded-full`} style={{ width: `${stat.barPct}%` }} />
                  </div>
                </div>
                <span className="text-[7px] text-white/50 text-center leading-tight">{stat.sublabel}</span>
              </div>
            ))}
          </div>

          <div className="relative z-10 mx-2 mb-2 px-3 py-1.5 bg-white/6 border border-white/8 rounded-xl flex items-center gap-2">
            <div className="w-4 h-4 rounded-full bg-white/15 flex items-center justify-center shrink-0">
              <span className="text-[9px] font-bold text-white">i</span>
            </div>
            <p className="text-[10px] text-white/60 font-medium leading-tight">
              View detailed community member count &amp; percentage breakdown in this dashboard.
            </p>
          </div>
        </div>
      </div>
      )}
      {/* ─── END CENSUS DASHBOARD BANNER ─── */}

      {/* ─── BENTO GRID (QUICK ACTIONS) ─── */}
      {/* Nothing at all (no heading, no empty grid, no margin) when every feature is switched off */}
      {mergedFeatures.length > 0 && (
      <div className="px-3 mt-6 relative z-10">
        <div className="flex items-center justify-between mb-4 px-0.5">
          <h3 className="text-[13px] font-black text-text-secondary tracking-widest uppercase">Exclusive Features</h3>
          <div className="h-[1.5px] flex-1 mx-3 rounded-full" style={{ background: 'linear-gradient(90deg, rgba(124,58,237,0.15), transparent)' }} />
          <span className="text-[10px] font-bold tracking-wider" style={{ color: 'rgba(124,58,237,0.5)' }}>{mergedFeatures.length} {mergedFeatures.length === 1 ? 'FEATURE' : 'FEATURES'}</span>
        </div>
        <div className="grid grid-cols-2 gap-3.5">
          {mergedFeatures.map((action, idx) => {
            const moduleKey = getFeatureModuleKey(action);
            const moduleUnreadCount = (getUnreadCountForModule && getUnreadCountForModule(moduleKey)) || 0;
            const hasUnread = moduleUnreadCount > 0;

            return (
              <motion.button
                key={action.label}
                onClick={() => {
                  if (markModuleAsVisited) {
                    markModuleAsVisited(moduleKey);
                  }
                  if (action.path === '/member/groups' || action.state?.tab === 'groups' || action.label?.toLowerCase() === 'groups') {
                    navigate('/member/social', { state: { tab: 'groups' } });
                  } else if (action.path === '/member/fund' || action.label?.toLowerCase().includes('fund')) {
                    navigate('/member/fund');
                  } else {
                    navigate(action.path, action.state ? { state: action.state } : undefined);
                  }
                }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08 + (idx * 0.05), type: 'spring', stiffness: 300, damping: 25 }}
                whileHover={{ y: -5, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                className={`rounded-[28px] bg-white text-left w-full flex flex-col justify-between min-h-[160px] relative overflow-hidden group shadow-lg`}
                style={{ padding: '18px' }}
              >
                {/* Background Image & Overlay */}
                <img 
                  src={optimizeImage(action.bgImage, 400)} 
                  loading="lazy" decoding="async" 
                  alt={action.label} 
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105" 
                />
                <div className="absolute inset-0 bg-black/15 transition-opacity duration-300 group-hover:bg-black/25" />

                {/* Red Alarm / New Update Pill on Card Corner */}
                {hasUnread && (
                  <div className="absolute top-3 right-3 z-30 flex items-center gap-1 px-2 py-0.5 rounded-full bg-gradient-to-r from-red-500 via-rose-500 to-red-600 text-white shadow-lg shadow-rose-600/50 border border-white/60 animate-pulse">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping shrink-0" />
                    <Bell size={10} className="text-white fill-white shrink-0" />
                    <span className="text-[9.5px] font-black tracking-tight leading-none">
                      {moduleUnreadCount > 1 ? `${moduleUnreadCount} NEW` : 'NEW'}
                    </span>
                  </div>
                )}

                {/* Icon & Arrow Row */}
                <div className="w-full flex items-center justify-between z-10 relative">
                  <div 
                    className="relative w-12 h-12 bg-white/20 backdrop-blur-md border border-white/30 icon-squircle shadow-lg group-hover:scale-110 group-hover:rotate-3 transition-all duration-300 group-hover:bg-white/30"
                    style={{ boxShadow: '0 4px 16px rgba(0,0,0,0.25), inset 0 1px 0 rgba(255,255,255,0.4)' }}
                  >
                    <action.icon size={22} className="text-white relative z-10 drop-shadow-md" strokeWidth={2.2} />
                    {hasUnread && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-rose-500 border-2 border-white shadow-md ring-2 ring-rose-400/50 animate-bounce z-20" />
                    )}
                  </div>
                  <div 
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 shadow-sm transition-all duration-300 ${
                      hasUnread ? 'opacity-0' : 'opacity-100'
                    } bg-white/20 backdrop-blur-sm border border-white/30 group-hover:bg-white group-hover:border-white`}
                  >
                    <ChevronRight size={14} className="text-white group-hover:text-brand-primary group-hover:translate-x-0.5 transition-all duration-300" />
                  </div>
                </div>

                {/* Text content - styled with text shadow directly over clear background */}
                <div className="mt-4 z-10 relative text-left">
                  <span 
                    className="font-black text-white leading-snug tracking-tight block text-[15px]"
                    style={{ textShadow: '0 2px 8px rgba(0, 0, 0, 0.9), 0 1px 3px rgba(0, 0, 0, 0.9)' }}
                  >
                    {action.label}
                  </span>
                  <span 
                    className="text-[11px] font-bold text-white/95 mt-1 block leading-tight"
                    style={{ textShadow: '0 1px 4px rgba(0, 0, 0, 0.9)' }}
                  >
                    {action.desc}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>
      )}

      {/* ─── SECTION DIVIDER ─── (only between Features and Success Stories; the divider
          before Core Members below already separates everything else — two in a row
          left a big empty gap when a community has its modules switched off) */}
      {mergedFeatures.length > 0 && displaySuccessStories.length > 0 && (
        <div className="mx-3 mt-8 mb-6 h-[1px] bg-gradient-to-r from-transparent via-purple-200/40 to-transparent" />
      )}
        </>
      )}

      {/* Show success stories only when real stories are available. */}
      {displaySuccessStories.length > 0 && (
      <div className={`px-0 relative z-10 ${mergedFeatures.length > 0 ? '' : 'mt-6'}`}>
        <div className="px-3 flex items-center justify-between mb-4">
          <h3 className="text-[17px] font-bold text-text-primary tracking-tight">Success Stories</h3>
          <button 
            onClick={() => navigate('/member/matrimonial')} 
            className="text-[13px] text-pink-600 font-bold press-scale flex items-center gap-0.5"
          >
            Find Your Perfect Match <ChevronRight size={16} />
          </button>
        </div>
        
        {/* Featured Story */}
        {displaySuccessStories.length > 0 && displaySuccessStories[0].featured && (
          <div className="px-3 mb-4">
            <div 
              onClick={() => navigate(displaySuccessStories[0]._id ? `/member/matrimonial/success-stories/${displaySuccessStories[0]._id}` : '/member/matrimonial')}
              className="w-full h-[220px] rounded-[24px] relative overflow-hidden shadow-lg shadow-purple-500/15 cursor-pointer active:scale-[0.98] transition-transform border border-purple-100/20"
            >
              <img src={optimizeImage(displaySuccessStories[0].coverImage || displaySuccessStories[0].avatar, 800)} loading="lazy" decoding="async" alt={displaySuccessStories[0].title || displaySuccessStories[0].groomName} className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
              <div className="absolute inset-0 p-5 flex flex-col justify-end">
                <div className="flex items-center gap-2 mb-2">
                  <span className="bg-amber-400 text-amber-900 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm flex items-center gap-1"><LucideIcons.Star size={12} fill="currentColor" /> Featured Match</span>
                </div>
                <h4 className="text-white text-[24px] font-serif font-bold leading-tight drop-shadow-md">
                  {displaySuccessStories[0].title || displaySuccessStories[0].groomName}
                </h4>
                <p className="text-white/80 text-[13px] font-medium mt-1">
                  {displaySuccessStories[0].shortDescription || `Married in ${displaySuccessStories[0].marriageDate}`}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide gap-3 pb-4 px-3">
          {displaySuccessStories.filter(s => !s.featured).map((story, idx) => (
            <div 
              key={story.id || story._id || `story-${idx}`} 
              onClick={() => navigate(story._id ? `/member/matrimonial/success-stories/${story._id}` : '/member/matrimonial')}
              className="snap-center shrink-0 w-[275px] h-[340px] rounded-[28px] relative overflow-hidden shadow-lg shadow-purple-500/10 active:scale-[0.98] transition-transform cursor-pointer border border-white/10"
            >
              <img src={optimizeImage(story.coverImage || story.avatar, 600)} loading="lazy" decoding="async" alt={story.title || story.groomName} className="absolute inset-0 w-full h-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
              
              <div className="absolute inset-0 p-5 flex flex-col justify-end">
                <div className="bg-pink-500/85 backdrop-blur-md text-white text-[10px] font-bold px-3 py-1 rounded-full uppercase tracking-widest inline-flex self-start mb-3 shadow-sm border border-pink-400/40">
                  {story.tag || 'Met through Samaj Matrimony'}
                </div>
                <h4 className="text-white text-[21px] font-serif font-bold leading-tight drop-shadow-md">
                  {story.title || ((story.groomId?.name || story.groomName) && (story.brideId?.name || story.brideName)
                    ? `${story.groomId?.name || story.groomName} & ${story.brideId?.name || story.brideName}`
                    : story.groomName)}
                </h4>
                <p className="text-white/75 text-[12px] font-medium mt-1 drop-shadow-sm flex items-center gap-1.5">
                  <Heart size={12} className="text-pink-400" fill="currentColor" /> 
                  Married in {story.weddingDate ? (isNaN(new Date(story.weddingDate).getTime()) ? story.weddingDate : new Date(story.weddingDate).toLocaleDateString()) : (story.marriageDate || '2024')}
                </p>
                <div className="mt-3 pt-3 border-t border-white/15">
                  <p className="text-white/85 text-[13px] italic font-medium leading-snug drop-shadow-sm line-clamp-3">
                    "{story.quote || story.shortDescription}"
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      )}
      </div>
      {/* ─── SECTION DIVIDER ─── (hidden when nothing is shown above it, so Core
          Members sits right under the banner instead of after an empty gap) */}
      <div className="mx-3 mt-6 mb-6 h-[1px] bg-gradient-to-r from-transparent via-purple-200/40 to-transparent [.home-mid-sections:empty+&]:hidden" />

      {/* ─── YOUR LEADERS (Samaj Netrutva) ─── */}
      {/* Shows every Community Head / Local Head group the admin toggled "Yes" for
          on the Home page — "View All" always shows every group, visible or not. */}
      <div className="px-3 mb-8">
        {(() => {
          const badgeColorFor = (role) => {
            const r = (role || '').toLowerCase();
            if (r.includes('vice')) return 'bg-[#7c3aed]';
            if (r.includes('secretary') || r.includes('सचिव')) return 'bg-[#ff3b68]';
            if (r.includes('treasurer') || r.includes('कोषाध्यक्ष')) return 'bg-[#00a651]';
            return 'bg-amber-500';
          };

          return (
            <div className="flex flex-col gap-5">
              {/* Core Committee Header */}
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-[18px] font-bold text-text-primary tracking-tight">Core Members</h3>
                  <p className="text-[12px] text-text-secondary font-medium">Core Committee</p>
                </div>
                <button onClick={() => navigate('/member/leadership')} className="text-[13px] text-brand-primary font-bold press-scale flex items-center gap-1">
                  View All <ChevronRight size={16} />
                </button>
              </div>

              {leadershipLoading ? (
                <div className="relative w-full rounded-[24px] bg-gradient-to-r from-[#1e1145] via-[#2d1b69] to-[#4C1D95] border border-purple-400/10 p-5 shrink-0 min-h-[170px] flex flex-col justify-between animate-pulse">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-full bg-white/20" />
                    <div className="h-4 bg-white/20 rounded-full w-24" />
                  </div>
                  <div className="space-y-2 mt-4">
                    <div className="h-5 bg-white/20 rounded-md w-40" />
                    <div className="h-3 bg-white/10 rounded-md w-28" />
                  </div>
                  <div className="flex gap-2 w-full mt-4">
                    <div className="flex-1 h-7 bg-white/15 rounded-xl" />
                    <div className="flex-1 h-7 bg-white/15 rounded-xl" />
                  </div>
                </div>
              ) : homeVisibleGroups.length === 0 ? (
                <div className="relative w-full rounded-[24px] bg-gradient-to-r from-[#1e1145] via-[#2d1b69] to-[#4C1D95] border border-purple-400/10 p-5 shrink-0 min-h-[170px] flex flex-col justify-center items-start shadow-xl shadow-purple-500/10">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-9 h-9 rounded-full border-2 border-amber-400/60 flex items-center justify-center bg-black/20 shrink-0">
                      <Crown size={16} className="text-amber-400 fill-amber-400" />
                    </div>
                    <span className="bg-purple-500/80 text-white text-[9px] font-bold px-3 py-0.5 rounded-full uppercase tracking-wider border border-purple-400/30">
                      Community Leadership
                    </span>
                  </div>
                  <h4 className="text-white text-[16px] font-bold leading-tight mt-1">No Head Assigned Yet</h4>
                  <p className="text-purple-200/70 text-[11px] font-medium mt-1">Community head appointment is currently pending.</p>
                </div>
              ) : (
                homeVisibleGroups.map((g, gIdx) => {
                  const head = g.head || {};
                  const headId = head._id || head.id;
                  const scopeLabel = g.scope === 'local_head' ? 'Local Community Head' : 'Community Head';
                  const subLabel = g.scope === 'local_head' ? 'Local Sub-Head' : 'Sub-Community Head';
                  const groupSubHeads = g.subHeads || [];

                  return (
                    <div key={`${g.scope}-${g.group}-${gIdx}`} className="flex flex-col gap-3">
                      {/* Group label */}
                      <div className="flex items-center gap-2 px-0.5">
                        <div className="w-1 h-4 bg-sky-500 rounded-full" />
                        <span className="text-[12px] font-black text-slate-700 uppercase tracking-wide">{g.group}</span>
                        <span className="text-[11px] font-bold text-slate-400">· {scopeLabel}</span>
                      </div>

                      {/* Head banner card */}
                      <div
                        onClick={() => navigate('/member/leadership', { state: { selectedId: headId } })}
                        className="relative w-full rounded-[24px] shadow-xl shadow-sky-500/10 border border-sky-200 overflow-hidden p-5 shrink-0 cursor-pointer active:scale-[0.99] transition-all duration-300 min-h-[170px]"
                        style={{ background: '#FFFFFF' }}
                      >
{/* Leader photo — only a real uploaded photo; otherwise their initials */}
                        <div className="absolute right-0 top-0 bottom-0 w-[45%] h-full pointer-events-none z-0 bg-gradient-to-br from-sky-100 via-indigo-50 to-purple-100 flex items-center justify-center">
                          <span className="text-[56px] font-black text-sky-700/25 tracking-tight select-none">{getInitials(head.name)}</span>
                        </div>
                        {isRealPhoto(head.avatar) && (
                          <img
                            src={optimizeImage(head.avatar, 400)}
                            loading="lazy" decoding="async" 
                            className="absolute right-0 top-0 bottom-0 w-[45%] h-full object-cover object-[center_20%] pointer-events-none z-0"
                            alt={head.name}
                            onError={(e) => { e.currentTarget.style.display = 'none'; }}
                          />
                        )}

                        <div className="relative z-10 flex flex-col justify-between h-full w-[52%] min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-9 h-9 rounded-full border-2 border-amber-400 flex items-center justify-center bg-white shadow-sm shrink-0">
                              <Crown size={16} className="text-amber-500 fill-amber-500" />
                            </div>
                            <span className="bg-sky-600 text-white text-[9px] font-bold px-3 py-0.5 rounded-full uppercase tracking-wider truncate min-w-0">
                              {head.designation || scopeLabel}
                            </span>
                          </div>

                          <div className="mt-3.5">
                            <h4 className="text-slate-900 text-[17px] font-bold leading-tight tracking-tight break-words">
                              {head.name}
                            </h4>
                            <p className="text-sky-700 text-[11px] font-bold mt-0.5 uppercase tracking-wide break-words">
                              {head.designation || scopeLabel}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5 my-3 w-28">
                            <div className="h-[1px] flex-1 bg-amber-400/40" />
                            <div className="w-1 h-1 rotate-45 bg-amber-400" />
                            <div className="h-[1px] flex-1 bg-amber-400/40" />
                          </div>

                          <div className="flex items-start gap-1.5 text-slate-600 text-[10px] font-medium mb-3.5 min-w-0">
                            <MapPin size={11} className="text-slate-500 shrink-0 mt-px" />
                            <span className="break-words min-w-0">{[head.city, head.state].filter(Boolean).join(', ') || scopeLabel}</span>
                          </div>

                          <div className="flex gap-2 w-full" onClick={(e) => e.stopPropagation()}>
                            <a
                              href={`tel:${head.phone || ''}`}
                              className="flex-1 py-1.5 rounded-xl bg-sky-600 text-white text-[10px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform text-center shadow-sm"
                            >
                              <Phone size={11} /> Call
                            </a>
                            <button
                              onClick={() => {
                                if (headId && /^[0-9a-fA-F]{24}$/.test(headId.toString())) {
                                  navigate(`/member/chat/member/${headId}`);
                                } else {
                                  navigate('/member/leadership');
                                }
                              }}
                              className="flex-1 py-1.5 rounded-xl bg-white border border-sky-300 text-sky-700 text-[10px] font-bold flex items-center justify-center gap-1.5 active:scale-95 transition-transform shadow-sm"
                            >
                              <MessageCircle size={11} /> Chat
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* This group's sub-heads */}
                      {groupSubHeads.length > 0 && (
                        <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-1 -mx-3 px-3">
                          {groupSubHeads.map((member, idx) => {
                            const badgeColor = badgeColorFor(member.designation || member.role);
                            const avatar = member.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(member.name)}&background=6C3BFF&color=ffffff&bold=true`;
                            const displayRole = (member.designation && member.designation !== 'user') ? member.designation : (member.role && member.role !== 'user' ? member.role : subLabel);
                            const memberId = member._id || member.id;

                            return (
                              <div
                                key={memberId || `sub-${gIdx}-${idx}`}
                                onClick={() => navigate('/member/leadership', { state: { selectedId: memberId } })}
                                className="shrink-0 w-[calc((100vw-56px)/3.1)] max-w-[130px] bg-white rounded-3xl flex flex-col items-center cursor-pointer transition-all duration-300 pb-2.5 shadow-[0_4px_16px_rgba(0,0,0,0.03)] border border-purple-50 hover:border-purple-200 overflow-hidden"
                              >
                                <div className="w-full aspect-[4/3.8] overflow-hidden bg-gray-50 shrink-0 mb-1.5 pointer-events-none rounded-t-3xl">
                                  <img src={optimizeImage(avatar, 160)} loading="lazy" decoding="async" className="w-full h-full object-cover" alt={member.name} />
                                </div>

                                <span className={`text-white text-[7.5px] font-black px-1.5 py-0.5 rounded-md shadow-sm leading-none mb-1.5 shrink-0 ${badgeColor}`}>
                                  {displayRole}
                                </span>

                                <h4 className="text-slate-900 text-[9.5px] font-extrabold text-center leading-tight mb-2 px-1 h-5 flex items-center justify-center truncate w-full">
                                  {member.name}
                                </h4>

                                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                  <a
                                    href={`tel:${member.phone || ''}`}
                                    className="w-6 h-6 rounded-full bg-purple-50 flex items-center justify-center text-purple-600 hover:bg-purple-600 hover:text-white transition-colors"
                                  >
                                    <Phone size={10} />
                                  </a>
                                  <button
                                    onClick={() => {
                                      if (memberId && /^[0-9a-fA-F]{24}$/.test(memberId.toString())) {
                                        navigate(`/member/chat/member/${memberId}`);
                                      } else {
                                        navigate('/member/leadership');
                                      }
                                    }}
                                    className="w-6 h-6 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600 hover:bg-emerald-600 hover:text-white transition-colors"
                                  >
                                    <MessageCircle size={10} />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          );
        })()}
      </div>

      {/* ─── APPROVED MEMBER ONLY BOTTOM SECTIONS ─── */}
      {isApproved && (
        <>
          {/* ─── SECTION DIVIDER ─── */}
          <div className="mx-3 mt-8 mb-6 h-[1px] bg-gradient-to-r from-transparent via-purple-200/40 to-transparent" />

          {/* ─── UPCOMING EVENTS ─── */}
          {showUpcomingEvents && (<>
          <div className="px-0">
            <div className="px-3 flex items-center justify-between mb-4">
              <div>
                <h3 className="text-[17px] font-bold text-text-primary tracking-tight">Upcoming Events</h3>
                <p className="text-[11px] text-text-secondary font-medium mt-0.5">Upcoming Events</p>
              </div>
              <button onClick={() => navigate('/member/events')} className="text-[13px] text-brand-primary font-bold press-scale flex items-center gap-0.5">
                View More <ChevronRight size={16} />
              </button>
            </div>
            <div className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide gap-3 pb-3 px-3">
              {personalizedEvents.slice(0, 4).map((event, idx) => {
                const gradients = {
                  Cultural: 'from-purple-500 to-violet-600',
                  Education: 'from-blue-500 to-cyan-600',
                  Matrimonial: 'from-pink-500 to-rose-600',
                  Health: 'from-emerald-500 to-teal-600',
                  Sports: 'from-orange-500 to-amber-600',
                };
                const catGradient = gradients[event.category] || gradients.Cultural;
                return (
                  <div
                    key={event.id || event._id || `event-${idx}`}
                    className="snap-center shrink-0 w-[260px] card-neo overflow-hidden cursor-pointer active:scale-[0.97] transition-transform"
                    onClick={() => navigate(`/member/events/${event._id || event.id}`)}
                  >
                    {/* Image / Gradient Header */}
                    <div className="h-[100px] relative flex items-center justify-center overflow-hidden bg-gray-900 rounded-t-[24px]">
                      {event.image ? (
                        <img 
                          src={optimizeImage(event.image, 600)} 
                          loading="lazy" decoding="async" 
                          alt={event.title} 
                          className="absolute inset-0 w-full h-full object-cover opacity-90 transition-transform duration-300 hover:scale-105"
                        />
                      ) : (
                        <div className={`absolute inset-0 bg-gradient-to-br ${catGradient}`} />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/10" />
                      
                      {!event.image && (
                        <CalendarDays size={48} className="text-white/10 absolute right-2 top-2" />
                      )}
                      
                      <div className="absolute bottom-[-12px] left-3 z-10">
                        <div className="w-[42px] h-[48px] bg-white rounded-xl shadow-md flex flex-col items-center justify-center border border-purple-100/30">
                          <span className="text-[17px] font-bold text-text-primary leading-none">{event.day}</span>
                          <span className="text-[8px] font-bold text-brand-primary mt-0.5 uppercase">{event.monthShort}</span>
                        </div>
                      </div>
                      {event.isFeatured && (
                        <span className="absolute top-2 left-2 bg-amber-400 text-amber-900 text-[8px] font-bold px-2 py-0.5 rounded-full shadow-sm">
                          ★ Featured
                        </span>
                      )}
                      <span className="absolute top-2 right-2 bg-black/30 backdrop-blur-md text-white text-[9px] font-bold px-2 py-0.5 rounded-full border border-white/10">
                        {event.category}
                      </span>
                    </div>
                    {/* Card Body */}
                    <div className="p-3 pt-5">
                      <h4 className="font-bold text-[13px] text-text-primary leading-snug line-clamp-2">{event.titleEn || event.title}</h4>
                      <div className="flex flex-col gap-1 mt-2">
                        <p className="text-[11px] text-text-secondary flex items-center gap-1 line-clamp-1">
                          <Clock size={10} className="text-text-muted shrink-0" /> {event.timeEn || event.time}
                        </p>
                        <p className="text-[11px] text-text-secondary flex items-center gap-1 line-clamp-1">
                          <MapPin size={10} className="text-text-muted shrink-0" /> {(event.venueEn || event.venue).split(',')[0]}
                        </p>
                      </div>
                      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-purple-100/20">
                        <span className="text-[10px] text-text-secondary font-medium flex items-center gap-1">
                          <Users size={10} className="text-text-muted" /> {event.interested || event.attendees}+ Likes
                        </span>
                        {event.isRegistered ? (
                          <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100 flex items-center gap-0.5">
                            ✓ RSVP'd
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-brand-primary bg-purple-50 px-2 py-0.5 rounded-full border border-purple-100/50">
                            Join →
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ─── SECTION DIVIDER ─── */}
          <div className="mx-3 mt-8 mb-6 h-[1px] bg-gradient-to-r from-transparent via-purple-200/40 to-transparent" />
          </>)}

          {/* ─── COMMUNITY FEED PREVIEW ─── */}
          {showCommunityFeed && (<>
          <div className="px-3">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-[17px] font-bold text-text-primary tracking-tight">Community Feed</h3>
              <button onClick={() => navigate('/member/social')} className="text-[13px] text-social-module font-bold press-scale flex items-center gap-0.5">
                View All <ChevronRight size={16} />
              </button>
            </div>
            <div className="flex overflow-x-auto snap-x snap-mandatory scrollbar-hide gap-3 pb-2 -mx-3 px-3">
              {communityPosts.slice(0, 5).map((post, i) => {
                const matchedMember = mockMembers.find(m => m.name === post.author.name) || mockAdmins.find(a => a.name === post.author.name);
                const handleAuthorClick = (e) => {
                  if (matchedMember) {
                    e.stopPropagation();
                    navigate(`/member/directory/${matchedMember.id}`);
                  }
                };

                return (
                  <div key={post.id} className="card-neo p-4 press-scale animate-stagger-fade-in shrink-0 w-[275px] snap-center" style={{ animationDelay: `${i * 80}ms` }} onClick={() => navigate(`/member/social/${post.id}`)}>
                    <div className="flex items-center gap-3 mb-3">
                      <div onClick={handleAuthorClick} className={matchedMember ? 'cursor-pointer' : ''}>
                        <Avatar initials={post.author.initials} size="sm" />
                      </div>
                      <div className="flex-1">
                        <h4 onClick={handleAuthorClick} className={`text-[14px] font-bold text-text-primary ${matchedMember ? 'cursor-pointer hover:underline hover:text-brand-primary' : ''}`}>{post.author.name}</h4>
                        <p className="text-[12px] text-text-secondary">{post.community} · {post.timestamp}</p>
                      </div>
                    </div>
                  <p className="text-[14px] text-text-primary leading-relaxed line-clamp-2">{post.content}</p>
                  <div className="flex items-center gap-5 mt-3 pt-3 border-t border-purple-100/20">
                    <span className="text-[13px] text-text-secondary font-medium">❤️ {post.likes}</span>
                    <span className="text-[13px] text-text-secondary font-medium">💬 {post.comments}</span>
                  </div>
                </div>
                );
              })}
            </div>
          </div>

          {/* ─── SECTION DIVIDER ─── */}
          <div className="mx-3 mt-8 mb-6 h-[1px] bg-gradient-to-r from-transparent via-purple-200/40 to-transparent" />
          </>)}

          {/* ─── REFER & EARN BANNER ─── (only while Admin has the program ON) */}
          {referralProgramActive === true && moduleSettings.referralEnabled !== false && (
          <div className="px-3 mb-8">
            <ReferAndEarnBanner />
          </div>
          )}

          {/* ─── SECTION DIVIDER ─── */}
          <div className="mx-3 mt-2 mb-6 h-[1px] bg-gradient-to-r from-transparent via-purple-200/40 to-transparent" />

          {/* ─── END OF FEED ILLUSTRATION ─── */}
          {liveFooterArtwork?.enabled !== false && (
            <div
              className={`mt-8 relative w-full flex flex-col items-center justify-end overflow-hidden bg-gradient-to-b from-transparent to-purple-50/50 ${liveFooterArtwork?.artworkType === 'image' && liveFooterArtwork?.backgroundImage ? 'h-auto min-h-[320px] max-h-[70vh] sm:h-[450px] sm:max-h-none pb-24 sm:pb-40 -mb-8 sm:-mb-[120px]' : 'h-[360px] sm:h-[450px] pb-[128px] sm:pb-[160px] -mb-[88px] sm:-mb-[120px]'}`}
              style={liveFooterArtwork?.artworkType === 'image' && footerImageAspectRatio ? { aspectRatio: `${footerImageAspectRatio}`, maxHeight: '70vh' } : undefined}
            >
              {/* Background Artwork: Custom Image (100% natural) or SVG CityLandscape */}
              {liveFooterArtwork?.artworkType === 'image' && liveFooterArtwork?.backgroundImage ? (
                <img 
                  src={optimizeImage(liveFooterArtwork.backgroundImage, 1200)} 
                  loading="lazy" decoding="async" 
                  alt="Footer Background" 
                  onLoad={e => {
                    const { naturalWidth, naturalHeight } = e.currentTarget;
                    if (naturalWidth && naturalHeight) setFooterImageAspectRatio(naturalWidth / naturalHeight);
                  }}
                  className="absolute inset-0 w-full h-full object-contain object-center select-none pointer-events-none"
                />
              ) : (
                <div className="absolute inset-0 w-full h-full pointer-events-none select-none text-brand-primary">
                  <CityLandscape className="w-full h-full" />
                </div>
              )}
              
              {/* End text — a field the admin left empty is not shown; the defaults are
                  used only until the content loads or for older content without the field */}
              {(() => {
                const pick = (key, fallback) => String((liveFooterArtwork ? liveFooterArtwork[key] : undefined) ?? fallback).trim();
                const hashtag = pick('hashtagText', '#ApniSamaj');
                const title = pick('caughtUpTitle', "You're all caught up!");
                const subtitle = pick('caughtUpSubtitle', 'Check back later for new updates');
                return (
                  <div className="relative z-10 flex flex-col items-center">
                    {hashtag && (
                      <h3 className="text-brand-primary/40 text-[clamp(30px,10vw,42px)] sm:text-[42px] font-black italic tracking-tighter mb-2 drop-shadow-md leading-none select-none">
                        {hashtag}
                      </h3>
                    )}
                    {(title || subtitle) && (
                      <div className="bg-white/85 backdrop-blur-xl px-6 py-2.5 rounded-2xl border border-purple-200/40 shadow-sm flex flex-col items-center text-center">
                        {title && (
                          <span className="text-text-secondary text-[14px] font-black tracking-wide">
                            {title}
                          </span>
                        )}
                        {subtitle && (
                          <span className="text-text-muted text-[11px] font-medium mt-0.5">
                            {subtitle}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
          )}

        </>
      )}

      {adminBroadcastPopup && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 sm:p-6" role="presentation">
          <button
            type="button"
            aria-label="Dismiss announcement"
            onClick={() => closeAdminBroadcastPopup(false)}
            className="absolute inset-0 cursor-default"
          />
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-broadcast-title"
            className="relative z-10 w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-[28px] bg-white shadow-[0_28px_90px_rgba(15,23,42,0.35)] animate-in fade-in zoom-in-95 duration-200"
          >
            <button
              type="button"
              aria-label="Close announcement"
              onClick={() => closeAdminBroadcastPopup(false)}
              className="absolute right-3 top-3 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-500 shadow-sm hover:bg-slate-100 hover:text-slate-900"
            >
              <X size={18} />
            </button>
            {adminBroadcastPopup.imageUrl ? (
              <img src={optimizeImage(adminBroadcastPopup.imageUrl, 800)} decoding="async" alt="Announcement" className="h-44 sm:h-52 w-full object-cover" />
            ) : (
              <div className="flex h-36 items-center justify-center bg-gradient-to-br from-violet-700 via-purple-600 to-fuchsia-500">
                <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/35 bg-white/15 text-white shadow-lg backdrop-blur-sm">
                  <Megaphone size={34} />
                </div>
              </div>
            )}
            <div className="px-6 pb-6 pt-5 text-center sm:px-8 sm:pb-8">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-[10px] font-black uppercase tracking-[0.14em] text-violet-700">
                <Megaphone size={12} /> Admin announcement
              </span>
              <h2 id="admin-broadcast-title" className="mt-3 text-xl font-black leading-tight text-slate-900 sm:text-2xl">
                {adminBroadcastPopup.title || 'Community Announcement'}
              </h2>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-600 sm:text-base">
                {adminBroadcastPopup.message}
              </p>
              <div className="mt-7 space-y-3">
                <button
                  type="button"
                  onClick={() => closeAdminBroadcastPopup(true)}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-700 to-purple-600 px-5 py-4 text-sm font-black tracking-wide text-white shadow-lg shadow-violet-500/25 transition hover:brightness-105 active:scale-[0.99]"
                >
                  View notification <ArrowRight size={17} />
                </button>
                <button
                  type="button"
                  onClick={() => closeAdminBroadcastPopup(false)}
                  className="w-full rounded-xl py-2 text-sm font-bold text-rose-700 hover:bg-rose-50"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

    </div>
  );
};

export default HomePage;
