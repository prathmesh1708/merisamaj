/**
 * matrimonialDashboardController.js
 * Returns all dashboard stats in a single API call + recommendation engine.
 */
const MatrimonialProfile  = require('../../models/MatrimonialProfile');
const InterestRequest     = require('../../models/InterestRequest');
const Shortlist           = require('../../models/Shortlist');
const ProfileVisitor      = require('../../models/ProfileVisitor');
const Conversation        = require('../../models/Conversation');
const MatrimonialSettings = require('../../models/MatrimonialSettings');
const UserSubscription    = require('../../models/UserSubscription');
const UserBlock           = require('../../models/UserBlock');
const User                = require('../../models/User');
const { calculateMatchPercentage, passesHardPreferences } = require('../../services/matchService');
const { buildProfileForViewer, connectedUserIds } = require('../../middleware/matrimonialPrivacy');
const { ensureBlurredPhotos } = require('../../services/matrimonialPhotoBlur');

// ─── Dashboard ────────────────────────────────────────────────────────────────
exports.getDashboard = async (req, res) => {
  try {
    const userId = req.user._id;
    const now    = new Date();

    // Run all in parallel for performance — duplicate MatrimonialProfile.findOne removed
    // The plan (with its features) and the account are read once here and reused
    // by the recommendations below, instead of each part reading them again.
    const [
      myProfile,
      effective,
      userDoc,
      interestStats,
      shortlistCount,
      recentChatsCount
    ] = await Promise.all([
      MatrimonialProfile.findOne({ userId, isDeleted: false }),
      require('../../middleware/subscriptionMiddleware').getEffectiveFeatures(userId),
      User.findById(userId).select('gender communityId assignedCommunityIds subCommunity city').lean(),
      InterestRequest.aggregate([
        { $match: { $or: [{ senderId: userId }, { receiverId: userId }] } },
        {
          $group: {
            _id: null,
            // The dashboard badges represent actionable pending requests.
            // Accepted requests are shown separately in the Accepted tab.
            sent:     { $sum: { $cond: [{ $and: [{ $eq: ['$senderId', userId] }, { $eq: ['$status', 'pending'] }] }, 1, 0] } },
            received: { $sum: { $cond: [{ $and: [{ $eq: ['$receiverId', userId] }, { $eq: ['$status', 'pending'] }] }, 1, 0] } },
            accepted: { $sum: { $cond: [{ $eq: ['$status', 'accepted'] }, 1, 0] } },
            pending:  { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
            rejected: { $sum: { $cond: [{ $eq: ['$status', 'rejected'] }, 1, 0] } }
          }
        }
      ]),
      Shortlist.countDocuments({ userId }),
      Conversation.countDocuments({ participants: userId, type: 'matrimonial', isActive: true, isDeleted: false })
    ]);

    const interests = interestStats[0] || { sent: 0, received: 0, accepted: 0, pending: 0, rejected: 0 };
    const { features: effectiveFeatures, subscription, freeOffer } = effective;

    // ─── Build Response ────────────────────────────────────────────────────────
    const dashboard = {
      profileCompletion: myProfile ? require('../../services/matrimonialCompletion').calculateCompletion(myProfile) : { percentage: 0, completedSections: [], missing: [] },
      profileStatus:     myProfile?.status || null,
      maritalLifecycle:  myProfile?.maritalLifecycle || 'single',
      subscription: {
        isPremium:  !!subscription,
        hasExpiredPaidPlan: await require('../../middleware/subscriptionMiddleware').hasExpiredPaidPlan(userId, subscription),
        plan:       subscription?.planName || (freeOffer?.state === 'expired' ? 'Basic' : 'Free'),
        expiresOn:  subscription?.endDate || freeOffer?.endDate || null,
        status:     subscription?.status || (freeOffer?.state === 'expired' ? 'expired' : 'free'),
        daysLeft:   subscription ? Math.ceil((subscription.endDate - now) / (1000 * 60 * 60 * 24)) : freeOffer?.daysLeft || 0,
        // What the member's current plan (paid or Free) unlocks; the app hides anything not included.
        features: effectiveFeatures || {},
        canSeeOtherCommunities: !!effectiveFeatures?.crossCommunityVisibility,
        canSeeAllSubCommunities: !!effectiveFeatures?.allSubCommunitiesAccess
      },
      interests: {
        sent:     interests.sent,
        received: interests.received,
        accepted: interests.accepted,
        pending:  interests.pending,
        rejected: interests.rejected
      },
      visitors: {
        total:   myProfile?.totalProfileViews   || 0,
        monthly: myProfile?.monthlyProfileViews || 0,
        weekly:  myProfile?.weeklyProfileViews  || 0
      },
      shortlist:    shortlistCount,
      recentChats:  recentChatsCount
    };

    // ─── My community + its sub-communities (for the sub-community filter) ─────
    // Read alongside the recommendations, not before them.
    const communityInfo = (async () => {
      try {
        const Community = require('../../models/Community');
        const commDoc = userDoc?.communityId ? await Community.findById(userDoc.communityId).select('name subCommunities').lean() : null;
        return {
          name: commDoc?.name || '',
          mySubCommunity: userDoc?.subCommunity || '',
          subCommunities: (commDoc?.subCommunities || []).filter(sc => sc.isActive !== false).map(sc => sc.name).filter(Boolean)
        };
      } catch (e) { return { name: '', mySubCommunity: '', subCommunities: [] }; }
    })();

    // ─── Recommendations (categorized) ────────────────────────────────────────
    // Filters on details members can't see (marital status, diet, city, sub-community)
    // run here, so those values never have to be sent to the app.
    const { maritalStatus, diet, nearby, subCommunity, manglikStatus, ageMin, ageMax, disability, verified, aadhaar, withPhoto, joined, communityScope, q,
      showOwnSub, showSiblings, siblingSubs, showOther, otherCommunities } = req.query;
    const [community, recommendations] = await Promise.all([
      communityInfo,
      getRecommendations(userId, myProfile, subscription, { maritalStatus, diet, nearby, subCommunity, manglikStatus, ageMin, ageMax, disability, verified, aadhaar, withPhoto, joined, communityScope, q,
        showOwnSub, showSiblings, siblingSubs, showOther, otherCommunities }, { userDoc, planFeatures: effectiveFeatures })
    ]);
    dashboard.community = community;
    dashboard.recommendations = recommendations;

    res.json({ status: 'success', data: { dashboard } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Recommendation Engine ────────────────────────────────────────────────────
// `known` = the account and plan features the dashboard already read (not read again).
const getRecommendations = async (userId, myProfile, subscription, filters = {}, known = {}) => {
  // ─── If married/closed, return empty recommendations ──────────────────────
  if (myProfile && (myProfile.isClosed || myProfile.status === 'married')) {
    return { allMatches: [], recommendedMatches: [], newMembers: [], recentlyActive: [], premiumMembers: [], nearYou: [] };
  }

  const { getEffectiveFeatures } = require('../../middleware/subscriptionMiddleware');
  const { profileScopeCondition, communityUserIds, viewerCommunityId } = require('../../utils/matrimonialCommunityScope');

  // Pre-fetch settings, user doc, plan features and blocks in a single parallel step
  const [settings, userDoc, planFeatures, blocks] = await Promise.all([
    MatrimonialSettings.findOne().lean(),
    known.userDoc !== undefined ? known.userDoc
      : User.findById(userId).select('gender communityId assignedCommunityIds subCommunity city').lean(),
    known.planFeatures || getEffectiveFeatures(userId).then(r => r.features),
    UserBlock.find({ $or: [{ userId }, { blockedUserId: userId }] }).lean()
  ]);
  // Members of my community: needed by the filters and the "My Community" pill below.
  // Started now so it loads alongside the other queries; read once.
  const myCommunityUsersP = communityUserIds(viewerCommunityId(userDoc));
  myCommunityUsersP.catch(() => {}); // an early return must not leave it unhandled

  // Always an object: without saved weights the match score would otherwise read the
  // settings again for every candidate (up to 200 extra queries).
  const matchWeights = settings?.matchWeights || {};
  const limit = settings?.maxRecommendationsPerCategory || 10;
  const completionRequired = parseInt(process.env.MATRIMONIAL_MIN_COMPLETION) ||
    (settings?.profileCompletionRequired ?? 50);

  // Viewer must have a live matrimonial profile to browse matchmaking recommendations
  const viewerHasPhoto = Array.isArray(myProfile?.photos) && myProfile.photos.some(p => !p.isDeleted);
  const viewerPct = myProfile?.profileCompletion?.percentage ?? 0;
  if (!myProfile || myProfile.status !== 'active' || myProfile.isClosed || viewerPct < completionRequired || !viewerHasPhoto) {
    return { allMatches: [], recommendedMatches: [], newMembers: [], recentlyActive: [], premiumMembers: [], nearYou: [] };
  }

  // Consolidate block list cleanly
  const excludeUsers = blocks.map(b =>
    b.userId.toString() === userId.toString() ? b.blockedUserId : b.userId
  );

  const mongoose = require('mongoose');
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const userExclusion = excludeUsers.length > 0
    ? { $ne: userObjectId, $nin: excludeUsers }
    : { $ne: userObjectId };

  const userCommunity = (myProfile?.personal?.community || userDoc?.community || '').trim();

  const baseQuery = {
    userId:   userExclusion,
    status:   'active',      // Only active profiles appear in matchmaking
    isClosed: { $ne: true }, // Exclude married/closed profiles
    isDeleted: false,
    'profileCompletion.percentage': { $gte: completionRequired },
    // A profile only goes live once it has at least one non-deleted photo
    photos: { $elemMatch: { isDeleted: { $ne: true } } }
  };

  // Community scope by the members' real accounts (not the typed profile text):
  // own community only, unless the plan includes other communities.
  // "My Community" / "Other Communities" pills: filtered here, not on the few
  // profiles already loaded in the app.
  const scope = ['my', 'other'].includes(filters.communityScope) ? filters.communityScope : 'all';
  const { condition: communityCondition, blocked: scopeBlocked } = await profileScopeCondition({
    user: userDoc,
    canSeeOtherCommunities: !!planFeatures?.crossCommunityVisibility,
    canSeeSiblingSubCommunities: !!planFeatures?.allSubCommunitiesAccess,
    scope
  });
  if (scopeBlocked) return { allMatches: [], recommendedMatches: [], newMembers: [], recentlyActive: [], premiumMembers: [], nearYou: [] };
  baseQuery.$and = [communityCondition];

  // ─── Apply opposite gender filter (Strictly Enforce) ────────────────────
  let myGender = null;
  if (myProfile?.personal?.gender) {
    myGender = myProfile.personal.gender.toLowerCase();
  } else if (userDoc?.gender) {
    myGender = userDoc.gender.toLowerCase();
  }

  if (myGender === 'male') {
    baseQuery['personal.gender'] = 'female';
  } else if (myGender === 'female') {
    baseQuery['personal.gender'] = 'male';
  }

  // ─── Feed filters on hidden details ──────────────────────────────────────
  const escapeRegex = (str) => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const exact = (v) => new RegExp('^' + escapeRegex(String(v).trim()) + '$', 'i');
  // Profiles store several spellings ("Single" from older forms, "Jain" diet, ...)
  const MARITAL_ALIASES = {
    'never married': /^(never married|single|unmarried)$/i,
    separated: /^(separated|awaiting divorce)$/i
  };
  const DIET_ALIASES = {
    vegetarian: /^(vegetarian|veg|pure veg|jain|vegan)$/i,
    'non-vegetarian': /^(non[- ]?vegetarian|non[- ]?veg)$/i
  };
  const aliasOrExact = (aliases, value) => aliases[String(value).trim().toLowerCase()] || exact(value);
  if (filters.maritalStatus && filters.maritalStatus !== 'All') baseQuery['personal.maritalStatus'] = aliasOrExact(MARITAL_ALIASES, filters.maritalStatus);
  if (filters.diet && filters.diet !== 'All') baseQuery['lifestyle.diet'] = aliasOrExact(DIET_ALIASES, filters.diet);
  if (String(filters.withPhoto) === '1') baseQuery.photos = { $elemMatch: { isDeleted: { $ne: true } } };
  if (String(filters.joined) === '1') baseQuery.createdAt = { $gte: new Date(Date.now() - 7 * 24 * 3600000) };
  // Verified = approved by the community head or Aadhaar verified (the account's badges)
  if (String(filters.verified) === '1') {
    const verifiedIds = await User.find({ $or: [{ verificationStatus: 'verified' }, { isAadharVerified: true }] }).distinct('_id');
    baseQuery.$and.push({ userId: { $in: verifiedIds } });
  }
  // Aadhaar verified only = the member confirmed their Aadhaar with the UIDAI OTP
  if (String(filters.aadhaar) === '1') {
    const aadhaarIds = await User.find({ isAadharVerified: true }).distinct('_id');
    baseQuery.$and.push({ userId: { $in: aadhaarIds } });
  }
  // Search box: location, gotra, profession, education; the name only where the
  // viewer may already see it (private profiles show the name, public ones don't).
  const q = String(filters.q || '').trim().slice(0, 60);
  if (q) {
    const re = new RegExp(escapeRegex(q), 'i');
    baseQuery.$and.push({ $or: [
      { 'location.city': re }, { 'location.state': re }, { 'personal.gotra': re },
      { 'education.profession': re }, { 'education.occupation': re }, { 'education.highestQualification': re },
      { 'personal.fullName': re, 'visibilitySettings.visibleOnlyAfterAccept': { $ne: false } }
    ] });
  }
  if (filters.disability === 'yes') baseQuery['personal.hasDisability'] = true;
  else if (filters.disability === 'no') baseQuery['personal.hasDisability'] = { $ne: true };
  if (filters.manglikStatus === 'manglik') {
    baseQuery['horoscope.manglik'] = /^(yes|manglik|anshik)$/i;
  }
  // Age range (other members' age is never sent, so it's filtered here via the DOB)
  const ageMin = Number(filters.ageMin);
  const ageMax = Number(filters.ageMax);
  if ((ageMin > 0 && ageMin < 120) || (ageMax > 0 && ageMax < 120)) {
    const today = new Date();
    const dobRange = {};
    if (ageMax > 0 && ageMax < 120) dobRange.$gt = new Date(today.getFullYear() - ageMax - 1, today.getMonth(), today.getDate());
    if (ageMin > 0 && ageMin < 120) dobRange.$lte = new Date(today.getFullYear() - ageMin, today.getMonth(), today.getDate());
    baseQuery['personal.dateOfBirth'] = dobRange;
  }
  const myCity = myProfile?.location?.city || userDoc?.city;
  if (String(filters.nearby) === '1' && myCity) baseQuery['location.city'] = exact(myCity);
  if (filters.subCommunity) {
    const subIds = await User.find({ subCommunity: exact(filters.subCommunity) }).distinct('_id');
    baseQuery.$and.push({ userId: { $in: subIds } });
  }

  // Filter sheet "Which members to see" — the same three choices as the profile
  // visibility screen: my sub-community, the other sub-communities of my community
  // (all or selected), other communities (all or selected). These only narrow what
  // the plan already allows (the community scope above still applies).
  const isOff = (v) => String(v) === '0';
  const listOf = (v) => String(v || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 50);
  const siblingList = listOf(filters.siblingSubs);
  const otherList = listOf(filters.otherCommunities);
  if (isOff(filters.showOwnSub) || isOff(filters.showSiblings) || isOff(filters.showOther) || siblingList.length || otherList.length) {
    const myCommunityUsers = await myCommunityUsersP;
    const mySub = String(userDoc?.subCommunity || '').trim();
    const ownIds = mySub
      ? await User.find({ _id: { $in: myCommunityUsers }, subCommunity: exact(mySub) }).distinct('_id')
      : myCommunityUsers;
    const allowed = [];
    if (!isOff(filters.showOwnSub)) allowed.push({ userId: { $in: ownIds } });
    if (!isOff(filters.showSiblings) && mySub) {
      const siblingQuery = { _id: { $in: myCommunityUsers, $nin: ownIds } };
      if (siblingList.length) siblingQuery.subCommunity = { $in: siblingList.map(exact) };
      allowed.push({ userId: { $in: await User.find(siblingQuery).distinct('_id') } });
    }
    if (!isOff(filters.showOther)) {
      if (otherList.length) {
        // Names as shown on the visibility screen ("Rajput", "Jain Samaj", ...)
        const Community = require('../../models/Community');
        const nameRes = otherList.map(n => new RegExp(`^${escapeRegex(n.replace(/\s+samaj$/i, ''))}(\\s+samaj)?$`, 'i'));
        const chosen = await Community.find({ name: { $in: nameRes } }).distinct('_id');
        const theirUsers = await User.find({
          $or: [{ communityId: { $in: chosen } }, { assignedCommunityIds: { $in: chosen } }],
          _id: { $nin: myCommunityUsers }
        }).distinct('_id');
        allowed.push({ userId: { $in: theirUsers } });
      } else {
        allowed.push({ userId: { $nin: myCommunityUsers } });
      }
    }
    if (!allowed.length) return { allMatches: [], recommendedMatches: [], newMembers: [], recentlyActive: [], premiumMembers: [], nearYou: [] };
    baseQuery.$and.push({ $or: allowed });
  }

  // Fetch a wider pool for each list, then drop profiles that break the user's
  // must-match partner preferences (age range, marital status) before trimming.
  const pool = limit * 4;
  const [everyMatch, candidatePool, newMembers, premiumMembers, nearYou] = await Promise.all([
    // Every match, for the app's feed and its profile count (safety cap 500)
    MatrimonialProfile.find(baseQuery).sort({ createdAt: -1 }).limit(500).populate('userId', 'name avatar subCommunity verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true }),

    // Candidates for "Recommended Matches": ranked by partner-preference match below
    MatrimonialProfile.find(baseQuery).sort({ lastActiveAt: -1 }).limit(200).populate('userId', 'name avatar subCommunity verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true }),

    // New Members
    MatrimonialProfile.find(baseQuery).sort({ createdAt: -1 }).limit(pool).populate('userId', 'name avatar subCommunity verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true }),

    // Verified Members first
    MatrimonialProfile.find({ ...baseQuery, verificationStatus: 'verified' })
      .sort({ createdAt: -1 }).limit(pool).populate('userId', 'name avatar subCommunity verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true }),

    // Near You (same city or state)
    MatrimonialProfile.find({
      ...baseQuery,
      $and: [
        ...baseQuery.$and,
        { $or: [
          { 'location.city':  myProfile?.location?.city  || '__none__' },
          { 'location.state': myProfile?.location?.state || '__none__' }
        ] }
      ]
    }).sort({ createdAt: -1 }).limit(pool).populate('userId', 'name avatar subCommunity verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true })
  ]);

  // Recently Active = the same query and order as the candidates above, so it is
  // taken from them instead of being fetched a second time.
  const recentlyActive = candidatePool.slice(0, pool);

  const fits = (list) => (myProfile ? list.filter(p => passesHardPreferences(myProfile, p)) : list).slice(0, limit);

  // Recommended Matches: only profiles that fit the must-match preferences,
  // ranked by how many of the user's partner preferences they satisfy.
  const scored = await Promise.all(
    candidatePool
      .filter(p => !myProfile || passesHardPreferences(myProfile, p))
      .map(async (profile) => {
        const result = myProfile
          ? await calculateMatchPercentage(myProfile, profile, matchWeights)
          : { matchPercentage: 0, matchedCriteria: [] };
        return { profile, result };
      })
  );
  scored.sort((a, b) => (b.result.matchPercentage - a.result.matchPercentage)
    || (new Date(b.profile.lastActiveAt || 0) - new Date(a.profile.lastActiveAt || 0)));
  // Premium badge: which shown profiles have an active matrimonial plan. The plan's
  // name is not sent: other members must not see which package someone bought. Kept separate from
  // `membershipTier`, which the app uses to lock profiles by plan rank.
  const shownUserIds = [...everyMatch, ...candidatePool, ...newMembers, ...recentlyActive, ...premiumMembers, ...nearYou]
    .map(p => p.userId?._id || p.userId)
    .filter(Boolean);
  const activeSubs = shownUserIds.length
    ? await UserSubscription.find({
        userId: { $in: shownUserIds },
        planType: { $ne: 'app' },
        status: { $in: ['active', 'grace', 'cancelled'] },
        endDate: { $gte: new Date() }
      }).select('userId').lean()
    : [];
  const premiumUsers = new Set(activeSubs.map(s => String(s.userId)));
  // Same community by account, so the app's "My Community" / "Other Communities"
  // pills don't depend on the community name typed on the profile.
  const ownCommunityUsers = new Set((await myCommunityUsersP).map(String));
  const withTier = (profile, built) => {
    const ownerId = String(profile.userId?._id || profile.userId);
    return { ...built, isPremium: premiumUsers.has(ownerId), fromMyCommunity: ownCommunityUsers.has(ownerId) };
  };
  // Privacy: full profile only for members already connected (accepted interest);
  // everyone else gets the restricted view (blurred photo for private profiles).
  const lists = {
    allMatches: myProfile ? everyMatch.filter(p => passesHardPreferences(myProfile, p)) : everyMatch,
    newMembers: fits(newMembers), recentlyActive: fits(recentlyActive),
    premiumMembers: fits(premiumMembers), nearYou: fits(nearYou)
  };
  const top = scored.slice(0, limit);
  const shown = [...top.map(s => s.profile), ...Object.values(lists).flat()];
  const connected = await connectedUserIds(userId, shown.map(p => p.userId?._id || p.userId));
  const isConnectedTo = (p) => connected.has(String(p.userId?._id || p.userId));
  // Without the plan's photo access, public profiles' photos are blurred too
  const canViewPhotos = !!planFeatures?.viewProfilePhotos;
  // A new blurred copy (made once per photo on Cloudinary) may hold the list up for at
  // most 2.5 s; a copy still being made then shows no photo this time, never the clear one.
  await ensureBlurredPhotos(shown.filter(p => !isConnectedTo(p)), { includePublic: !canViewPhotos, waitMs: 2500 });
  const build = (p) => withTier(p, buildProfileForViewer(p, { isConnected: isConnectedTo(p), canViewPhotos }));

  // Gold badge first, then visible names A-Z within each tier. Hidden names stay last in their tier.
  const byPremiumThenName = (a, b) => {
    const tier = Number(Boolean(b.isPremium)) - Number(Boolean(a.isPremium));
    if (tier) return tier;
    const x = String(a.personal?.fullName || '').trim();
    const y = String(b.personal?.fullName || '').trim();
    if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
    return x.localeCompare(y, 'en', { sensitivity: 'base' });
  };

  return {
    allMatches:     lists.allMatches.map(build).sort(byPremiumThenName),
    recommendedMatches: top.map(({ profile, result }) => ({ ...build(profile), ...result })),
    newMembers:     lists.newMembers.map(build),
    recentlyActive: lists.recentlyActive.map(build),
    premiumMembers: lists.premiumMembers.map(build),
    nearYou:        lists.nearYou.map(build)
  };
};
