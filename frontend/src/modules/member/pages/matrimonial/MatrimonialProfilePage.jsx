import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft, Heart, Check, Star, Bookmark, BookmarkCheck, ShieldCheck, Crown,
  MapPin, Briefcase, GraduationCap, Users, Home as HomeIcon, Utensils, Eye,
  Lock, ChevronLeft, ChevronRight, MoreVertical, X, MessageCircle, Phone,
  Share2, Flag, Ban, Clock, Cigarette, Wine, Moon, Sparkles, Image,
  Loader2, CheckCircle, AlertCircle
} from 'lucide-react';
import { useMatrimonial } from './MatrimonialContext';
import { useInterests } from '../../../../hooks/useInterests';
import {
  matrimonialProfileService,
  matrimonialModerationService,
  matrimonialChatService,
  matrimonialMarriageService
} from '../../../../core/api/matrimonialService';
import MatchScoreBadge from './components/MatchScoreBadge';
import MarriageSuccessScreen from './components/MarriageSuccessScreen';
import PhotoLightbox from './components/PhotoLightbox';
import { disabilityLabel } from './disabilityOptions';
import { publicAppUrl } from '../../../../core/utils/publicUrl';
import PhotoGuard from '../../../../core/components/PhotoGuard';

// ─── Info Row ──────────────────────────────────────────────────────────────────
// `personal`: names and addresses are never sent to the Hindi translator
const InfoRow = ({ label, value, icon: Icon, personal }) => (
  <div className="flex items-start gap-3 py-2.5">
    {Icon && <Icon size={14} className="text-rose-400 shrink-0 mt-0.5" />}
    <div className="flex-1 min-w-0">
      <p className="text-[10.5px] text-slate-400 font-semibold uppercase tracking-wider">{label}</p>
      <p translate={personal ? 'no' : undefined} className={`text-[13px] font-bold text-slate-800 mt-0.5 break-words ${personal ? 'notranslate' : ''}`}>{value || 'Not specified'}</p>
    </div>
  </div>
);

// ─── Section Card ──────────────────────────────────────────────────────────────
const SectionCard = ({ title, icon: Icon, children }) => (
  <div className="bg-white rounded-2xl border border-slate-100/70 shadow-sm p-4 mb-3">
    <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100/60">
      {Icon && <Icon size={15} className="text-rose-500" />}
      <h3 className="text-[12.5px] font-extrabold text-slate-800 uppercase tracking-wider">{title}</h3>
    </div>
    {children}
  </div>
);

// ─── Main ──────────────────────────────────────────────────────────────────────
// Server codes for "your plan doesn't allow this profile"
const UPGRADE_CODES = ['SUB_COMMUNITY_LOCKED', 'COMMUNITY_LOCKED', 'PROFILE_VIEW_LIMIT'];

const MatrimonialProfilePage = () => {
  const { profileId } = useParams();
  const navigate = useNavigate();

  const matriCtx = useMatrimonial();
  const { sendInterest, cancelInterest, acceptInterest, rejectInterest, actionLoading } = useInterests();

  const [profile, setProfile]         = useState(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);
  const swipeStartRef = useRef(null);
  const didSwipeRef = useRef(false);
  const [isMenuOpen, setIsMenuOpen]   = useState(false);
  const [toast, setToast]             = useState('');
  const [interestStatus, setInterestStatus] = useState(null); // null | 'sent' | 'received' | 'accepted'
  const [receivedInterest, setReceivedInterest] = useState(null); // { id, isSuper } — they sent ME one
  const [myInterestId, setMyInterestId] = useState(null);
  const [isSuperSent, setIsSuperSent] = useState(false);
  const [errorCode, setErrorCode] = useState(null);
  const [reportModal, setReportModal]     = useState(false);
  const [reportReason, setReportReason]   = useState('');
  const [reportSending, setReportSending] = useState(false);

  // ─── Marriage Lifecycle State ─────────────────────────────────────────────
  const [marriageModal, setMarriageModal]       = useState(false);
  const [marriageLoading, setMarriageLoading]   = useState(false);
  const [showMarriageSuccess, setShowMarriageSuccess] = useState(false);
  const [pendingMarriageRequestId, setPendingMarriageRequestId] = useState(null);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2800); };

  // ─── Load Profile ────────────────────────────────────────────────────────────
  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    setErrorCode(null);
    try {
      const res = await matrimonialProfileService.getUserProfile(profileId);
      setProfile(res.data.data.profile);
      // interestRelationship comes from the API privacy middleware
      const rel = res.data.data.interestRelationship;
      if (rel?.status === 'accepted') setInterestStatus('accepted');
      else if (rel?.status === 'pending' && rel?.isSender) {
        setInterestStatus('sent');
        setMyInterestId(rel._id);
        setIsSuperSent(!!rel.isSuper);
      } else if (rel?.status === 'pending') {
        // They sent me an interest: answer it here (Accept / Decline)
        setInterestStatus('received');
        setReceivedInterest({ id: rel._id, isSuper: !!rel.isSuper });
      }
    } catch (err) {
      if (err.response?.status === 404) setError('Profile not found.');
      else if (err.response?.status === 403) {
        // Plan limits (other sub-community / community, daily views) explain themselves
        setError(err.response.data?.message || 'You cannot view this profile.');
        setErrorCode(err.response.data?.code || null);
      }
      else setError('Failed to load profile.');
    } finally {
      setLoading(false);
    }
  }, [profileId]);

  useEffect(() => { loadProfile(); }, [loadProfile]);

  // Track visitor — profile is already loaded above, no second call needed
  // The backend records the visit automatically in getUserProfile

  // Scroll lock for overlay
  useEffect(() => {
    document.body.style.overflow = (isMenuOpen || reportModal || photoViewerOpen) ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [isMenuOpen, reportModal, photoViewerOpen]);

  if (loading) return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <Loader2 className="w-8 h-8 text-rose-500 animate-spin" />
    </div>
  );

  if (error || !profile) return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-4 px-6">
      <AlertCircle size={40} className="text-rose-300" />
      <p className="text-slate-500 font-semibold text-center">{error || 'Profile not found'}</p>
      {UPGRADE_CODES.includes(errorCode) && (
        <button onClick={() => navigate('/member/matrimonial/subscription')} className="px-6 py-2.5 bg-gradient-to-r from-amber-500 to-orange-500 text-white rounded-xl text-sm font-bold flex items-center gap-2">
          <Crown size={16} /> View Plans
        </button>
      )}
      {errorCode === 'PROFILE_REQUIRED' && (
        <button onClick={() => navigate('/member/matrimonial/setup')} className="px-6 py-2.5 bg-rose-500 text-white rounded-xl text-sm font-bold">
          Create Matrimonial Profile
        </button>
      )}
      {errorCode === 'PROFILE_NOT_LIVE' && (
        <button onClick={() => navigate('/member/matrimonial')} className="px-6 py-2.5 bg-rose-500 text-white rounded-xl text-sm font-bold">
          Complete / Activate Profile
        </button>
      )}
      <button onClick={() => navigate(-1)} className="px-6 py-2.5 bg-rose-500 text-white rounded-xl text-sm font-bold">
        Go Back
      </button>
    </div>
  );

  // Data
  const photos     = profile.photos?.filter(p => !p.isDeleted) || [];
  const primaryPhoto = photos.find(p => p.isPrimary) || photos[0];
  const displayPhotos = photos.length > 0 ? photos : [];

  const isConnected    = interestStatus === 'accepted';
  // Owner's Screenshot Protection: watermark + no saving (never on my own profile)
  const isMyOwnProfile = (() => {
    try {
      const me = JSON.parse(localStorage.getItem('merisamaj_user') || 'null');
      const myId = String(me?._id || me?.id || '');
      return !!myId && String(profile.userId?._id || profile.userId || '') === myId;
    } catch { return false; }
  })();
  const protectPhotos  = profile.photoProtection !== false && !isMyOwnProfile;
  const isInterestSent = interestStatus === 'sent';
  const isInterestReceived = interestStatus === 'received' && !!receivedInterest;
  // Private profile, interest not accepted yet: the server sent only a blurred photo
  const isPhotoVisible = !profile.photoBlurred || isConnected;
  // Restricted profiles don't carry the account id; the server accepts the profile id
  const targetId       = profile.userId?._id || profile._id;
  const isBlocked      = matriCtx?.isBlocked(targetId);
  const isShortlisted  = matriCtx?.isShortlisted(profile._id);

  const age       = profile.age;
  // Public profiles don't send a name until the interest is accepted (privacy)
  const name      = profile.personal?.fullName || '';
  const isLimitedView = profile.isRestricted && !isConnected;
  // Aadhaar: the server sends only the verified flag and the name as on Aadhaar
  // (the name is withheld on public profiles until an interest is accepted)
  const aadhaarVerified     = profile.aadhaarVerified ?? !!profile.userId?.isAadhaarVerified;
  const aadhaarVerifiedName = profile.aadhaarVerifiedName || profile.userId?.aadhaarVerifiedName || '';
  const location  = [profile.location?.city, profile.location?.state].filter(Boolean).join(', ');
  const matchScore = profile.matchScore;

  // ─── Actions ────────────────────────────────────────────────────────────────
  const handleInterest = async () => {
    if (isConnected) {
      // Open chat
      try {
        const res = await matrimonialChatService.openConversation(profile._id);
        navigate(`/member/matrimonial/chat/${res.data.data.conversation._id}`);
      } catch (err) {
        showToast('Cannot open chat.');
      }
      return;
    }
    if (isInterestSent) {
      // Withdraw
      const res = await cancelInterest(myInterestId);
      if (res.success) { setInterestStatus(null); setMyInterestId(null); setIsSuperSent(false); showToast('Interest withdrawn.'); }
      else showToast(res.error);
      return;
    }
    // Send interest
    const res = await sendInterest(profile._id, '');
    if (res.success) {
      setInterestStatus('sent');
      setMyInterestId(res.interest?._id);
      showToast('Interest sent! 💕');
    } else if (res.code === 'INTEREST_RECEIVED') {
      // They had already sent me one: switch to Accept / Decline
      loadProfile();
      showToast(res.error);
    } else {
      showToast(res.error || 'Failed to send interest.');
    }
  };

  // ─── Answer an interest they sent me ─────────────────────────────────────────
  const handleAcceptReceived = async () => {
    if (!receivedInterest) return;
    const res = await acceptInterest(receivedInterest.id);
    if (res.success) {
      showToast('Interest accepted! You can chat now 💕');
      setReceivedInterest(null);
      loadProfile(); // details and photos unlock once connected
    } else {
      showToast(res.error || 'Could not accept the interest.');
    }
  };
  const handleDeclineReceived = async () => {
    if (!receivedInterest) return;
    if (!window.confirm('Decline this interest?')) return;
    const res = await rejectInterest(receivedInterest.id);
    if (res.success) {
      showToast('Interest declined.');
      setReceivedInterest(null);
      setInterestStatus(null);
    } else {
      showToast(res.error || 'Could not decline the interest.');
    }
  };

  // ─── Super Interest (plan feature; also upgrades a pending interest) ─────────
  const handleSuperInterest = async () => {
    const res = await sendInterest(profile._id, '', { superInterest: true });
    if (res.success) {
      setInterestStatus('sent');
      setMyInterestId(res.interest?._id);
      setIsSuperSent(true);
      showToast('Super Interest sent! ⭐');
    } else if (res.code === 'SUPER_INTEREST_NOT_IN_PLAN' || res.code === 'SUPER_INTEREST_LIMIT_REACHED') {
      if (window.confirm(`${res.error}

View plans?`)) navigate('/member/matrimonial/subscription');
    } else {
      showToast(res.error || 'Failed to send Super Interest.');
    }
  };

  // ─── Send Marriage Request ────────────────────────────────────────────────
  const handleMarkAsMarried = async () => {
    if (marriageLoading) return;
    setMarriageLoading(true);
    try {
      await matrimonialMarriageService.sendRequest({ partnerProfileId: profile._id, message: '' });
      showToast('Marriage confirmation sent! Waiting for partner\'s response. 💍');
      setMarriageModal(false);
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to send marriage request.');
      setMarriageModal(false); // Close the modal so they aren't stuck on the error
    } finally {
      setMarriageLoading(false);
    }
  };

  const handleToggleShortlist = async () => {
    const res = await matriCtx.toggleShortlist(profile._id);
    showToast(isShortlisted ? 'Removed from shortlist' : 'Shortlisted ⭐');
  };

  // Share a link to this profile (phone share sheet, else copy the link). The text has
  // no name or photo: whoever opens the link must log in, and the profile's privacy and
  // visibility rules still decide what they can see.
  const handleShareProfile = async () => {
    setIsMenuOpen(false);
    const url = `${publicAppUrl()}/member/matrimonial/${profileId}`; // route: matrimonial/:profileId
    const text = 'Have a look at this matrimonial profile on ApniSamaj';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'ApniSamaj Matrimony', text, url });
        return;
      }
    } catch (err) {
      if (err?.name === 'AbortError') return; // the member closed the share sheet
    }
    try {
      await navigator.clipboard.writeText(url);
      showToast('Profile link copied 🔗');
    } catch {
      window.prompt('Copy this profile link:', url);
    }
  };

  const handleBlock = async () => {
    const res = isBlocked
      ? await matriCtx.unblockUser(targetId)
      : await matriCtx.blockUser(targetId, 'User preference');
    showToast(isBlocked ? 'Unblocked.' : 'Profile blocked.');
    setIsMenuOpen(false);
  };

  const handleReport = async () => {
    if (!reportReason.trim()) return;
    setReportSending(true);
    try {
      const res = await matrimonialModerationService.reportProfile({
        reportedUserId: targetId,  // account id, or the profile id for restricted profiles (server resolves it)
        reason: reportReason
      });
      showToast(res?.data?.message || 'Report submitted. Thank you.');
      setReportModal(false);
      setReportReason('');
    } catch (err) {
      showToast('Failed to submit report.');
    } finally {
      setReportSending(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 pb-28 w-full max-w-full overflow-x-hidden">

      {/* ─── MARRIAGE SUCCESS SCREEN ─── */}
      {showMarriageSuccess && (
        <MarriageSuccessScreen
          partnerName={profile?.personal?.fullName}
          onDismiss={() => { setShowMarriageSuccess(false); navigate('/member/matrimonial'); }}
        />
      )}

      {/* ─── PHOTO GALLERY ─── */}
      <div className="relative bg-zinc-900">
        {/* Sticky Overlay Header */}
        <div className="absolute top-0 left-0 right-0 z-30 flex items-center justify-between px-3 sm:px-4"
          style={{ paddingTop: 'max(env(safe-area-inset-top, 0px), 12px)' }}>
          <button onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white active:scale-90">
            <ArrowLeft size={20} />
          </button>
          <div className="flex items-center gap-2">
            <button onClick={handleToggleShortlist}
              className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white active:scale-90">
              {isShortlisted ? <BookmarkCheck size={17} className="text-amber-400" /> : <Bookmark size={17} />}
            </button>
            <button onClick={() => setIsMenuOpen(true)}
              className="w-9 h-9 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white active:scale-90">
              <MoreVertical size={18} />
            </button>
          </div>
        </div>

        {/* Photo */}
        <div
          className={`relative w-full aspect-[3/4] max-h-[min(480px,72dvh)] overflow-hidden ${displayPhotos.length > 0 && !profile.photoLockedByPlan ? 'cursor-pointer' : ''}`}
          style={{ touchAction: 'pan-y' }}
          onTouchStart={(e) => {
            didSwipeRef.current = false;
            const t = e.touches[0];
            swipeStartRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const st = swipeStartRef.current; swipeStartRef.current = null;
            if (!st || displayPhotos.length < 2 || profile.photoLockedByPlan) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - st.x; const dy = t.clientY - st.y;
            if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.2) return; // a scroll, not a swipe
            didSwipeRef.current = true;
            // swipe left → next photo, swipe right → previous
            setActivePhotoIndex(i => Math.min(displayPhotos.length - 1, Math.max(0, i + (dx < 0 ? 1 : -1))));
          }}
          onClick={() => {
            if (didSwipeRef.current) { didSwipeRef.current = false; return; }
            if (displayPhotos.length > 0 && !profile.photoLockedByPlan) setPhotoViewerOpen(true);
          }}
        >
          {displayPhotos.length > 0 && isPhotoVisible ? (
            <PhotoGuard enabled={protectPhotos} className="absolute inset-0">
              <img
                src={displayPhotos[activePhotoIndex]?.url}
                alt={name || 'Matrimonial profile'}
                className="w-full h-full object-cover object-[center_20%]"
                draggable={false}
              />
            </PhotoGuard>
          ) : primaryPhoto && !isPhotoVisible ? (
            <>
              <PhotoGuard enabled={protectPhotos} className="absolute inset-0">
                <img src={primaryPhoto.url} alt={name || 'Matrimonial profile'} className="w-full h-full object-cover object-[center_20%]" draggable={false} />
              </PhotoGuard>
              {/* Blurred only because the viewer's plan has no photo access */}
              {profile.photoLockedByPlan && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/25 text-white text-center px-6 z-10">
                  <Lock size={28} />
                  <p className="text-sm font-bold drop-shadow">Upgrade your plan to see profile photos</p>
                  <button onClick={() => navigate('/member/matrimonial/subscription')}
                    className="px-4 py-2 rounded-xl bg-white text-rose-600 text-xs font-extrabold flex items-center gap-1.5 active:scale-95">
                    <Crown size={14} /> View Plans
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-rose-200 to-pink-300 flex items-center justify-center">
              <span className="text-[80px] font-black text-white/40">{name ? name[0] : '?'}</span>
            </div>
          )}

          {/* Bottom gradient */}
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent pt-16 sm:pt-20 pb-4 sm:pb-5 px-4 sm:px-5 z-20 min-w-0">
            {/* Photo dots — down here so they never sit under the top buttons */}
            {displayPhotos.length > 1 && (
              <div className="flex justify-center gap-1.5 mb-3">
                {displayPhotos.map((_, i) => (
                  <div key={i} className={`h-1 rounded-full transition-all ${i === activePhotoIndex ? 'w-6 bg-white' : 'w-1.5 bg-white/50'}`} />
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-2">
              {profile.subscription?.isActive && (
                <span className="inline-flex items-center gap-1 bg-amber-500 text-white text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase">
                  <Crown size={9} /> Premium
                </span>
              )}
              {profile.verificationStatus === 'verified' && (
                <span className="inline-flex items-center gap-1 bg-emerald-500 text-white text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase">
                  <ShieldCheck size={9} /> Verified
                </span>
              )}
              {aadhaarVerified && (
                <span className="inline-flex items-center gap-1 bg-white text-[#000080] text-[9px] font-black px-2.5 py-0.5 rounded-full uppercase border border-[#FF9933]">
                  <ShieldCheck size={9} className="text-[#138808]" /> ✔ Aadhaar Verified
                </span>
              )}
            </div>
            <h1 className="text-white text-[20px] sm:text-[22px] font-black leading-tight break-words">{name ? `${name}${age ? `, ${age}` : ''}` : (age ? `${age} yrs` : '')}</h1>
            <p className="text-white/80 text-[12.5px] font-bold mt-1 break-words">
              {[profile.education?.profession, profile.personal?.community].filter(Boolean).join(' · ')}
            </p>
            {location && (
              <div className="flex items-center gap-1 mt-1">
                <MapPin size={11} className="text-white/60" />
                <span className="text-white/65 text-[11.5px] font-semibold">{location}</span>
              </div>
            )}
            {/* Only the name as on Aadhaar is shared — never the number, DOB, photo or address */}
            {aadhaarVerified && aadhaarVerifiedName && (
              <p className="text-white/85 text-[11.5px] font-semibold mt-1">
                Aadhaar Verified Name: <span className="font-black text-white">{aadhaarVerifiedName}</span>
              </p>
            )}
            <div className="flex items-center justify-between mt-3">
              <div className="flex items-center gap-1.5">
                {profile.lastActiveAt && (
                  <div className="flex items-center gap-1 bg-white/10 border border-white/15 px-2.5 py-1 rounded-full">
                    <Clock size={9} className="text-white/60" />
                    <span className="text-[9px] text-white/60 font-bold">
                      {new Date(profile.lastActiveAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                    </span>
                  </div>
                )}
              </div>
              {matchScore && <MatchScoreBadge score={matchScore} size={46} strokeWidth={3.5} />}
            </div>
          </div>
        </div>
      </div>

      {/* ─── PROFILE CONTENT ─── */}
      <div className="px-4 mt-4">

        {/* About */}
        {profile.about?.biography && (
          <SectionCard title="About" icon={Sparkles}>
            <p className="text-[13px] text-slate-700 leading-relaxed font-semibold break-words [overflow-wrap:anywhere]">"{profile.about.biography}"</p>
            {profile.lifestyle?.hobbies?.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {profile.lifestyle.hobbies.map((h, i) => (
                  <span key={i} className="bg-rose-50 text-rose-600 text-[10px] font-bold px-2.5 py-1 rounded-full border border-rose-100">{h}</span>
                ))}
              </div>
            )}
          </SectionCard>
        )}

        {/* They sent me an interest: full details so I can check they are genuine */}
        {profile.detailsUnlockedByInterest && !isConnected && (
          <div className="mb-4 rounded-2xl border border-rose-100 bg-rose-50/70 px-4 py-3 flex items-start gap-2.5">
            <ShieldCheck size={18} className="text-rose-500 shrink-0 mt-0.5" />
            <p className="text-[12px] font-semibold text-rose-900 leading-relaxed">
              {name || 'This member'} sent you an interest, so you can see their full details to check they are genuine.
              Photos and contact details unlock when you accept.
            </p>
          </div>
        )}

        {/* Before an accepted interest only these details are shared (owner's privacy setting) */}
        {isLimitedView ? (
          <SectionCard title="Profile Details" icon={Users}>
            <div className="grid grid-cols-2 gap-x-4">
              {name && <InfoRow label="Name" value={name} />}
              <InfoRow label="Age"        value={age ? `${age} yrs` : null} />
              <InfoRow label="Education"  value={profile.education?.highestQualification} icon={GraduationCap} />
              <InfoRow label="Occupation" value={profile.education?.occupation || profile.education?.profession} icon={Briefcase} />
              {profile.education?.annualIncome && <InfoRow label="Annual Income" value={profile.education.annualIncome} />}
            </div>
          </SectionCard>
        ) : (
        <SectionCard title="Basic Details" icon={Users}>
          <div className="grid grid-cols-2 gap-x-4">
            {/* Age from the date of birth the member entered (never Aadhaar's); the date itself stays private */}
            <InfoRow label="Age"           value={age ? `${age} yrs` : null} />
            {/* Some members typed feet (5.8), others centimetres (175) */}
            <InfoRow label="Height"        value={profile.personal?.height ? `${profile.personal.height} ${Number(profile.personal.height) < 10 ? 'ft' : 'cm'}` : null} />
            <InfoRow label="Weight"        value={profile.personal?.weight ? `${profile.personal.weight} kg` : null} />
            <InfoRow label="Marital Status"value={profile.personal?.maritalStatus} />
            <InfoRow label="Mother Tongue" value={profile.personal?.motherTongue} />
            <InfoRow label="Religion"      value={profile.personal?.religion} />
            <InfoRow label="Community"     value={profile.personal?.community} />
            <InfoRow label="Physically Challenged" value={disabilityLabel(profile.personal)} />
          </div>
        </SectionCard>
        )}

        {/* Locked gate or full details */}
        {!profile.isRestricted || isConnected ? (
          <>
            <SectionCard title="Religious Background" icon={Moon}>
              <div className="grid grid-cols-2 gap-x-4">
                <InfoRow label="Gotra"   value={profile.personal?.gotra} />
                <InfoRow label="Manglik" value={profile.horoscope?.manglik} />
                <InfoRow label="Rashi"   value={profile.horoscope?.rashi} />
                <InfoRow label="Star"    value={profile.horoscope?.star} />
              </div>
            </SectionCard>

            <SectionCard title="Education & Career" icon={GraduationCap}>
              <InfoRow label="Qualification" value={profile.education?.highestQualification} icon={GraduationCap} />
              <InfoRow label="College"       value={profile.education?.college} />
              <InfoRow label="Profession"    value={profile.education?.profession} icon={Briefcase} />
              <InfoRow label="Company"       value={profile.education?.company} />
              <InfoRow label="Annual Income" value={profile.education?.annualIncome} />
            </SectionCard>

            <SectionCard title="Family Details" icon={HomeIcon}>
              <div className="grid grid-cols-2 gap-x-4">
                <InfoRow label="Father's Occupation" value={profile.family?.fatherOccupation} />
                <InfoRow label="Mother's Occupation" value={profile.family?.motherOccupation} />
                <InfoRow label="Brothers"  value={String(profile.family?.brothers ?? '')} />
                <InfoRow label="Sisters"   value={String(profile.family?.sisters ?? '')} />
                <InfoRow label="Family Type"  value={profile.family?.familyType} />
                <InfoRow label="Family Values" value={profile.family?.familyValues} />
              </div>
            </SectionCard>

            <SectionCard title="Lifestyle" icon={Utensils}>
              <div className="grid grid-cols-2 gap-x-4">
                <InfoRow label="Diet"     value={profile.lifestyle?.diet} icon={Utensils} />
                <InfoRow label="Smoking"  value={profile.lifestyle?.smoking} icon={Cigarette} />
                <InfoRow label="Drinking" value={profile.lifestyle?.drinking} icon={Wine} />
              </div>
            </SectionCard>

            {profile.preferences && (
              <SectionCard title="Partner Preferences" icon={Heart}>
                <div className="grid grid-cols-2 gap-x-4">
                  <InfoRow label="Age Range"   value={`${profile.preferences.ageMin || ''}–${profile.preferences.ageMax || ''} yrs`} />
                  <InfoRow label="Education"   value={profile.preferences.education} />
                  <InfoRow label="Occupation"  value={profile.preferences.occupation} />
                  <InfoRow label="Community"   value={profile.preferences.community} />
                  <InfoRow label="City"        value={profile.preferences.city} />
                </div>
                {profile.about?.partnerExpectations && (
                  <div className="mt-2 pt-2 border-t border-slate-100">
                    <p className="text-[11px] text-slate-400 font-semibold mb-0.5 uppercase tracking-wide">Expectations</p>
                    <p className="text-[12.5px] text-slate-700 font-semibold leading-relaxed">{profile.about.partnerExpectations}</p>
                  </div>
                )}
              </SectionCard>
            )}

            {/* Sent only after an accepted interest: name, gender, full address */}
            {'aadhaarDetails' in profile && (
              <SectionCard title="Aadhaar Verified Details" icon={ShieldCheck}>
                {profile.aadhaarDetails ? (
                  <>
                    <div className="grid grid-cols-2 gap-x-4">
                      <InfoRow label="Aadhaar Verified Name" value={profile.aadhaarDetails.verifiedName} personal={!!profile.aadhaarDetails.verifiedName} />
                      <InfoRow label="Gender" value={profile.aadhaarDetails.gender || 'Not available'} />
                    </div>
                    <InfoRow label="Address" value={profile.aadhaarDetails.address || 'Not available'} personal={!!profile.aadhaarDetails.address} />
                    <p className="mt-1 text-[10.5px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2 flex items-start gap-1.5">
                      <ShieldCheck size={12} className="shrink-0 mt-[1px]" />
                      Verified with Aadhaar OTP (UIDAI). Shown only to accepted matches — please keep it private.
                    </p>
                  </>
                ) : (
                  <p className="text-[12px] font-semibold text-slate-500">This member hasn't verified Aadhaar yet.</p>
                )}
              </SectionCard>
            )}
          </>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-100 p-6 text-center shadow-sm mb-4">
            <Lock size={20} className="text-slate-400 mx-auto mb-2" />
            <p className="text-[13px] font-black text-slate-800">Additional Details Locked</p>
            <p className="text-[11.5px] text-slate-400 mt-1 font-semibold leading-relaxed">
              These details unlock automatically when your interest request is accepted.
            </p>
          </div>
        )}
      </div>

      {/* ─── FIXED BOTTOM ACTION BAR ─── */}
      <div className="fixed bottom-0 inset-x-0 bg-white border-t border-slate-100 p-3 z-40 shadow-lg"
        style={{ paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 12px)' }}>
        <div className="flex items-center gap-2 min-[380px]:gap-2.5 w-full max-w-full min-w-0">
          <button onClick={() => navigate(-1)} aria-label="Close"
            className={`${isConnected ? 'hidden min-[400px]:flex' : 'flex'} w-11 h-11 min-[380px]:w-12 min-[380px]:h-12 shrink-0 rounded-xl bg-slate-100 items-center justify-center text-slate-500 active:scale-90`}>
            <X size={22} />
          </button>

          <button onClick={handleToggleShortlist}
            className={`w-11 h-11 min-[380px]:w-12 min-[380px]:h-12 shrink-0 rounded-xl flex items-center justify-center active:scale-90 transition-all ${
              isShortlisted ? 'bg-amber-100 text-amber-500 border border-amber-200' : 'bg-amber-50 text-amber-400 border border-amber-100'
            }`}>
            <Star size={21} fill={isShortlisted ? 'currentColor' : 'none'} />
          </button>

          {/* Super Interest — new, or upgrading a pending interest */}
          {!isConnected && !isSuperSent && !isInterestReceived && !profile.isClosed && (
            <button onClick={handleSuperInterest} disabled={actionLoading} aria-label="Send Super Interest" title="Send Super Interest"
              className="w-11 h-11 min-[380px]:w-12 min-[380px]:h-12 shrink-0 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-white flex items-center justify-center shadow-md shadow-amber-500/25 active:scale-90 disabled:opacity-60">
              <Sparkles size={21} />
            </button>
          )}

          {isInterestReceived ? (
            <>
              <button onClick={handleDeclineReceived} disabled={actionLoading}
                className="flex-1 min-w-0 px-2 py-3 min-[380px]:py-3.5 rounded-xl text-[13px] min-[380px]:text-[14px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap bg-white border border-slate-200 text-slate-600 active:scale-95 disabled:opacity-60">
                <X size={17} /> Decline
              </button>
              <button onClick={handleAcceptReceived} disabled={actionLoading}
                className="flex-1 min-w-0 px-2 py-3 min-[380px]:py-3.5 rounded-xl text-[13px] min-[380px]:text-[14px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-sm shadow-rose-200 active:scale-95 disabled:opacity-60">
                {actionLoading ? <Loader2 size={18} className="animate-spin" /> : <><Check size={17} strokeWidth={3} /> {receivedInterest.isSuper ? 'Accept ⭐' : 'Accept'}</>}
              </button>
            </>
          ) : (
          <button onClick={handleInterest} disabled={actionLoading}
            className={`flex-1 min-w-0 px-2 py-3 min-[380px]:py-3.5 rounded-xl text-[13px] min-[380px]:text-[14px] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap overflow-hidden shadow-sm active:scale-95 transition-all disabled:opacity-60 ${
              isConnected
                ? 'bg-emerald-500 text-white shadow-emerald-200'
                : isInterestSent
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/20'
                : 'bg-gradient-to-r from-rose-500 to-pink-500 text-white shadow-rose-200'
            }`}>
            {actionLoading
              ? <Loader2 size={18} className="animate-spin" />
              : isConnected
              ? <><MessageCircle size={17} /> Chat Now</>
              : isInterestSent
              ? <><Check size={17} strokeWidth={3} /> {isSuperSent ? 'Super Interest Sent' : 'Sent'}</>
              : <><Heart size={17} fill="currentColor" /> Express Interest</>
            }
          </button>
          )}

          {isConnected && (
            <a href={`tel:${profile.userId?.phone}`}
              onClick={() => { matrimonialModerationService.recordContactView(profile._id).catch(() => {}); }}
              className="w-11 h-11 min-[380px]:w-12 min-[380px]:h-12 shrink-0 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-500 active:scale-90">
              <Phone size={21} />
            </a>
          )}

          {/* Mark as Married — only for connected, non-closed profiles */}
          {isConnected && !profile.isClosed && (
            <button
              id="mark-as-married-btn"
              onClick={() => setMarriageModal(true)}
              className="w-11 h-11 min-[380px]:w-12 min-[380px]:h-12 shrink-0 rounded-xl bg-pink-50 border border-pink-200 flex items-center justify-center active:scale-90"
              title="Mark as Married"
            >
              <span style={{ fontSize: '20px', lineHeight: 1 }} role="img" aria-label="ring">💍</span>
            </button>
          )}
        </div>
      </div>

      {/* ─── 3-DOT MENU ─── */}
      {isMenuOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setIsMenuOpen(false)} />
          <div className="bg-white w-full rounded-t-[28px] p-5 z-50 relative shadow-2xl max-w-md">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" />
            <h3 className="text-[15px] font-black text-slate-800 text-center mb-5">Profile Options</h3>
            <div className="space-y-2.5 mb-5">
              <button onClick={() => { handleToggleShortlist(); setIsMenuOpen(false); }}
                className="w-full py-3 bg-slate-50 text-slate-700 rounded-xl text-[13px] font-bold flex items-center justify-center gap-2">
                {isShortlisted ? <BookmarkCheck size={15} /> : <Bookmark size={15} />}
                {isShortlisted ? 'Remove from Shortlist' : 'Shortlist Profile'}
              </button>
              <button onClick={handleShareProfile}
                className="w-full py-3 bg-slate-50 text-slate-700 rounded-xl text-[13px] font-bold flex items-center justify-center gap-2">
                <Share2 size={15} /> Share Profile
              </button>
              <button onClick={handleBlock}
                className="w-full py-3 bg-slate-50 text-red-500 rounded-xl text-[13px] font-bold flex items-center justify-center gap-2">
                <Ban size={15} /> {isBlocked ? 'Unblock Profile' : 'Block Profile'}
              </button>
              <button onClick={() => { setReportModal(true); setIsMenuOpen(false); }}
                className="w-full py-3 bg-slate-50 text-red-500 rounded-xl text-[13px] font-bold flex items-center justify-center gap-2">
                <Flag size={15} /> Report Abuse / Fake Profile
              </button>
            </div>
            <button onClick={() => setIsMenuOpen(false)}
              className="w-full py-3.5 bg-slate-900 text-white rounded-xl text-[13px] font-bold active:scale-95">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ─── REPORT MODAL ─── */}
      {reportModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setReportModal(false)} />
          <div className="bg-white w-full rounded-t-[28px] p-5 z-50 relative shadow-2xl max-w-md">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-4" />
            <h3 className="text-[15px] font-black text-slate-800 mb-4">Report Profile</h3>
            <div className="space-y-2 mb-4">
              {/* Values must match ProfileReport.reason on the server */}
              {[
                ['underage', 'Under the legal marriage age'],
                ['child_safety', 'Child safety concern'],
                ['fake_profile', 'Fake / Fraud Profile'],
                ['inappropriate_photos', 'Inappropriate Photos'],
                ['harassment', 'Abusive Behaviour'],
                ['spam', 'Spam / Scam'],
                ['other', 'Other']
              ].map(([value, label]) => (
                <button key={value} onClick={() => setReportReason(value)}
                  className={`w-full py-2.5 rounded-xl text-[13px] font-bold text-left px-4 transition-all ${
                    reportReason === value ? 'bg-red-50 text-red-500 border border-red-200' : 'bg-slate-50 text-slate-700'
                  }`}>
                  {label}
                </button>
              ))}
            </div>
            <button onClick={handleReport} disabled={!reportReason || reportSending}
              className="w-full py-3.5 bg-red-500 text-white rounded-xl text-[13px] font-bold active:scale-95 disabled:opacity-50 flex items-center justify-center gap-2">
              {reportSending && <Loader2 size={15} className="animate-spin" />}
              Submit Report
            </button>
            <button onClick={() => setReportModal(false)} className="w-full py-3 text-slate-400 text-[12px] font-bold mt-2">
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ─── MARRIAGE CONFIRMATION MODAL ─── */}
      {marriageModal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMarriageModal(false)} />
          <div className="bg-white w-full rounded-t-[28px] p-6 z-50 relative shadow-2xl max-w-md">
            <div className="w-10 h-1 bg-slate-200 rounded-full mx-auto mb-5" />
            <div className="text-center mb-5">
              <span style={{ fontSize: '48px', lineHeight: 1, display: 'block', marginBottom: '12px' }} role="img" aria-label="rings">💍🥚</span>
              <h3 className="text-[17px] font-black text-slate-800 mb-2">Confirm Marriage?</h3>
              <p className="text-[13px] text-slate-500 font-semibold leading-relaxed">
                You are about to send a marriage confirmation request to <strong className="text-slate-800">{profile?.personal?.fullName || 'this person'}</strong>.
              </p>
              <p className="text-[12px] text-rose-500 font-bold mt-3 bg-rose-50 rounded-xl px-4 py-2">
                Once both parties confirm, both profiles will be permanently closed and removed from matchmaking.
              </p>
            </div>
            <button
              id="confirm-marriage-request-btn"
              onClick={handleMarkAsMarried}
              disabled={marriageLoading}
              className="w-full py-3.5 rounded-xl text-[14px] font-extrabold text-white flex items-center justify-center gap-2 active:scale-95 disabled:opacity-60 mb-3"
              style={{ background: 'linear-gradient(135deg, #f093fb 0%, #f5576c 100%)' }}
            >
              {marriageLoading
                ? <Loader2 size={16} className="animate-spin" />
                : <span role="img" aria-label="ring">💍</span>}
              Send Marriage Confirmation
            </button>
            <button
              onClick={() => setMarriageModal(false)}
              className="w-full py-3 text-slate-400 text-[12px] font-bold"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ─── FULLSCREEN PHOTO VIEWER ─── */}
      {photoViewerOpen && displayPhotos.length > 0 && !profile.photoLockedByPlan && (
        <PhotoLightbox
          photos={displayPhotos}
          initialIndex={activePhotoIndex}
          protectPhotos={protectPhotos}
          title={name ? `${name}${age ? `, ${age}` : ''}` : ''}
          onClose={(lastIndex) => {
            if (typeof lastIndex === 'number') setActivePhotoIndex(lastIndex);
            setPhotoViewerOpen(false);
          }}
        />
      )}

      {/* ─── TOAST ─── */}
      {toast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[12px] font-black px-5 py-3 rounded-full shadow-lg z-[60] max-w-[90vw] text-center">
          {toast}
        </div>
      )}
    </div>
  );
};

export default MatrimonialProfilePage;
