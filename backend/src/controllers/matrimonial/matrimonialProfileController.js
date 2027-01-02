/**
 * matrimonialProfileController.js
 * Handles all CRUD operations and search for MatrimonialProfile.
 */
const MatrimonialProfile  = require('../../models/MatrimonialProfile');
const MatrimonialSettings = require('../../models/MatrimonialSettings');
const User                = require('../../models/User');
const InterestRequest     = require('../../models/InterestRequest');
const UserBlock           = require('../../models/UserBlock');
const ProfileVisitor      = require('../../models/ProfileVisitor');
const { calculateMatchPercentage, calcAge } = require('../../services/matchService');
const { buildRestrictedProfile, buildFullProfile, buildProfileForViewer, buildReceivedInterestProfile, connectedUserIds, visibleNameOf, isPhotoPrivate } = require('../../middleware/matrimonialPrivacy');
const { ensureBlurredPhotos } = require('../../services/matrimonialPhotoBlur');
const { notifyProfileViewed, createNotification } = require('../../services/notificationService');
const { getEffectiveFeatures } = require('../../middleware/subscriptionMiddleware');
const { inheritTenantPayload } = require('../../utils/queryScopeHelper');

// The matrimonial gender always follows the account gender, which members can't
// change after registration (only an Admin can). A member whose account has no
// gender yet keeps what they entered.
const MATRIMONIAL_GENDERS = { male: 'male', female: 'female', other: 'other', m: 'male', f: 'female' };
const lockGenderToAccount = async (profile, userId) => {
  const account = await User.findById(userId).select('gender').lean();
  const locked = MATRIMONIAL_GENDERS[String(account?.gender || '').trim().toLowerCase()];
  if (!locked) return;
  if (!profile.personal) profile.personal = {};
  profile.personal.gender = locked;
};

// Prohibition of Child Marriage Act, 2006 (Child Safety Standards Policy, section 2):
// no matrimonial profile below 18 (women) / 21 (men). Uses the profile's date of
// birth, else the account's. Returns an error message, or null when allowed.
const { ageOn, minMarriageAge } = require('../../utils/age');
const legalAgeProblem = async (profile, userId) => {
  let dob = profile.personal?.dateOfBirth;
  if (!dob) dob = (await User.findById(userId).select('dob').lean())?.dob;
  const age = ageOn(dob);
  if (age === null) return null;
  const min = minMarriageAge(profile.personal?.gender);
  return age < min
    ? `Your date of birth makes you ${age}. A matrimonial profile needs age ${min} or more (${min === 21 ? 'men' : 'women'}, as Indian law requires). If the date of birth is wrong, correct it and save again.`
    : null;
};

// First readable message of a Mongoose validation error (e.g. a missing disability type)
const validationMessage = (err) => (err?.name === 'ValidationError'
  ? (Object.values(err.errors || {})[0]?.message || 'Please check the details you entered.')
  : err.message);
const { presentProfiles } = require('../../services/matrimonialPresentProfiles');

// ─── "X viewed your profile" push, with the visitor's photo ───────────────────
// Owners whose plan includes visitor history see who it was (name + photo, both as
// the visitor's privacy settings allow — a private photo arrives blurred). Others
// get a "someone viewed" nudge without the visitor's details.
const notifyOwnerOfVisit = async (ownerUserId, viewerId) => {
  const { features } = await getEffectiveFeatures(ownerUserId);
  if (!features?.visitorHistory) return notifyProfileViewed(ownerUserId, null);

  const viewerProfile = await MatrimonialProfile.findOne({ userId: viewerId, isDeleted: false })
    .lean({ virtuals: true });

  let name = null;
  let photo = null;
  if (viewerProfile) {
    name = visibleNameOf(viewerProfile);
    const shown = (await presentProfiles(ownerUserId, [viewerProfile])).get(String(viewerProfile._id));
    const photos = shown?.photos || [];
    photo = (photos.find(p => p.isPrimary) || photos[0])?.url || null;
  } else {
    // Visitor has no matrimonial profile — fall back to their community account
    const viewer = await User.findById(viewerId).select('name avatar').lean();
    name = viewer?.name || null;
    photo = viewer?.avatar || null;
  }
  // Push images must be a public https URL (base64 avatars can't be sent)
  if (photo && !/^https:\/\//i.test(photo)) photo = null;

  return notifyProfileViewed(ownerUserId, name || 'A member', photo);
};

// ─── Completion Calculator ────────────────────────────────────────────────────
// One shared calculator (also run by the model on every save)
const { calculateCompletion } = require('../../services/matrimonialCompletion');

// ─── Get effective min completion (env-driven, falls back to DB settings) ─────
const getMinCompletion = async () => {
  const envVal = parseInt(process.env.MATRIMONIAL_MIN_COMPLETION);
  if (!isNaN(envVal) && envVal > 0) return envVal;
  const settings = await MatrimonialSettings.findOne().lean();
  return settings?.profileCompletionRequired ?? 50;
};

// ─── Create Profile ───────────────────────────────────────────────────────────
exports.createProfile = async (req, res) => {
  try {
    const existing = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (existing) {
      return res.status(400).json({ status: 'error', message: 'You already have a matrimonial profile.' });
    }

    const payload = inheritTenantPayload(req, req.body);

    const profileData = {
      ...payload,
      userId:      req.user._id,
      communityId: payload.communityId,
      createdBy:   req.user._id,
      updatedBy:   req.user._id
    };

    const profile = new MatrimonialProfile(profileData);
    await lockGenderToAccount(profile, req.user._id);
    const ageProblem = await legalAgeProblem(profile, req.user._id);
    if (ageProblem) return res.status(400).json({ status: 'error', message: ageProblem });
    profile.status = 'active';
    profile.verificationStatus = 'verified';
    profile.visibility = req.body.visibility || 'all_members';
    const completion = calculateCompletion(profile);
    profile.profileCompletion = completion;

    await profile.save();

    // Notify user
    createNotification({
      userId:        req.user._id,
      module:        'matrimonial',
      type:          'matrimonial_profile_created',
      title:         'Profile Active! 💕',
      message:       'Your matrimonial profile is now active and published. Happy matchmaking!',
      icon:          '💕',
      priority:      'normal',
      actionUrl:     '/member/matrimonial/profile'
    });

    res.status(201).json({
      status: 'success',
      message: 'Profile created and active.',
      data: { profile }
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ status: 'error', message: 'You already have a matrimonial profile.' });
    }
    res.status(err.name === 'ValidationError' ? 400 : 500).json({ status: 'error', message: validationMessage(err) });
  }
};

// ─── Update Profile ───────────────────────────────────────────────────────────
exports.updateProfile = async (req, res) => {
  try {
    const profile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Profile not found. Please create one first.' });
    }

    // Merge nested objects safely — 'status' excluded (admin-only)
    const allowedSections = ['personal', 'education', 'family', 'lifestyle', 'location', 'preferences', 'horoscope', 'about', 'contactSharing', 'privacy', 'visibility'];
    for (const section of allowedSections) {
      if (req.body[section] !== undefined) {
        if (typeof req.body[section] === 'object' && !Array.isArray(req.body[section])) {
          profile[section] = { ...profile[section]?.toObject?.() ?? profile[section], ...req.body[section] };
        } else {
          profile[section] = req.body[section];
        }
      }
    }

    await lockGenderToAccount(profile, req.user._id);
    const ageProblem = await legalAgeProblem(profile, req.user._id);
    if (ageProblem) return res.status(400).json({ status: 'error', message: ageProblem });
    profile.updatedBy  = req.user._id;
    profile.lastActiveAt = new Date();

    // Recalculate completion
    const completion = calculateCompletion(profile);
    profile.profileCompletion = completion;

    await profile.save();
    res.json({ status: 'success', data: { profile, profileCompletion: completion } });
  } catch (err) {
    res.status(err.name === 'ValidationError' ? 400 : 500).json({ status: 'error', message: validationMessage(err) });
  }
};

// ─── Get My Profile ───────────────────────────────────────────────────────────
exports.getMyProfile = async (req, res) => {
  try {
    const profile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (!profile) {
      return res.status(200).json({ status: 'success', data: { profile: null } });
    }
    // Always current (incl. what's still missing); persist it when the stored copy is outdated,
    // since the stored percentage decides feed/search visibility.
    const completion = calculateCompletion(profile);
    if (completion.percentage !== profile.profileCompletion?.percentage
      || (profile.profileCompletion?.missing || []).length !== completion.missing.length) {
      await MatrimonialProfile.updateOne({ _id: profile._id }, { $set: { profileCompletion: completion } });
    }
    profile.profileCompletion = completion;
    res.json({ status: 'success', data: { profile } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// Returns { ok: true } when the viewer has a live matrimonial profile, or { ok: false, code, message }.
const checkLiveViewerProfile = async (viewerId) => {
  const viewerProfile = await MatrimonialProfile.findOne({ userId: viewerId, isDeleted: false })
    .select('status isClosed profileCompletion photos')
    .lean();
  if (!viewerProfile) {
    return {
      ok: false,
      code: 'PROFILE_REQUIRED',
      message: 'Create your matrimonial profile and make it live before viewing other profiles.'
    };
  }
  if (viewerProfile.isClosed || viewerProfile.status === 'married') {
    return {
      ok: false,
      code: 'PROFILE_NOT_LIVE',
      message: 'Your matrimonial profile is closed. Reopen it to view other profiles.'
    };
  }
  const completionRequired = await getMinCompletion();
  const hasPhoto = Array.isArray(viewerProfile.photos) && viewerProfile.photos.some(p => !p.isDeleted);
  const pct = viewerProfile.profileCompletion?.percentage ?? 0;
  if (viewerProfile.status !== 'active' || pct < completionRequired || !hasPhoto) {
    return {
      ok: false,
      code: 'PROFILE_NOT_LIVE',
      message: 'Your matrimonial profile is not live yet. Complete your profile (including a photo) and activate it to view other profiles.'
    };
  }
  return { ok: true };
};

// ─── Get User Profile (Privacy-aware) ────────────────────────────────────────
exports.getUserProfile = async (req, res) => {
  try {
    const { id } = req.params; // This is the MatrimonialProfile _id
    const viewerId = req.user._id;

    const profile = await MatrimonialProfile.findOne({
      _id: id,
      status: { $in: ['active', 'married'] },
      isDeleted: false
    }).populate('userId', 'name phone email avatar subCommunity verificationStatus isAadharVerified aadhaarVerifiedName');

    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Profile not found or not available.' });
    }

    const profileOwnerUserId = profile.userId._id || profile.userId;

    // Viewers must have a live matrimonial profile to view someone else's profile
    if (!profileOwnerUserId.equals(viewerId)) {
      const liveCheck = await checkLiveViewerProfile(viewerId);
      if (!liveCheck.ok) {
        return res.status(403).json({ status: 'error', code: liveCheck.code, message: liveCheck.message });
      }
    }

    // If profile is married, restrict viewing to the owner or their confirmed partner
    if (profile.status === 'married' && !profileOwnerUserId.equals(viewerId)) {
      const viewerProfile = await MatrimonialProfile.findOne({ userId: viewerId, isDeleted: false });
      if (!viewerProfile || !viewerProfile.marriageConfirmedWith || !viewerProfile.marriageConfirmedWith.equals(profile._id)) {
        return res.status(404).json({ status: 'error', message: 'Profile not found or not available.' });
      }
    }

    // ─── Block Check ────────────────────────────────────────────────────────
    const isBlocked = await UserBlock.findOne({
      $or: [
        { userId: viewerId, blockedUserId: profileOwnerUserId },
        { userId: profileOwnerUserId, blockedUserId: viewerId }
      ]
    });
    if (isBlocked) {
      return res.status(403).json({ status: 'error', message: 'You cannot view this profile.' });
    }

    // ─── Cross-community Privacy Check (bypassed by a plan with crossCommunityVisibility) ──
    const { features, freeOffer } = await getEffectiveFeatures(viewerId);
    // A visit recorded during the trial must not unlock details after expiry.
    if (freeOffer?.state === 'expired' && !profileOwnerUserId.equals(viewerId)) {
      return res.status(403).json({
        status: 'error', code: 'PROFILE_VIEW_LIMIT', limit: 0,
        message: 'Your free trial has ended. Choose a paid plan to view full profiles.'
      });
    }
    // Same community = same real community on both members' accounts (as the lists use).
    const { sameCommunity, canAccessSiblingProfile } = require('../../utils/matrimonialCommunityScope');
    const isCrossCommunity = !(await sameCommunity(req.user, req.communityId, profileOwnerUserId));
    const viewerSub = String(req.user?.subCommunity || '').trim().toLowerCase();
    const ownerSub = String(profile.userId?.subCommunity || '').trim().toLowerCase();
    const isCrossSubCommunity = !isCrossCommunity && viewerSub && viewerSub !== ownerSub;
    const isAllMembers = profile.visibility === 'all_members' || profile.visibility === 'public';

    // A plan with crossCommunityVisibility grants the viewer cross-community
    // access; profile-owner community exposure switches must not negate it.
    if (!profileOwnerUserId.equals(viewerId) && isCrossCommunity && !features.crossCommunityVisibility) {
      const outgoing = profile.visibilitySettings?.otherCommunities || {};
      if (outgoing.enabled === false) {
        return res.status(403).json({ status: 'error', code: 'PROFILE_VISIBILITY_RESTRICTED', message: 'This member has limited profile visibility.' });
      }
      if (outgoing.scope === 'selected') {
        const Community = require('../../models/Community');
        const viewerCommunityId = req.communityId || req.user?.communityId?._id || req.user?.communityId;
        const viewerCommunity = viewerCommunityId
          ? await Community.findById(viewerCommunityId).select('name').lean()
          : null;
        const names = [viewerCommunity?.name, viewerCommunity?.name && `${viewerCommunity.name} Samaj`].filter(Boolean).map(n => n.toLowerCase());
        const selected = (outgoing.selectedCommunities || []).map(n => String(n).trim().toLowerCase());
        if (!names.some(n => selected.includes(n))) {
          return res.status(403).json({ status: 'error', code: 'PROFILE_VISIBILITY_RESTRICTED', message: 'This member has not selected your community for profile visibility.' });
        }
      }
    }
    if (!profileOwnerUserId.equals(viewerId) && !isCrossCommunity && !isCrossSubCommunity && (
      profile.visibilitySettings?.myCommunity?.enabled === false ||
      (viewerSub && profile.visibilitySettings?.mySubCommunity?.enabled === false)
    )) {
      return res.status(403).json({ status: 'error', code: 'PROFILE_VISIBILITY_RESTRICTED', message: 'This member has limited profile visibility.' });
    }

    // The owner's viewer filters (Aadhaar verified / community verified / selected
    // locations) narrow whichever audience the community switches allow. An existing
    // interest between the two keeps the profile open so conversations keep working.
    if (!profileOwnerUserId.equals(viewerId) && profile.visibilitySettings?.viewerFiltersActive === true) {
      const { viewerTraits, viewerFilterBlock } = require('../../utils/matrimonialCommunityScope');
      const blockedBy = viewerFilterBlock(profile.visibilitySettings, await viewerTraits(req.user));
      if (blockedBy && !(await InterestRequest.exists({
        $or: [
          { senderId: viewerId, receiverId: profileOwnerUserId },
          { senderId: profileOwnerUserId, receiverId: viewerId }
        ]
      }))) {
        const messages = {
          aadhaar: 'This member shows their profile only to Aadhaar verified members. Verify your Aadhaar to view it.',
          community: 'This member shows their profile only to community verified members.',
          location: 'This member shows their profile only to members from selected locations.'
        };
        return res.status(403).json({ status: 'error', code: 'PROFILE_VISIBILITY_RESTRICTED', reason: blockedBy, message: messages[blockedBy] });
      }
    }

    // Another community's profile needs the viewer's plan feature (an accepted/pending
    // interest between the two still allows it, so existing conversations keep working).
    // Opening one profile from another sub-community: plan feature (either sub-community
    // feature, since browsing all of them includes opening them) or the sub-community's CommunityPlan
    const hasSubCommunityAccess = isCrossSubCommunity && await canAccessSiblingProfile(req.user, req.communityId, profileOwnerUserId);
    if (isCrossSubCommunity && !hasSubCommunityAccess && !profileOwnerUserId.equals(viewerId)) {
      return res.status(403).json({
        status: 'error',
        code: 'SUB_COMMUNITY_LOCKED',
        message: 'This profile is from another sub-community. An active plan with All Sub-Communities Access is required.'
      });
    }
    if (isCrossCommunity && !features.crossCommunityVisibility && !profileOwnerUserId.equals(viewerId)) {
      const hasConnection = await InterestRequest.findOne({
        $or: [
          { senderId: viewerId, receiverId: profileOwnerUserId },
          { senderId: profileOwnerUserId, receiverId: viewerId }
        ]
      });
      if (!hasConnection) {
        return res.status(403).json({
          status: 'error',
          code: 'COMMUNITY_LOCKED',
          message: 'This profile is only visible to members of the same community. Upgrade your plan to see other-community profiles.'
        });
      }
    }

    // ─── Daily profile-view limit from the viewer's plan (-1 = unlimited) ──────
    // Re-opening a profile already viewed today does not use up another view.
    if (!profileOwnerUserId.equals(viewerId)) {
      // The plan decides whether this limit resets every day or every month
      const viewLimit = features.profileViewsPerDay;
      if (typeof viewLimit === 'number' && viewLimit !== -1) {
        const { periodStart } = require('../../services/matrimonialUsageService');
        const viewPeriod = features.profileViewsPeriod === 'month' ? 'month' : 'day';
        const windowStart = periodStart(viewPeriod);
        const seenToday = await ProfileVisitor.exists({ visitorId: viewerId, profileId: profile._id, lastVisited: { $gte: windowStart } });
        if (!seenToday) {
          const viewedToday = await ProfileVisitor.countDocuments({ visitorId: viewerId, lastVisited: { $gte: windowStart } });
          if (viewedToday >= viewLimit) {
            return res.status(403).json({
              status: 'error',
              code: 'PROFILE_VIEW_LIMIT',
              message: `You have reached your limit of ${viewLimit} profile views ${viewPeriod === 'month' ? 'this month' : 'today'}. Upgrade your plan to view more.`,
              used: viewedToday,
              limit: viewLimit
            });
          }
        }
      }
    }

    // ─── Record Visit (Premium feature) ────────────────────────────────────
    if (!profileOwnerUserId.equals(viewerId)) {
      // new:false → the visit as it was before this one, to tell a first visit today from a repeat
      const prevVisit = await ProfileVisitor.findOneAndUpdate(
        { visitorId: viewerId, profileId: profile._id },
        { $inc: { visitCount: 1 }, $set: { lastVisited: new Date() } },
        { upsert: true, new: false }
      );
      // Update profile view counters
      await MatrimonialProfile.findByIdAndUpdate(profile._id, {
        $inc: { totalProfileViews: 1, monthlyProfileViews: 1, weeklyProfileViews: 1 }
      });

      // Notify the owner once per visitor per day (re-opening the profile doesn't re-notify).
      // Runs in the background so the viewer's page load isn't slowed by it.
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      if (!prevVisit || prevVisit.lastVisited < todayStart) {
        notifyOwnerOfVisit(profileOwnerUserId, viewerId)
          .catch(err => console.error('[ProfileVisit] notify failed:', err.message));
      }
    }

    // ─── My own profile — full view ─────────────────────────────────────────
    if (profileOwnerUserId.equals(viewerId)) {
      return res.json({ status: 'success', data: {
        profile: buildFullProfile(profile, features, { isOwner: true }),
        matchPercentage: 100, matchedCriteria: [],
        isConnected: false,
        interestRelationship: null
      }});
    }

    // ─── Check for Accepted Interest ────────────────────────────────────────
    const acceptedInterest = await InterestRequest.findOne({
      $or: [
        { senderId: viewerId, receiverId: profileOwnerUserId, status: 'accepted' },
        { senderId: profileOwnerUserId, receiverId: viewerId, status: 'accepted' }
      ]
    });

    // ─── Check for Pending Interest ─────────────────────────────────────────
    // Pending: an interest sent TO me comes first, so the page offers Accept/Decline.
    // (If both sent one, a single findOne could return mine and show "Interest Sent".)
    const pendingInterest = !acceptedInterest
      ? (await InterestRequest.findOne({ senderId: profileOwnerUserId, receiverId: viewerId, status: 'pending' }).lean()) ||
        (await InterestRequest.findOne({ senderId: viewerId, receiverId: profileOwnerUserId, status: 'pending' }).lean())
      : null;

    // ─── Build interestRelationship summary ──────────────────────────────────
    let interestRelationship = null;
    if (acceptedInterest) {
      interestRelationship = {
        _id:      acceptedInterest._id,
        status:   'accepted',
        isSender: acceptedInterest.senderId.toString() === viewerId.toString(),
        conversationId: acceptedInterest.conversationId
      };
    } else if (pendingInterest) {
      interestRelationship = {
        _id:      pendingInterest._id,
        status:   'pending',
        isSender: pendingInterest.senderId.toString() === viewerId.toString(),
        isSuper:  !!pendingInterest.isSuper
      };
    }

    // ─── Calculate Match % ───────────────────────────────────────────────────
    const myProfile = await MatrimonialProfile.findOne({ userId: viewerId, isDeleted: false }).lean();
    let matchPercentage = 0;
    let matchedCriteria = [];
    if (myProfile) {
      const result = await calculateMatchPercentage(myProfile, profile);
      matchPercentage = result.matchPercentage;
      matchedCriteria = result.matchedCriteria;
    }

    // ─── Build Response based on Privacy Rules ───────────────────────────────
    // Full profile only once an interest is accepted; before that the owner's
    // public/private setting decides (see middleware/matrimonialPrivacy.js).
    // Photos of public profiles also need the viewer's plan photo access
    const canViewPhotos = !!features.viewProfilePhotos || profileOwnerUserId.equals(viewerId);
    const theySentMe = !acceptedInterest && pendingInterest && String(pendingInterest.senderId) === String(profileOwnerUserId);
    if (!acceptedInterest && !theySentMe) await ensureBlurredPhotos([profile], { includePublic: !canViewPhotos });
    const profileData = theySentMe
      ? buildReceivedInterestProfile(profile)
      : buildProfileForViewer(profile, { isConnected: !!acceptedInterest, features, canViewPhotos });
    // "Aadhaar Verified Details" (name, gender, full address) only once the interest
    // is accepted (user's choice, 2026-12-17); null = owner not Aadhaar-verified
    if (acceptedInterest && !profileOwnerUserId.equals(viewerId)) {
      profileData.aadhaarDetails = await require('../../services/aadhaarMatchService')
        .aadhaarDetailsForMatch(profileOwnerUserId)
        .catch(err => { console.warn('[AadhaarMatch]', err.message); return null; });
    }

    res.json({
      status: 'success',
      data:   {
        profile: profileData,
        matchPercentage,
        matchedCriteria,
        isConnected: !!acceptedInterest,
        interestRelationship
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message, stack: err.stack });
  }
};

// ─── Search Profiles ──────────────────────────────────────────────────────────
exports.searchProfiles = async (req, res) => {
  try {
    const liveCheck = await checkLiveViewerProfile(req.user._id);
    if (!liveCheck.ok) {
      return res.status(403).json({ status: 'error', code: liveCheck.code, message: liveCheck.message });
    }
    // Advanced filters are a plan feature: without it, only the basic filters apply.
    if (req.userFeatures && !req.userFeatures.advancedFilters) {
      ['heightMin', 'heightMax', 'gotra', 'profession', 'education', 'occupation', 'diet', 'annualIncome', 'verifiedOnly', 'aadhaarOnly', 'withPhoto']
        .forEach(k => { delete req.query[k]; });
    }
    const {
      page = 1, limit = 20,
      name,
      gender, ageMin, ageMax,
      heightMin, heightMax,
      community, religion, maritalStatus, gotra,
      profession, education, occupation,
      state, city, country,
      diet, annualIncome, disability,
      sort = 'recent',
      verifiedOnly, aadhaarOnly, withPhoto
    } = req.query;

    if (typeof community === 'string' && community.trim() && req.userFeatures && !req.userFeatures.communityFilter) {
      return res.status(403).json({
        status: 'error',
        code: 'PREMIUM_REQUIRED',
        feature: 'communityFilter',
        message: 'Filtering matches by community is not included in your plan.'
      });
    }

    // ─── Min Completion (env-driven) ─────────────────────────────────────────
    const completionRequired = await getMinCompletion();

    // ─── Get Current User's Profile early to enforce gender opposite filtering ────
    const myProfile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false }).lean({ virtuals: true });
    
    // Block search if user is married or profile is closed
    if (myProfile && (myProfile.isClosed || myProfile.status === 'married')) {
      return res.status(403).json({ status: 'error', message: 'Married profiles cannot search for new matches.' });
    }

    const userDoc = await User.findById(req.user._id).select('gender').lean();

    const mongoose = require('mongoose');
    const userObjectId = new mongoose.Types.ObjectId(req.user._id);

    const query = {
      isDeleted:  false,
      status:     'active',         // Only active (not married/hidden/suspended) profiles
      isClosed:   { $ne: true },    // Exclude married/closed profiles from matchmaking
      // ─── Exclude current user from their own search results ───────────────
      userId:     { $ne: userObjectId },
      'profileCompletion.percentage': { $gte: completionRequired },
      // A profile only goes live once it has at least one photo
      'photos.0': { $exists: true }
    };

    // ─── Block Filter ────────────────────────────────────────────────────────
    const blockedByMe  = await UserBlock.find({ userId: req.user._id }).distinct('blockedUserId');
    const whoBlockedMe = await UserBlock.find({ blockedUserId: req.user._id }).distinct('userId');
    const excludeUsers = [...blockedByMe, ...whoBlockedMe];
    // userId.$ne is already set — merge with $nin if blocks exist
    if (excludeUsers.length > 0) {
      query.userId = { $ne: userObjectId, $nin: excludeUsers };
    }

    // ─── Name Search ─────────────────────────────────────────────────────────
    const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (name && name.trim()) {
      query['personal.fullName'] = new RegExp(escapeRegex(name.trim()), 'i');
      // Only names the searcher may see: private profiles (they show the name) and
      // members already connected — otherwise a public profile's hidden name could be guessed.
      const accepted = await InterestRequest.find({
        status: 'accepted', $or: [{ senderId: req.user._id }, { receiverId: req.user._id }]
      }).select('senderId receiverId').lean();
      const connectedIds = accepted.map(i => (String(i.senderId) === String(req.user._id) ? i.receiverId : i.senderId));
      query.$and = [...(query.$and || []), { $or: [
        { 'visibilitySettings.visibleOnlyAfterAccept': { $ne: false } },
        { userId: { $in: connectedIds } }
      ] }];
    }

    // ─── Gender Filter (Strictly Enforce Opposite Gender) ────────────────────
    let myGender = null;
    if (myProfile && myProfile.personal && myProfile.personal.gender) {
      myGender = myProfile.personal.gender.toLowerCase();
    } else if (userDoc && userDoc.gender) {
      myGender = userDoc.gender.toLowerCase();
    }

    if (myGender === 'male') {
      query['personal.gender'] = 'female';
    } else if (myGender === 'female') {
      query['personal.gender'] = 'male';
    } else if (gender) {
      query['personal.gender'] = gender;
    }

    // ─── Age Filter (calculated via DOB) ─────────────────────────────────────
    if (ageMin || ageMax) {
      const today = new Date();
      if (ageMax) {
        const minDob = new Date(today.getFullYear() - Number(ageMax), today.getMonth(), today.getDate());
        query['personal.dateOfBirth'] = { ...query['personal.dateOfBirth'], $gte: minDob };
      }
      if (ageMin) {
        const maxDob = new Date(today.getFullYear() - Number(ageMin), today.getMonth(), today.getDate());
        query['personal.dateOfBirth'] = { ...query['personal.dateOfBirth'], $lte: maxDob };
      }
    }

    // ─── Height Filter ────────────────────────────────────────────────────────
    if (heightMin) query['personal.height'] = { $gte: Number(heightMin) };
    if (heightMax) query['personal.height'] = { ...(query['personal.height'] || {}), $lte: Number(heightMax) };

    // ─── Profile Attribute Filters (Index-friendly Anchored RegEx) ──────────────
    const prefixRegex = (val) => new RegExp('^' + escapeRegex(val.trim()), 'i');
    const exactRegex  = (val) => new RegExp('^' + escapeRegex(val.trim()) + '$', 'i');

    // ─── Community & Cross-Community Visibility Scope Filter ──────────────────
    // A plan with `crossCommunityVisibility` lifts the "other community profiles
    // must be public/all_members" restriction entirely for that viewer.
    const hasCrossCommunityAccess = !!req.userFeatures?.crossCommunityVisibility;
    const userCommunity = (myProfile?.personal?.community || req.user?.community || '').trim();
    // Community scope by the members' real accounts (not the typed profile text).
    const { profileScopeCondition } = require('../../utils/matrimonialCommunityScope');
    const scope = req.query.communityScope === 'other' ? 'other' : (req.query.communityScope === 'my' ? 'my' : 'all');
    const { condition: scopeCondition, blocked } = await profileScopeCondition({
      user: req.user, reqCommunityId: req.communityId, canSeeOtherCommunities: hasCrossCommunityAccess,
      canSeeSiblingSubCommunities: !!req.userFeatures?.allSubCommunitiesAccess, scope
    });
    if (blocked) {
      // Other communities are a paid plan feature: nothing to show without it.
      return res.json({
        status: 'success',
        data: { profiles: [], upgradeRequired: 'crossCommunityVisibility', pagination: { page: Number(page), limit: Number(limit), total: 0, pages: 0 } }
      });
    }
    query.$and = [...(query.$and || []), scopeCondition];
    // Optional free-text community filter typed by the user (still inside the allowed scope).
    if (community && community.trim()) {
      query['personal.community'] = prefixRegex(community);
    }
    if (religion)      query['personal.religion']                = prefixRegex(religion);
    if (gotra)         query['personal.gotra']                   = prefixRegex(gotra);
    if (profession)    query['education.profession']             = prefixRegex(profession);
    if (occupation)    query['education.occupation']             = prefixRegex(occupation);
    if (education)     query['education.highestQualification']   = prefixRegex(education);
    if (state)         query['location.state']                   = prefixRegex(state);
    if (city)          query['location.city']                    = prefixRegex(city);
    if (country)       query['location.country']                 = prefixRegex(country);
    if (annualIncome)  query['education.annualIncome']           = prefixRegex(annualIncome);

    // Dropdown / Select inputs: Exact match
    if (maritalStatus) query['personal.maritalStatus']           = exactRegex(maritalStatus);
    if (diet)          query['lifestyle.diet']                   = exactRegex(diet);
    if (disability === 'yes') query['personal.hasDisability'] = true;
    else if (disability === 'no') query['personal.hasDisability'] = { $ne: true };

    // ─── Verified Only ────────────────────────────────────────────────────────
    if (verifiedOnly === 'true' || verifiedOnly === true) {
      query.verificationStatus = 'verified';
    }

    // ─── Aadhaar Verified Only (UIDAI OTP) ───────────────────────────────────
    if (aadhaarOnly === 'true' || aadhaarOnly === true) {
      const aadhaarIds = await User.find({ isAadharVerified: true }).distinct('_id');
      query.$and = [...(query.$and || []), { userId: { $in: aadhaarIds } }];
    }

    // ─── With Photo Only ─────────────────────────────────────────────────────
    if (withPhoto === 'true' || withPhoto === true) {
      query['photos.0'] = { $exists: true };
    }

    // ─── Sort ────────────────────────────────────────────────────────────────
    let sortOption = {};
    if (sort === 'recent')        sortOption = { createdAt: -1 };
    else if (sort === 'active')   sortOption = { lastActiveAt: -1 };
    else if (sort === 'age_asc')  sortOption = { 'personal.dateOfBirth': -1 };
    else if (sort === 'age_desc') sortOption = { 'personal.dateOfBirth': 1 };
    else                          sortOption = { createdAt: -1 };

    const skip  = (Number(page) - 1) * Number(limit);
    const total = await MatrimonialProfile.countDocuments(query);

    let profiles = await MatrimonialProfile.find(query)
      .sort(sortOption)
      .skip(skip)
      .limit(Number(limit))
      .lean({ virtuals: true });

    // ─── Enrich with Match % and Privacy-Aware Preview ───────────────────────

    // Pre-load accepted interests for batch check
    const profileUserIds = profiles.map(p => p.userId);
    const acceptedInterests = await InterestRequest.find({
      $or: [
        { senderId: req.user._id, receiverId: { $in: profileUserIds }, status: 'accepted' },
        { senderId: { $in: profileUserIds }, receiverId: req.user._id, status: 'accepted' }
      ]
    }).lean();
    const connectedUserIds = new Set(acceptedInterests.map(i =>
      i.senderId.toString() === req.user._id.toString() ? i.receiverId.toString() : i.senderId.toString()
    ));

    // Pre-load sent interests
    const sentInterests = await InterestRequest.find({
      senderId: req.user._id,
      receiverId: { $in: profileUserIds },
      status: 'pending'
    }).lean();
    const sentToUserIds = new Set(sentInterests.map(i => i.receiverId.toString()));

    const canViewPhotos = !!req.userFeatures?.viewProfilePhotos;
    await ensureBlurredPhotos(profiles.filter(p => !connectedUserIds.has(p.userId.toString())), { includePublic: !canViewPhotos });

    profiles = await Promise.all(profiles.map(async (profile) => {
      const isOwner     = profile.userId.toString() === req.user._id.toString();
      const isConnected = connectedUserIds.has(profile.userId.toString());
      const hasSentInterest = sentToUserIds.has(profile.userId.toString());

      // Full profile only for connected members; otherwise the owner's privacy setting decides
      const safeProfile = buildProfileForViewer(profile, { isOwner, isConnected, features: { contactDetailsAccess: false }, canViewPhotos });

      let matchPercentage = 0;
      let matchedCriteria = [];
      if (myProfile) {
        const result = await calculateMatchPercentage(myProfile, profile);
        matchPercentage = result.matchPercentage;
        matchedCriteria = result.matchedCriteria;
      }

      return { ...safeProfile, matchPercentage, matchedCriteria, isConnected, hasSentInterest };
    }));

    res.json({
      status: 'success',
      data: {
        profiles,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit))
        }
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Soft Delete Profile ──────────────────────────────────────────────────────
exports.deleteProfile = async (req, res) => {
  try {
    const profile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (!profile) {
      return res.status(404).json({ status: 'error', message: 'Profile not found.' });
    }
    profile.isDeleted = true;
    profile.deletedAt = new Date();
    profile.status    = 'deleted';
    profile.updatedBy = req.user._id;
    await profile.save();
    res.json({ status: 'success', message: 'Profile deleted successfully.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Get Available Communities in Matrimonial ────────────────────────────────
// Only the communities that exist and are active. The community text members typed on
// their matrimonial profile ("malakar", a deleted community, …) is not a community: the
// "selected communities" settings and filters match real communities only.
exports.getAvailableCommunities = async (req, res) => {
  try {
    const Community = require('../../models/Community');
    const registeredCommunities = await Community.find({ isActive: true }).select('name').lean();
    const list = [...new Set(registeredCommunities.map(c => String(c.name || '').trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));
    res.json({ status: 'success', data: list });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Get Available Communities with real profile counts (richer, for selector screens) ──
// Profile counts on the visibility screens show only the opposite gender (the people the
// matches screen shows): a man sees how many women's profiles, a woman how many men's.
const oppositeGenderOf = async (user) => {
  const mine = await MatrimonialProfile.findOne({ userId: user._id, isDeleted: false }).select('personal.gender').lean();
  const g = String(mine?.personal?.gender || user.gender || '').toLowerCase();
  return g === 'male' ? { 'personal.gender': 'female' } : g === 'female' ? { 'personal.gender': 'male' } : {};
};

// Active communities only, each counted by the community the member's ACCOUNT is in
// (what the feed and the "selected communities" settings use) — not the community text
// typed on the matrimonial profile, which listed misspellings and deleted communities.
exports.getAvailableCommunitiesWithCounts = async (req, res) => {
  try {
    const genderMatch = await oppositeGenderOf(req.user);
    const Community = require('../../models/Community');
    const [registeredCommunities, profileUserIds] = await Promise.all([
      Community.find({ isActive: true }).select('name').lean(),
      MatrimonialProfile.distinct('userId', { isDeleted: false, status: 'active', ...genderMatch, userId: { $ne: req.user._id } })
    ]);
    const members = await User.find({ _id: { $in: profileUserIds } }).select('communityId assignedCommunityIds').lean();

    const counts = new Map(); // community id → profiles
    members.forEach((m) => {
      const ids = new Set([m.communityId, ...(m.assignedCommunityIds || [])].filter(Boolean).map(String));
      ids.forEach(id => counts.set(id, (counts.get(id) || 0) + 1));
    });

    const seen = new Set();
    const list = registeredCommunities
      .map(c => ({ id: String(c._id), name: String(c.name || '').trim(), count: counts.get(String(c._id)) || 0 }))
      .filter((c) => {
        const key = c.name.toLowerCase();
        if (!c.name || seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json({ status: 'success', data: list });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Get Available Locations in Matrimonial (with real profile counts) ──────
// Locations (with profile counts) for the "Selected Location Members" chooser.
// Only where members of the communities the user picked live:
//   ?myCommunity=1            own community (by account), optionally ?subCommunities=a,b
//   ?otherScope=all|selected  other communities, ?communities=Rajput Samaj,Jain Samaj
// Without any of these, all locations (older app versions).
exports.getAvailableLocations = async (req, res) => {
  try {
    const { myCommunity, subCommunities, otherScope, communities } = req.query;
    const filtered = myCommunity !== undefined || otherScope !== undefined;
    const match = { isDeleted: false, status: 'active', userId: { $ne: req.user._id }, ...(await oppositeGenderOf(req.user)) };

    if (filtered) {
      const { viewerCommunityId, communityUserIds, eligibleSiblingProfileUserIds } = require('../../utils/matrimonialCommunityScope');
      const Community = require('../../models/Community');
      const exact = (v) => new RegExp('^' + String(v).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
      const list = (v) => String(v || '').split(',').map(x => x.trim()).filter(Boolean);
      const ownId = viewerCommunityId(req.user, req.communityId);
      // ObjectIds, not strings: aggregate() does not cast them
      let ownIds = await communityUserIds(ownId);
      const allOwnCommunityIds = ownIds;
      const ownSub = String(req.user?.subCommunity || '').trim();
      const { features: viewerFeatures } = await getEffectiveFeatures(req.user._id);
      const canBrowseSiblings = !!viewerFeatures?.allSubCommunitiesAccess;
      if (ownSub) {
        const siblingIds = canBrowseSiblings
          ? await eligibleSiblingProfileUserIds(ownIds.filter(id => String(id) !== String(req.user._id)), req.user?.subCommunity)
          : [];
        const ownSubIds = await User.find({ _id: { $in: ownIds }, subCommunity: exact(ownSub) }).distinct('_id');
        ownIds = [...ownSubIds, ...siblingIds];
      }
      const or = [];

      if (String(myCommunity) === '1' && ownIds.length) {
        // Named sub-communities = the audience the member allowed on the settings screen
        // (own sub-community and/or other sub-communities of the same community)
        const subs = list(subCommunities);
        const ids = subs.length
          ? await User.find({ _id: { $in: allOwnCommunityIds }, subCommunity: { $in: subs.map(exact) } }).distinct('_id')
          : ownIds;
        or.push({ userId: { $in: ids } });
      }
      if (otherScope === 'all') {
        or.push({ userId: { $nin: ownIds } });
      } else if (otherScope === 'selected') {
        const names = list(communities);
        if (names.length) {
          const comms = await Community.find({ name: { $in: names.map(exact) } }).select('_id').lean();
          const ids = [];
          for (const c of comms) ids.push(...await communityUserIds(String(c._id)));
          // Accounts in those communities, or profiles that name that community
          or.push({ userId: { $in: ids } });
          or.push({ 'personal.community': { $in: names.map(exact) }, userId: { $nin: ownIds } });
        }
      }
      if (or.length === 0) return res.json({ status: 'success', data: { cities: [], states: [] } });
      match.$or = or;
    }

    const [cityCounts, stateCounts] = await Promise.all([
      MatrimonialProfile.aggregate([
        { $match: { ...match, 'location.city': { $nin: [null, ''] } } },
        { $group: { _id: { city: '$location.city', state: '$location.state' }, count: { $sum: 1 } } }
      ]),
      MatrimonialProfile.aggregate([
        { $match: { ...match, 'location.state': { $nin: [null, ''] } } },
        { $group: { _id: '$location.state', count: { $sum: 1 } } }
      ])
    ]);

    const cities = cityCounts
      .map(c => ({
        id: `${c._id.city}-${c._id.state || ''}`.toLowerCase().replace(/\s+/g, '-'),
        name: c._id.state ? `${c._id.city}, ${c._id.state}` : c._id.city,
        type: 'city',
        count: c.count
      }))
      .sort((a, b) => b.count - a.count);

    const states = stateCounts
      .map(s => ({ id: s._id.toLowerCase().replace(/\s+/g, '-'), name: s._id, type: 'state', count: s.count }))
      .sort((a, b) => b.count - a.count);

    res.json({ status: 'success', data: { cities, states } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Self-Service Account Status (active/hidden only — not the full admin enum) ──
const allowsProfileHiding = async () => {
  const settings = await MatrimonialSettings.findOne().select('allowProfileHiding').lean();
  return settings?.allowProfileHiding !== false;
};

exports.getAccountStatusPolicy = async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    res.json({ status: 'success', data: { allowProfileHiding: await allowsProfileHiding() } });
  } catch (err) {
    next(err);
  }
};

exports.setAccountStatus = async (req, res) => {
  try {
    const { status } = req.body;
    if (!['active', 'hidden'].includes(status)) {
      return res.status(400).json({ status: 'error', message: 'status must be "active" or "hidden".' });
    }
    const profile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (!profile) return res.status(404).json({ status: 'error', message: 'Profile not found.' });
    if (['married', 'suspended', 'deleted'].includes(profile.status)) {
      return res.status(400).json({ status: 'error', message: `Cannot change status while profile is ${profile.status}.` });
    }
    if (status === 'hidden' && !(await allowsProfileHiding())) {
      return res.status(403).json({
        status: 'error', code: 'PROFILE_HIDING_DISABLED',
        message: 'The administrator has disabled profile hiding.'
      });
    }
    profile.status = status;
    profile.updatedBy = req.user._id;
    await profile.save();
    res.json({ status: 'success', message: 'Account status updated.', data: { status: profile.status } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Get & Update Visibility Settings ────────────────────────────────────────
exports.getVisibilitySettings = async (req, res) => {
  try {
    const profile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });

    // The member's real community and sub-community (from their account), shown on
    // the "My Community" / "My Sub Community" cards. Sent outside `data` so it is never saved.
    const Community = require('../../models/Community');
    const communityId = req.communityId || req.user?.communityId?._id || req.user?.communityId;
    const communityDoc = communityId ? await Community.findById(communityId).select('name subCommunities').lean() : null;
    const { features } = await getEffectiveFeatures(req.user._id);
    const canUseOtherCommunities = !!features?.crossCommunityVisibility;
    const canUseAllSubCommunities = !!features?.allSubCommunitiesAccess;
    const memberOf = {
      communityName: communityDoc?.name || '',
      subCommunityName: (req.user?.subCommunity || '').trim(),
      // All active sub-communities of the member's community (for the selector)
      subCommunities: (communityDoc?.subCommunities || []).filter(sc => sc.isActive !== false).map(sc => sc.name).filter(Boolean),
      canUseOtherCommunities,
      canUseAllSubCommunities
    };

    // How many other members with an active matrimonial profile are Aadhaar-verified /
    // community-verified (shown on those two switches; outside `data` so never saved)
    const activeOwners = await MatrimonialProfile.find({
      status: 'active', isDeleted: false, userId: { $ne: req.user._id }, ...(await oppositeGenderOf(req.user))
    }).distinct('userId');
    const [aadharVerified, communityVerified] = await Promise.all([
      User.countDocuments({ _id: { $in: activeOwners }, isAadharVerified: true }),
      User.countDocuments({ _id: { $in: activeOwners }, verificationStatus: 'verified' })
    ]);
    const verifiedCounts = { aadharVerified, communityVerified };

    // The same profiles split by audience group, so the screen can count only the
    // members allowed by the community switches currently on (outside `data`):
    //   mySub   — own sub-community (whole community when the member has none)
    //   sibling — another sub-community of the own community (name = sub-community)
    //   other   — another community (name = that community's name)
    const audienceCounts = [];
    {
      const ownCommunity = communityId ? String(communityId._id || communityId) : '';
      const ownSubKey = String(memberOf.subCommunityName || '').trim().toLowerCase();
      const owners = await User.find({ _id: { $in: activeOwners } })
        .select('communityId assignedCommunityIds subCommunity isAadharVerified verificationStatus').lean();
      const otherIds = [...new Set(owners.map(o => o.communityId && String(o.communityId)).filter(id => id && id !== ownCommunity))];
      const names = new Map((await Community.find({ _id: { $in: otherIds } }).select('name').lean()).map(c => [String(c._id), c.name]));
      const rows = new Map();
      for (const o of owners) {
        const inOwn = ownCommunity && [o.communityId, ...(o.assignedCommunityIds || [])].some(id => id && String(id) === ownCommunity);
        const sub = String(o.subCommunity || '').trim();
        const group = inOwn ? (!ownSubKey || sub.toLowerCase() === ownSubKey ? 'mySub' : 'sibling') : 'other';
        const name = group === 'sibling' ? sub : group === 'other' ? (names.get(String(o.communityId)) || '') : '';
        const key = `${group}|${name.toLowerCase()}`;
        if (!rows.has(key)) rows.set(key, { group, name, total: 0, aadhaar: 0, community: 0 });
        const row = rows.get(key);
        row.total += 1;
        if (o.isAadharVerified === true) row.aadhaar += 1;
        if (o.verificationStatus === 'verified') row.community += 1;
      }
      audienceCounts.push(...rows.values());
    }

    // Profiles in each sub community of my community (same opposite-gender profiles)
    const subCounts = {};
    if (communityId) {
      const owners = await User.find({
        _id: { $in: activeOwners },
        $or: [{ communityId }, { assignedCommunityIds: communityId }]
      }).select('subCommunity').lean();
      const key = (n) => String(n || '').trim().toLowerCase();
      for (const name of memberOf.subCommunities) {
        subCounts[name] = owners.filter(o => key(o.subCommunity) === key(name)).length;
      }
      memberOf.subCommunityTotal = owners.length;
      memberOf.communityProfileCount = owners.length;
      const ownSubKey = String(memberOf.subCommunityName || '').trim().toLowerCase();
      memberOf.mySubCommunityCount = ownSubKey
        ? owners.filter(o => key(o.subCommunity) === ownSubKey).length
        : owners.length;
    }
    memberOf.subCommunityCounts = subCounts;

    const defaultSettings = {
      otherCommunities: {
        enabled: true,
        scope: 'all',
        selectedCommunities: []
      },
      myCommunity: {
        enabled: true,
        scope: 'all'
      },
      mySubCommunity: {
        enabled: true,
        scope: 'all'
      },
      allSubCommunities: { enabled: false, scope: 'all', selectedSubCommunities: [] },
      // Viewer filters are opt-in (see utils/matrimonialCommunityScope.js)
      aadharVerifiedOnly: false,
      communityVerifiedOnly: false,
      selectedLocations: {
        enabled: false,
        locations: []
      },
      visibleOnlyAfterAccept: true
    };

    // "Other Community Members" is a paid plan feature: always off without it.
    if (!canUseOtherCommunities) defaultSettings.otherCommunities.enabled = false;
    if (!profile) {
      return res.json({ status: 'success', data: defaultSettings, memberOf, verifiedCounts, audienceCounts });
    }

    const settings = {
      ...defaultSettings,
      ...(profile.visibilitySettings || {}),
      allSubCommunities: {
        ...defaultSettings.allSubCommunities,
        ...(profile.visibilitySettings?.allSubCommunities || {})
      }
    };
    if (!canUseOtherCommunities) {
      settings.otherCommunities = { ...(settings.otherCommunities || {}), enabled: false };
    }
    if (!canUseAllSubCommunities) settings.allSubCommunities = { ...(settings.allSubCommunities || {}), enabled: false };
    // Saved before the viewer filters applied: show them as they really work (off).
    const storedVs = profile.toObject().visibilitySettings || {};
    if (storedVs.viewerFiltersActive !== true) {
      settings.aadharVerifiedOnly = false;
      settings.communityVerifiedOnly = false;
      settings.selectedLocations = { locations: storedVs.selectedLocations?.locations || [], enabled: false };
    }
    delete settings.viewerFiltersActive;

    res.json({ status: 'success', data: settings, memberOf, verifiedCounts, audienceCounts });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

exports.updateVisibilitySettings = async (req, res) => {
  try {
    // Cannot switch on "Other Community Members" without a plan that includes it.
    const { features } = await getEffectiveFeatures(req.user._id);
    if (!features?.crossCommunityVisibility && req.body?.otherCommunities) {
      req.body.otherCommunities = { ...req.body.otherCommunities, enabled: false };
    }
    if (!features?.allSubCommunitiesAccess && req.body?.allSubCommunities) {
      req.body.allSubCommunities = { ...req.body.allSubCommunities, enabled: false };
    }
    // Viewer filters saved from the settings screen apply from now on, exactly as shown
    // there. A partial save (e.g. only the photo privacy switch) leaves them as they were.
    const body = { ...(req.body || {}) };
    delete body.viewerFiltersActive;
    const sentViewerFilters = ['aadharVerifiedOnly', 'communityVerifiedOnly', 'selectedLocations'].every(k => k in body);
    req.body = sentViewerFilters ? { ...body, viewerFiltersActive: true } : body;
    let profile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (!profile) {
      profile = new MatrimonialProfile({
        userId: req.user._id,
        communityId: req.user.communityId,
        visibilitySettings: req.body
      });
    } else {
      profile.visibilitySettings = {
        ...(profile.visibilitySettings || {}),
        ...req.body
      };
      profile.updatedBy = req.user._id;
    }

    await profile.save();
    res.json({ status: 'success', message: 'Visibility settings updated successfully.', data: profile.visibilitySettings });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Suggestions for the Partner Preferences form ────────────────────────────
// Admin-managed lists (MatrimonialSettings) plus values that real active profiles use,
// so preferences are typed the same way profiles are and actually match.
exports.getPreferenceOptions = async (req, res) => {
  try {
    const MatrimonialSettings = require('../../models/MatrimonialSettings');
    const settings = await MatrimonialSettings.findOne().lean();
    const q = { isDeleted: false, status: 'active' };
    const [communities, religions, cities, educations, professions] = await Promise.all([
      MatrimonialProfile.distinct('personal.community', q),
      MatrimonialProfile.distinct('personal.religion', q),
      MatrimonialProfile.distinct('location.city', q),
      MatrimonialProfile.distinct('education.highestQualification', q),
      MatrimonialProfile.distinct('education.profession', q)
    ]);
    const merge = (...lists) => {
      const seen = new Map();
      lists.flat().forEach(v => {
        const t = String(v || '').trim();
        if (t && !seen.has(t.toLowerCase())) seen.set(t.toLowerCase(), t);
      });
      return [...seen.values()].sort((a, b) => a.localeCompare(b));
    };
    res.json({
      status: 'success',
      data: {
        communities: merge(communities),
        religions: merge(settings?.religionList || [], religions),
        cities: merge(cities),
        educations: merge(settings?.educationList || [], educations),
        professions: merge(settings?.professionList || [], professions)
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};
