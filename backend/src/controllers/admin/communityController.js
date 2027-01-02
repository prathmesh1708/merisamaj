const mongoose = require('mongoose');
const Community = require('../../models/Community');
const User = require('../../models/User');
const { notifyHeadAssigned } = require('../../services/notificationService');
const { resolveAvatarUpload } = require('../../utils/avatarUploadHelper');
const { invalidateEffectiveCache } = require('../../services/modulePermissionService');

const COMMUNITY_MODULE_SETTING_KEYS = [
  'socialFeedEnabled', 'eventEnabled', 'donationEnabled', 'invitationEnabled',
  'directoryEnabled', 'matrimonialEnabled', 'successStoriesEnabled', 'obituaryEnabled',
  'dharmashalaEnabled', 'chatEnabled', 'fundEnabled', 'votingEnabled', 'censusEnabled',
  'leadershipEnabled', 'familyEnabled', 'referralEnabled', 'memberDirectoryEnabled',
  'homeTodayUpdatesEnabled', 'homeUpcomingEventsEnabled', 'homeCommunityFeedEnabled'
];

// ─────────────────────────────────────────────
// Normalize a create/update payload's subCommunities into the sub-document shape.
// Accepts plain strings (from the tag-editor UI) or already-shaped {name, isActive}
// objects. When `existing` (the community's current subCommunities) is passed, an
// entry whose name matches an existing one (case-insensitive) keeps that entry's
// isActive flag and _id instead of resetting it — so editing the tag list doesn't
// silently re-activate something the admin had deactivated from the drill-down view.
// ─────────────────────────────────────────────
// `renames` (optional array) collects { from, to } for existing entries whose name changed
const sanitizeSubCommunitiesInput = (subCommunities, existing = [], renames = null) => {
  if (!Array.isArray(subCommunities)) return [];
  // Match an existing sub-community by its id first (the Edit form sends ids, so a
  // renamed entry stays the same sub-community with its locations, plan and modules),
  // then by name (older clients send names only).
  const existingById = new Map((existing || []).filter(s => s && s._id).map(s => [String(s._id), s]));

  const existingByName = new Map(
    (existing || [])
      .filter(s => s && s.name)
      .map(s => [String(s.name).trim().toLowerCase(), s])
  );

  const seen = new Set();
  const result = [];
  for (const raw of subCommunities) {
    const name = typeof raw === 'string' ? raw.trim() : String(raw?.name || '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const rawId = raw && typeof raw === 'object' && raw._id ? String(raw._id) : null;
    const match = (rawId && existingById.get(rawId)) || existingByName.get(key);
    if (match && renames && String(match.name).trim() !== name) renames.push({ from: String(match.name).trim(), to: name });
    result.push({
      _id: match?._id || new mongoose.Types.ObjectId(),
      name,
      isActive: match ? match.isActive !== false : (typeof raw === 'object' && raw.isActive !== undefined ? Boolean(raw.isActive) : true),
      ...(match?.planId ? { planId: match.planId, planAssignedAt: match.planAssignedAt } : {}),
      ...(match?.cityIds ? { cityIds: match.cityIds } : {}),
      ...(match?.inactiveCityIds ? { inactiveCityIds: match.inactiveCityIds } : {}),
      ...(match?.settings ? { settings: match.settings } : (raw?.settings ? { settings: raw.settings } : {}))
    });
  }
  return result;
};

// ─────────────────────────────────────────────
// @desc    Get all communities
// @route   GET /api/v1/admin/communities
// @access  Admin
// ─────────────────────────────────────────────
const activeLocationCount = community =>
  [...locationCityMap(community, '').values()].filter(city => city.isActive).length;

exports.getCommunities = async (req, res) => {
  try {
    const communities = await Community.find({})
      .populate('headId', 'name email phone avatar')
      .populate('createdBy', 'name')
      .populate('cityIds', 'name isActive')
      .sort({ createdAt: -1 });

    // Attach detailed stats for each community
    const communitiesWithStats = await Promise.all(
      communities.map(async (comm) => {
        const [
          memberCount,
          communityHeadsCount,
          localHeadsCount,
          subLocalHeadsCount
        ] = await Promise.all([
          User.countDocuments({
            communityId: comm._id,
            ...PEOPLE_FILTERS.users,
            accountStatus: { $ne: 'deleted' },
          }),
          User.countDocuments({
            communityId: comm._id,
            role: 'head',
            accountStatus: { $ne: 'deleted' },
          }),
          // 'local_head' / 'sub_local_head' / 'volunteer' / 'coordinator' are never
          // actual `role` values (role is one of user/admin/head/sub_head/admin_sub_head) —
          // these used to always match everyone-or-no-one. Local/Sub-Community Heads are
          // distinguished by `accountType`, not `role`.
          User.countDocuments({
            communityId: comm._id,
            role: 'sub_head',
            accountType: 'local_head',
            accountStatus: { $ne: 'deleted' },
          }),
          User.countDocuments({
            communityId: comm._id,
            role: 'sub_head',
            accountType: { $in: ['community_sub_head', 'local_sub_head'] },
            accountStatus: { $ne: 'deleted' },
          })
        ]);

        const activeLocationsCount = activeLocationCount(comm);

        return {
          ...comm.toObject({ depopulate: true }),
          headId: comm.headId,
          createdBy: comm.createdBy,
          memberCount: memberCount || 0,
          totalUsers: memberCount || 0,
          subCommunitiesCount: comm.subCommunities?.length || 0,
          totalSubCommunities: comm.subCommunities?.length || 0,
          communityHeadsCount: communityHeadsCount,
          totalCommunityHeads: communityHeadsCount,
          localHeadsCount: localHeadsCount || 0,
          subLocalHeadsCount: subLocalHeadsCount || 0,
          activeLocationsCount: activeLocationsCount,
          locationsCount: activeLocationsCount,
        };
      })
    );

    res.json({ success: true, data: communitiesWithStats });
  } catch (error) {
    console.error('getCommunities error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Get single community
// @route   GET /api/v1/admin/communities/:id
// @access  Admin
// ─────────────────────────────────────────────
exports.getCommunityById = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id)
      .populate('headId', 'name email phone avatar')
      .populate('createdBy', 'name');

    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const memberCount = await User.countDocuments({
      communityId: community._id,
      role: 'user',
      accountStatus: { $ne: 'deleted' },
    });

    res.json({ success: true, data: { ...community.toObject(), memberCount } });
  } catch (error) {
    console.error('getCommunityById error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Create a new community
// @route   POST /api/v1/admin/communities
// @access  Admin
// ─────────────────────────────────────────────
exports.createCommunity = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { name, description, logoUrl, bannerUrl, settings, city, cityIds, subCommunities, status, headName, headEmail, headPhone, headPassword, headId } = req.body;

    if (!name || !name.trim()) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ status: 'error', message: 'Community name is required' });
    }

    // Check duplicate name
    const exists = await Community.findOne({ name: name.trim() }).session(session);
    if (exists) {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ status: 'error', message: 'A community with this name already exists' });
    }

    let headUser = null;
    if (headEmail || headPhone || headName) {
      // Validate head details
      if (!headName || !headName.trim()) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ status: 'error', message: 'Head Full Name is required' });
      }
      if (!headEmail || !headEmail.trim()) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ status: 'error', message: 'Head Email Address is required' });
      }
      if (!headPhone || !headPhone.trim()) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ status: 'error', message: 'Head Mobile Number is required' });
      }
      if (!headPassword || !headPassword.trim()) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ status: 'error', message: 'Head Password is required' });
      }

      // Check email and phone uniqueness
      const emailExists = await User.findOne({ email: headEmail.trim().toLowerCase() }).session(session);
      if (emailExists) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ status: 'error', message: 'A user with this email already exists' });
      }

      const phoneExists = await User.findOne({ phone: headPhone.trim() }).session(session);
      if (phoneExists) {
        await session.abortTransaction();
        session.endSession();
        return res.status(400).json({ status: 'error', message: 'A user with this mobile number already exists' });
      }
    }

    const communityId = new mongoose.Types.ObjectId();
    const isActVal = status !== undefined ? status === 'Active' : true;
    const sanitizedSubCommunities = sanitizeSubCommunitiesInput(subCommunities);

    // Create Community
    const community = new Community({
      _id: communityId,
      name: name.trim(),
      description,
      logoUrl,
      bannerUrl: bannerUrl || '',
      city: city ? city.trim() : '',
      cityIds: Array.isArray(cityIds) ? cityIds : [],
      subCommunities: sanitizedSubCommunities,
      settings,
      createdBy: req.user._id,
      isActive: isActVal,
    });

    if (headId) {
      // Assign existing selected head
      const existingHead = await User.findById(headId).session(session);
      if (existingHead) {
        community.headId = existingHead._id;
        if (!Array.isArray(existingHead.assignedCommunityIds)) {
          existingHead.assignedCommunityIds = [];
        }
        if (!existingHead.assignedCommunityIds.some(id => String(id) === String(communityId))) {
          existingHead.assignedCommunityIds.push(communityId);
        }
        existingHead.communityId = communityId;
        existingHead.assignedCommunityId = communityId;
        await existingHead.save({ session });
      }
    } else if (headEmail) {
      // Create Community Head User
      headUser = new User({
        name: headName.trim(),
        email: headEmail.trim().toLowerCase(),
        phone: headPhone.trim(),
        password: headPassword, // mongoose model pre-save hook handles hashing
        role: 'head',
        communityId: communityId,
        assignedCommunityId: communityId,
        assignedCommunityIds: [communityId],
        city: city || '',
        accountStatus: 'active',
        verificationStatus: 'verified',
        isVerified: true
      });
      await headUser.save({ session });
      
      community.headId = headUser._id;
    }

    await community.save({ session });

    // --- AUTO-CREATE DEFAULT ANNOUNCEMENT CHANNEL ---
    const AnnouncementChannel = require('../../models/AnnouncementChannel');
    const Conversation = require('../../models/Conversation');

    // Create the conversation first
    const defaultConv = new Conversation({
      participants: [req.user._id],
      type: 'community',
      createdBy: req.user._id
    });
    await defaultConv.save({ session });

    // Create the default announcement channel
    const defaultChannel = new AnnouncementChannel({
      communityId: communityId,
      name: 'Community Announcements',
      description: `Official broadcast channel for ${name.trim()}`,
      whoCanPost: 'head_only',
      whoCanView: 'everyone',
      creator: req.user._id,
      conversationId: defaultConv._id,
      isDefault: true
    });
    await defaultChannel.save({ session });

    // Link conversation referenceId back to channel
    defaultConv.referenceId = defaultChannel._id;
    await defaultConv.save({ session });
    // -------------------------------------------------

    await session.commitTransaction();
    session.endSession();

    // Populate headId for response if head was created
    const finalCommunity = await Community.findById(communityId)
      .populate('headId', 'name email phone avatar')
      .populate('createdBy', 'name');

    res.status(201).json({ success: true, data: finalCommunity });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('createCommunity error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Update community info / settings
// @route   PUT /api/v1/admin/communities/:id
// @access  Admin
// ─────────────────────────────────────────────
exports.updateCommunity = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { name, description, logoUrl, bannerUrl, isActive, settings, city, cityIds, subCommunities, headId } = req.body;

    let subCommunityRenames = [];
    const community = await Community.findById(req.params.id).session(session);
    if (!community) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    if (name !== undefined) community.name = name.trim();
    if (description !== undefined) community.description = description;
    if (logoUrl !== undefined) community.logoUrl = logoUrl;
    if (bannerUrl !== undefined) community.bannerUrl = bannerUrl;
    if (city !== undefined) community.city = city.trim();
    if (cityIds !== undefined && Array.isArray(cityIds)) community.cityIds = cityIds;
    if (subCommunities !== undefined && Array.isArray(subCommunities)) {
      subCommunityRenames = [];
      community.subCommunities = sanitizeSubCommunitiesInput(subCommunities, community.subCommunities, subCommunityRenames);
    }
    if (isActive !== undefined) community.isActive = isActive;
    if (settings && typeof settings === 'object') {
      community.settings = { ...community.settings.toObject(), ...settings };
    }

    // Check if head assignment is changing
    if (headId !== undefined && String(headId) !== String(community.headId || '')) {
      const oldHeadId = community.headId;

      if (headId) {
        // Validate new head user
        const newHeadUser = await User.findById(headId).session(session);
        if (!newHeadUser) {
          await session.abortTransaction();
          session.endSession();
          return res.status(404).json({ status: 'error', message: 'New Head User not found' });
        }
        if (!['head', 'admin'].includes(newHeadUser.role)) {
          await session.abortTransaction();
          session.endSession();
          return res.status(400).json({ status: 'error', message: 'New Head User must have head or admin role' });
        }

        // STEP 1: Remove new head from any previous community they were head of
        await Community.updateMany(
          { headId: headId },
          { $set: { headId: null } },
          { session }
        );

        // STEP 2: Assign new head to this community
        community.headId = headId;

        // STEP 3: Update new head user's community IDs
        newHeadUser.communityId = community._id;
        newHeadUser.assignedCommunityId = community._id;
        if (!Array.isArray(newHeadUser.assignedCommunityIds)) {
          newHeadUser.assignedCommunityIds = [];
        }
        if (!newHeadUser.assignedCommunityIds.some(id => String(id) === String(community._id))) {
          newHeadUser.assignedCommunityIds.push(community._id);
        }
        await newHeadUser.save({ session });
      } else {
        // Clearing the head
        community.headId = null;
      }

      // STEP 4: Remove old head's assignedCommunityId link
      if (oldHeadId) {
        const oldHeadUser = await User.findById(oldHeadId).session(session);
        if (oldHeadUser) {
          if (String(oldHeadUser.assignedCommunityId) === String(community._id)) {
            oldHeadUser.assignedCommunityId = null;
          }
          if (Array.isArray(oldHeadUser.assignedCommunityIds)) {
            oldHeadUser.assignedCommunityIds = oldHeadUser.assignedCommunityIds.filter(id => String(id) !== String(community._id));
          }
          await oldHeadUser.save({ session });
        }
      }
    }

    await community.save({ session });
    await session.commitTransaction();
    session.endSession();

    // Sub-communities renamed in the Edit form: move members, Heads and content to the new name
    if (subCommunityRenames.length) {
      const { cascadeSubCommunityRename } = require('../../services/subCommunityRenameService');
      for (const r of subCommunityRenames) {
        await cascadeSubCommunityRename(community._id, r.from, r.to).catch(err => console.error('sub-community rename cascade failed:', err.message));
      }
    }

    const finalCommunity = await Community.findById(req.params.id)
      .populate('headId', 'name email phone avatar')
      .populate('createdBy', 'name');

    res.json({ success: true, data: finalCommunity });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('updateCommunity error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Assign Head to Community — ATOMIC OPERATION
//
// This performs 3 synchronized updates in a MongoDB transaction:
//   1. Remove headId from any previous community this user was head of
//   2. Set headId on the target community
//   3. Update the user's communityId to the target community
//
// @route   PUT /api/v1/admin/communities/:id/assign-head
// @body    { userId: String }
// @access  Admin
// ─────────────────────────────────────────────
exports.assignHead = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { userId } = req.body;
    const communityId = req.params.id;

    if (!userId) {
      await session.abortTransaction();
      return res.status(400).json({ status: 'error', message: 'userId is required' });
    }

    // Verify community exists
    const community = await Community.findById(communityId).session(session);
    if (!community) {
      await session.abortTransaction();
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    // Verify user exists and has head/admin role
    const headUser = await User.findById(userId).session(session);
    if (!headUser) {
      await session.abortTransaction();
      return res.status(404).json({ status: 'error', message: 'User not found' });
    }
    if (!['head', 'admin'].includes(headUser.role)) {
      await session.abortTransaction();
      return res
        .status(400)
        .json({ status: 'error', message: 'User must have head or admin role to be assigned as community head' });
    }

    // STEP 1: Remove this user as head from any previously assigned community
    await Community.updateMany(
      { headId: userId },
      { $set: { headId: null } },
      { session }
    );

    // STEP 2: Assign this user as head of the target community
    community.headId = userId;
    await community.save({ session });

    // STEP 3: Update the user's communityId and assignedCommunityIds
    await User.findByIdAndUpdate(
      userId,
      { 
        $set: { communityId: communityId, assignedCommunityId: communityId },
        $addToSet: { assignedCommunityIds: communityId }
      },
      { session }
    );

    await session.commitTransaction();

    const updated = await Community.findById(communityId).populate('headId', 'name email phone avatar');

    // ── Notification: notify assigned user ────────────────────────────────────────
    try {
      notifyHeadAssigned(userId, updated?.name || community.name);
    } catch (notifErr) {
      console.warn('[Notify] assignHead head_assigned failed:', notifErr.message);
    }

    res.json({
      success: true,
      message: 'Head assigned successfully',
      data: updated,
    });
  } catch (error) {
    await session.abortTransaction();
    console.error('assignHead error:', error);
    res.status(500).json({ status: 'error', message: 'Server error — transaction rolled back' });
  } finally {
    session.endSession();
  }
};

// ─────────────────────────────────────────────
// @desc    Remove Head from Community (unassign)
// @route   DELETE /api/v1/admin/communities/:id/assign-head
// @access  Admin
// ─────────────────────────────────────────────
exports.removeHead = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const communityId = req.params.id;

    const community = await Community.findById(communityId).session(session);
    if (!community) {
      await session.abortTransaction();
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const previousHeadId = community.headId;
    community.headId = null;
    await community.save({ session });

    // Optionally clear the user's assignedCommunityId and pull from assignedCommunityIds
    if (previousHeadId) {
      await User.findByIdAndUpdate(
        previousHeadId,
        { 
          $set: { assignedCommunityId: null },
          $pull: { assignedCommunityIds: communityId }
        },
        { session }
      );
    }

    await session.commitTransaction();
    res.json({ success: true, message: 'Head removed from community' });
  } catch (error) {
    await session.abortTransaction();
    console.error('removeHead error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  } finally {
    session.endSession();
  }
};

// ─────────────────────────────────────────────
// @desc    Toggle active/inactive status of a community
// @route   PATCH /api/v1/admin/communities/:id/toggle-status
// @access  Admin
// ─────────────────────────────────────────────
exports.toggleCommunityStatus = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    community.isActive = !community.isActive;
    await community.save();

    res.json({
      success: true,
      message: `Community "${community.name}" ${community.isActive ? 'activated' : 'deactivated'} successfully.`,
      data: community,
    });
  } catch (error) {
    console.error('toggleCommunityStatus error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Delete a community (permanently or soft delete)
// @route   DELETE /api/v1/admin/communities/:id
// @access  Admin
// ─────────────────────────────────────────────
exports.deleteCommunity = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const community = await Community.findById(req.params.id).session(session);
    if (!community) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const isSoftDeactivate = req.query.action === 'deactivate';

    if (isSoftDeactivate) {
      community.isActive = false;
      await community.save({ session });
      await session.commitTransaction();
      session.endSession();
      return res.json({
        success: true,
        message: 'Community deactivated successfully.',
        data: community,
      });
    }

    // Permanent deletion (see services/communityDeletionService for the rules):
    // 1. Members leave the community and are logged out; heads lose it (deactivated
    //    when it was their only community). 2. The community record goes.
    const { endCommunityMemberships, deleteCommunityContent } = require('../../services/communityDeletionService');
    const people = await endCommunityMemberships(community._id, session);
    await Community.findByIdAndDelete(req.params.id).session(session);

    await session.commitTransaction();
    session.endSession();

    // 3. Its content (posts, events, groups, family trees, home content, ...) is
    //    deleted after the commit; money and audit records are kept.
    const content = await deleteCommunityContent(community._id);
    console.log(`[deleteCommunity] "${community.name}" deleted by ${req.user?._id}:`, JSON.stringify({ ...people, content }));

    res.json({
      success: true,
      message: `Community "${community.name}" deleted permanently. ${people.membersRemoved} member(s) were logged out and will choose a new community when they log in again.`,
      data: { ...people, content }
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('deleteCommunity error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Get one community's sub-communities with REAL member/location stats
//          — computed live from User documents, not stored on the Community.
// @route   GET /api/v1/admin/communities/:id/sub-communities
// @access  Admin
// ─────────────────────────────────────────────
exports.getSubCommunityStats = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id).populate('cityIds', 'name isActive').lean();
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const subCommunities = Array.isArray(community.subCommunities) ? community.subCommunities : [];

    // One aggregation for the whole community: group active (non-deleted) members
    // by their subCommunity string, counting members and distinct cities.
    const stats = await User.aggregate([
      {
        $match: {
          communityId: community._id,
          role: 'user',
          accountStatus: { $ne: 'deleted' },
          subCommunity: { $exists: true, $ne: '' }
        }
      },
      {
        $group: {
          _id: { $toLower: { $trim: { input: '$subCommunity' } } },
          memberCount: { $sum: 1 },
          cities: { $addToSet: { $toLower: { $trim: { input: { $ifNull: ['$city', ''] } } } } }
        }
      }
    ]);

    const statsByName = new Map(
      stats.map(s => [s._id, {
        memberCount: s.memberCount,
        locationCount: s.cities.filter(Boolean).length
      }])
    );

    // Real Community Heads & Sub-Community Heads tagged to a sub-community, for the
    // "Total Groups" Group N cards — replaces the previous hardcoded 1/2/0/0 mock.
    const groupableLeaders = await User.find({
      communityId: community._id,
      accountStatus: { $ne: 'deleted' },
      $or: [
        { role: 'head' },
        { role: 'sub_head', accountType: 'community_sub_head' }
      ]
    })
      .select('name phone email avatar accountStatus plainPassword headPermissions subCommunity group groupVisibleOnHome role accountType parentHeadId')
      .lean();

    // Older head-created sub-heads may not have a subCommunity value stored.
    // Their parent head still identifies the correct sub-community.
    const communityHeadsById = new Map(
      groupableLeaders
        .filter(u => u.role === 'head')
        .map(u => [String(u._id), u])
    );

    const groupSortValue = (label) => {
      const match = /(\d+)/.exec(label || '');
      return match ? parseInt(match[1], 10) : 0;
    };
    const groupColorClasses = ['grp-header-blue', 'grp-header-pink', 'grp-header-green', 'grp-header-yellow'];

    const enriched = subCommunities.map(sub => {
      const key = String(sub.name || '').trim().toLowerCase();
      const found = statsByName.get(key);

      // When a community has only one sub-community, there's nothing to disambiguate —
      // every Head/Sub-Community-Head in the community belongs here, even ones created
      // (e.g. via the top-level "Appoint Community Head" wizard) without a subCommunity
      // tag, or tagged to some other string. With multiple sub-communities, keep strict
      // tag matching so heads land under the right one.
      const leadersForSub = subCommunities.length <= 1
        ? groupableLeaders
        : groupableLeaders.filter(u => {
          const ownSubCommunity = String(u.subCommunity || '').trim().toLowerCase();
          if (ownSubCommunity) return ownSubCommunity === key;
          if (u.role !== 'sub_head' || !u.parentHeadId) return false;
          const parentHead = communityHeadsById.get(String(u.parentHeadId));
          return String(parentHead?.subCommunity || '').trim().toLowerCase() === key;
        });
      const groupLabels = Array.from(new Set(leadersForSub.map(u => u.group || 'Group 1')))
        .sort((a, b) => groupSortValue(a) - groupSortValue(b));

      const groups = groupLabels.map((label, idx) => {
        const groupLeaders = leadersForSub.filter(u => (u.group || 'Group 1') === label);
        const heads = groupLeaders.filter(u => u.role === 'head');
        const subHeads = groupLeaders.filter(u => u.accountType === 'community_sub_head');
        // The group's own Head is the authoritative source for visibility; default true.
        const isVisibleOnHome = heads[0]?.groupVisibleOnHome !== false;
        return {
          id: `g-${idx + 1}`,
          name: label,
          colorClass: groupColorClasses[idx % groupColorClasses.length],
          heads: heads.length,
          subHeads: subHeads.length,
          isVisibleOnHome,
          leaderList: [
            ...heads.map(h => ({ ...h, accountType: 'community_head' })),
            ...subHeads.map(sh => ({ ...sh, accountType: 'community_sub_head' }))
          ]
        };
      });

      return {
        _id: sub._id,
        name: sub.name,
        isActive: sub.isActive !== false,
        settings: sub.settings || {},
        createdAt: sub.createdAt || null,
        memberCount: found?.memberCount || 0,
        locationCount: found?.locationCount || 0,
        groups
      };
    });

    const [
      totalUsersCount,
      communityHeadsCount,
      localHeadsCount,
      subLocalHeadsCount
    ] = await Promise.all([
      User.countDocuments({
        communityId: community._id,
        ...PEOPLE_FILTERS.users,
        accountStatus: { $ne: 'deleted' },
      }),
      User.countDocuments({
        communityId: community._id,
        role: 'head',
        accountStatus: { $ne: 'deleted' },
      }),
      // 'local_head' / 'sub_local_head' / 'volunteer' / 'coordinator' are never actual
      // `role` values — Local/Sub-Community Heads are distinguished by `accountType`.
      User.countDocuments({
        communityId: community._id,
        role: 'sub_head',
        accountType: 'local_head',
        accountStatus: { $ne: 'deleted' },
      }),
      User.countDocuments({
        communityId: community._id,
        role: 'sub_head',
        accountType: { $in: ['community_sub_head', 'local_sub_head'] },
        accountStatus: { $ne: 'deleted' },
      })
    ]);

    const activeLocationsCount = activeLocationCount(community);

    res.json({
      success: true,
      data: {
        community: {
          _id: community._id,
          name: community.name,
          slug: community.slug,
          logoUrl: community.logoUrl,
          settings: community.settings || {},
          isActive: community.isActive !== false && community.status !== 'Inactive',
          createdAt: community.createdAt,
          activeLocationsCount: activeLocationsCount,
          communityHeadsCount: communityHeadsCount,
          localHeadsCount: localHeadsCount || 0,
          subLocalHeadsCount: subLocalHeadsCount || 0,
          totalUsersCount: totalUsersCount || 0,
        },
        subCommunities: enriched
      }
    });
  } catch (error) {
    console.error('getSubCommunityStats error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    People behind the community's stat cards (same filters as the counts in
//          getSubCommunityStats), so the admin can click a number and see who it is.
// @route   GET /api/v1/admin/communities/:id/people?type=community_heads|local_heads|sub_heads|users&q=
// @access  Admin
// ─────────────────────────────────────────────
const PEOPLE_FILTERS = {
  community_heads: { role: 'head' },
  local_heads: { role: 'sub_head', accountType: 'local_head' },
  sub_heads: { role: 'sub_head', accountType: { $in: ['community_sub_head', 'local_sub_head'] } },
  users: { role: 'user' }
};
const PEOPLE_LIMIT = 300;

exports.getCommunityPeople = async (req, res) => {
  try {
    const { id } = req.params;
    const type = String(req.query.type || '');
    if (!PEOPLE_FILTERS[type]) {
      return res.status(400).json({ status: 'error', message: 'Unknown list type' });
    }
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ status: 'error', message: 'Invalid community id' });
    }

    const filter = { communityId: id, accountStatus: { $ne: 'deleted' }, ...PEOPLE_FILTERS[type] };
    const q = String(req.query.q || '').trim().slice(0, 60);
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: regex }, { phone: regex }, { email: regex }, { city: regex }, { subCommunity: regex }];
    }

    const [total, people] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .select('name phone email avatar city subCommunity group role accountType designation accountStatus memberId createdAt')
        .sort({ name: 1 })
        .limit(PEOPLE_LIMIT)
        .lean()
    ]);

    res.json({ status: 'success', data: { total, limit: PEOPLE_LIMIT, people } });
  } catch (error) {
    console.error('getCommunityPeople error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to load the list' });
  }
};

// ─────────────────────────────────────────────
// @desc    Toggle a single sub-community's active/inactive flag
// @route   PATCH /api/v1/admin/communities/:id/sub-communities/:subId/toggle
// @access  Admin
// ─────────────────────────────────────────────
exports.toggleSubCommunityStatus = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const sub = community.subCommunities.find(s => String(s._id) === req.params.subId);
    if (!sub) {
      return res.status(404).json({ status: 'error', message: 'Sub-community not found' });
    }

    sub.isActive = !sub.isActive;
    await community.save();

    res.json({
      success: true,
      message: `"${sub.name}" ${sub.isActive ? 'activated' : 'deactivated'} successfully.`,
      data: { _id: sub._id, name: sub.name, isActive: sub.isActive }
    });
  } catch (error) {
    console.error('toggleSubCommunityStatus error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Rename a single sub-community
// @route   PATCH /api/v1/admin/communities/:id/sub-communities/:subId
// @access  Admin
// ─────────────────────────────────────────────
exports.updateSubCommunityModules = async (req, res) => {
  try {
    const { settings } = req.body || {};
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
      return res.status(400).json({ status: 'error', message: 'A module settings object is required.' });
    }

    const community = await Community.findById(req.params.id);
    if (!community) return res.status(404).json({ status: 'error', message: 'Community not found.' });
    const sub = community.subCommunities.id(req.params.subId);
    if (!sub) return res.status(404).json({ status: 'error', message: 'Sub-community not found.' });

    const nextSettings = { ...(sub.settings?.toObject?.() || sub.settings || {}) };
    for (const [key, value] of Object.entries(settings)) {
      if (!COMMUNITY_MODULE_SETTING_KEYS.includes(key)) continue;
      if (value === null) delete nextSettings[key];
      else if (typeof value === 'boolean') nextSettings[key] = value;
      else return res.status(400).json({ status: 'error', message: `Invalid value for ${key}.` });
    }

    sub.settings = nextSettings;
    community.markModified('subCommunities');
    await community.save();
    return res.json({
      success: true,
      message: `Module access updated for ${sub.name}.`,
      data: { subCommunityId: sub._id, subCommunity: sub.name, settings: sub.settings, communitySettings: community.settings }
    });
  } catch (error) {
    console.error('updateSubCommunityModules error:', error);
    return res.status(500).json({ status: 'error', message: 'Failed to update sub-community modules.' });
  }
};

exports.renameSubCommunity = async (req, res) => {
  try {
    const { name } = req.body;
    const trimmed = String(name || '').trim();
    if (!trimmed) {
      return res.status(400).json({ status: 'error', message: 'Name is required' });
    }

    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const sub = community.subCommunities.find(s => String(s._id) === req.params.subId);
    if (!sub) {
      return res.status(404).json({ status: 'error', message: 'Sub-community not found' });
    }

    const duplicate = community.subCommunities.some(
      s => String(s._id) !== req.params.subId && s.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (duplicate) {
      return res.status(400).json({ status: 'error', message: 'A sub-community with this name already exists.' });
    }

    const oldName = sub.name;
    sub.name = trimmed;
    await community.save();

    // Members, Heads and app content store the sub-community by name: rename it there
    // too, or they stay on the old name and the renamed one looks new and empty.
    const { cascadeSubCommunityRename } = require('../../services/subCommunityRenameService');
    const moved = await cascadeSubCommunityRename(community._id, oldName, trimmed);

    res.json({
      success: true,
      message: `Sub-community renamed successfully. ${moved.users} member/leader account(s) moved to the new name.`,
      data: { _id: sub._id, name: sub.name, isActive: sub.isActive, moved }
    });
  } catch (error) {
    console.error('renameSubCommunity error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Add a single sub-community to a community
// @route   POST /api/v1/admin/communities/:id/sub-communities
// @access  Admin
// ─────────────────────────────────────────────
exports.addSubCommunity = async (req, res) => {
  try {
    const { name } = req.body;
    const trimmed = String(name || '').trim();
    if (!trimmed) {
      return res.status(400).json({ status: 'error', message: 'Name is required' });
    }

    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const duplicate = community.subCommunities.some(s => s.name.toLowerCase() === trimmed.toLowerCase());
    if (duplicate) {
      return res.status(400).json({ status: 'error', message: 'A sub-community with this name already exists.' });
    }

    community.subCommunities.push({ name: trimmed, isActive: true });
    await community.save();

    const added = community.subCommunities[community.subCommunities.length - 1];
    res.status(201).json({ success: true, message: 'Sub-community added successfully.', data: { _id: added._id, name: added.name, isActive: added.isActive, memberCount: 0, locationCount: 0 } });
  } catch (error) {
    console.error('addSubCommunity error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Communities members asked for under "Other" that don't exist yet
// @route   GET /api/v1/admin/communities/requests?status=pending
// @access  Admin
// ─────────────────────────────────────────────
// Pending requests with the requesters still waiting for them. Someone who has since
// picked another community (or sub-community), or whose account is gone, drops out;
// a request nobody waits for any more is not shown ("Gdf – 0 people").
const loadPendingRequests = async (status = 'pending') => {
  const CommunityRequest = require('../../models/CommunityRequest');
  const requests = await CommunityRequest.find(status === 'all' ? {} : { status })
    .sort({ updatedAt: -1 })
    .limit(200)
    .populate('requesters.userId', 'name phone city state avatar requestedCommunity requestedSubCommunity communityId subCommunity createdAt')
    .populate('parentCommunityId', 'name subCommunities.name subCommunities.isActive')
    .populate('resolvedCommunityId', 'name')
    .populate('resolvedBy', 'name')
    .lean();
  const stillWaiting = (r, q) => {
    const u = q.userId;
    if (!u) return false;
    if (r.status !== 'pending') return true;
    return r.kind === 'subCommunity'
      ? !!u.requestedSubCommunity && !String(u.subCommunity || '').trim()
      : !!u.requestedCommunity && !u.communityId;
  };
  return requests
    .map(r => {
      const requesters = (r.requesters || []).filter(q => stillWaiting(r, q));
      return { ...r, requesters, requesterCount: requesters.length };
    })
    .filter(r => r.status !== 'pending' || r.requesterCount > 0);
};

// @route GET /api/v1/admin/communities/requests/count → { count } for the sidebar badge
exports.countCommunityRequests = async (req, res) => {
  try {
    res.json({ success: true, count: (await loadPendingRequests('pending')).length });
  } catch (error) {
    console.error('countCommunityRequests error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

exports.listCommunityRequests = async (req, res) => {
  try {
    const status = ['pending', 'created', 'merged', 'dismissed', 'all'].includes(req.query.status) ? req.query.status : 'pending';
    const data = await loadPendingRequests(status);
    const pendingCount = status === 'pending' ? data.length : (await loadPendingRequests('pending')).length;
    res.json({ success: true, data, pendingCount });
  } catch (error) {
    console.error('listCommunityRequests error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Handle a community request:
//            create  → create the community (name editable) and move the requesters in
//            merge   → add the requesters to an existing community (typos, other spellings)
//            dismiss → the requesters are asked to choose another community
// @route   PUT /api/v1/admin/communities/requests/:requestId  { action, name?, communityId?, note? }
// @access  Admin
// ─────────────────────────────────────────────
exports.resolveCommunityRequest = async (req, res) => {
  try {
    const CommunityRequest = require('../../models/CommunityRequest');
    const { createNotification } = require('../../services/notificationService');
    const { action } = req.body || {};
    const note = String(req.body?.note || '').trim().slice(0, 300);
    if (!['create', 'merge', 'dismiss'].includes(action)) {
      return res.status(400).json({ status: 'error', message: 'Unknown action.' });
    }
    if (!mongoose.Types.ObjectId.isValid(req.params.requestId)) {
      return res.status(400).json({ status: 'error', message: 'Invalid request' });
    }
    const request = await CommunityRequest.findById(req.params.requestId);
    if (!request) return res.status(404).json({ status: 'error', message: 'Request not found' });
    if (request.status !== 'pending') return res.status(400).json({ status: 'error', message: 'This request was already handled.' });

    // ── A new SUB-community of an existing community ──
    if (request.kind === 'subCommunity') {
      const parent = await Community.findById(request.parentCommunityId);
      if (!parent) return res.status(404).json({ status: 'error', message: 'The community of this request no longer exists.' });
      const keyOf = CommunityRequest.keyOf;
      const waiting = await User.find({
        _id: { $in: (request.requesters || []).map(r => r.userId) },
        communityId: parent._id,
        requestedSubCommunity: { $nin: [null, ''] }
      }).select('_id').lean();
      const waitingIds = waiting.map(u => u._id);

      let subName = '';
      if (action === 'create') {
        subName = String(req.body.name || request.name).trim().replace(/\s+/g, ' ').slice(0, 80);
        if (!subName) return res.status(400).json({ status: 'error', message: 'Enter the sub-community name.' });
        const clash = (parent.subCommunities || []).find(s => keyOf(s.name) === keyOf(subName));
        if (clash) {
          return res.status(400).json({ status: 'error', message: `"${parent.name}" already has "${clash.name}"${clash.isActive === false ? ' (inactive)' : ''}. Use "Add to existing" instead.` });
        }
        parent.subCommunities.push({ name: subName, isActive: true });
        await parent.save();
      } else if (action === 'merge') {
        const target = (parent.subCommunities || []).find(s => s.isActive !== false && s.name === String(req.body.subCommunityName || ''));
        if (!target) return res.status(400).json({ status: 'error', message: 'Choose the sub-community to add them to.' });
        subName = target.name;
      }

      if (subName) {
        await User.updateMany({ _id: { $in: waitingIds } }, { $set: { subCommunity: subName, requestedSubCommunity: '', mustChooseSubCommunity: false } });
        waitingIds.forEach(userId => createNotification({
          userId, module: 'community', type: 'sub_community_request_approved',
          title: `You are now in ${subName}`,
          message: `${subName} has been added to ${parent.name}, and you are now a member of it.`,
          icon: '🎉', priority: 'normal', actionUrl: '/member/home'
        }));
      } else {
        // Dismissed: if the community has sub-communities they pick one; otherwise none is needed
        const hasSubs = (parent.subCommunities || []).some(s => s.isActive !== false);
        await User.updateMany({ _id: { $in: waitingIds } }, { $set: { requestedSubCommunity: '', ...(hasSubs ? { mustChooseSubCommunity: true } : {}) } });
        waitingIds.forEach(userId => createNotification({
          userId, module: 'community', type: 'sub_community_request_dismissed',
          title: `"${request.name}" was not added to ${parent.name}`,
          message: note || (hasSubs ? 'Please choose your sub-community from the list.' : 'You stay in the community without a sub-community.'),
          icon: 'ℹ️', priority: 'normal', actionUrl: hasSubs ? '/member/onboarding' : '/member/home'
        }));
      }

      request.status = action === 'create' ? 'created' : action === 'merge' ? 'merged' : 'dismissed';
      request.resolvedCommunityId = parent._id;
      request.resolvedBy = req.user?._id || null;
      request.resolvedAt = new Date();
      request.note = subName ? `${note ? `${note} — ` : ''}sub-community: ${subName}` : note;
      await request.save();
      require('../../utils/cacheService').invalidate('auth_user_');
      require('../../utils/cacheService').invalidate('app_content_');

      const who = `${waitingIds.length} member${waitingIds.length === 1 ? '' : 's'}`;
      return res.json({
        success: true,
        message: action === 'create'
          ? `Sub-community "${subName}" added to ${parent.name}; ${who} moved into it.`
          : action === 'merge'
            ? `${who} added to "${subName}" in ${parent.name}.`
            : `Request dismissed; ${who} notified.`,
        data: { communityId: parent._id, subCommunity: subName || null, membersMoved: waitingIds.length }
      });
    }

    // Only requesters still waiting for this community (not those who chose another since)
    const requesterIds = (request.requesters || []).map(r => r.userId);
    const waiting = await User.find({
      _id: { $in: requesterIds },
      $or: [{ communityId: null }, { communityId: { $exists: false } }],
      requestedCommunity: { $nin: [null, ''] }
    }).select('_id').lean();
    const waitingIds = waiting.map(u => u._id);

    let community = null;
    if (action === 'create') {
      const name = String(req.body.name || request.name).trim().replace(/\s+/g, ' ').slice(0, 80);
      if (!name) return res.status(400).json({ status: 'error', message: 'Enter the community name.' });
      const escapeRe = (v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const clash = await Community.findOne({ name: new RegExp(`^${escapeRe(name)}$`, 'i') }).select('name isActive').lean();
      if (clash) {
        return res.status(400).json({ status: 'error', message: `A community called "${clash.name}" already exists${clash.isActive === false ? ' (inactive)' : ''}. Use "Add to existing" instead.` });
      }
      let slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `community-${Date.now()}`;
      if (await Community.exists({ slug })) slug = `${slug}-${Date.now().toString().slice(-5)}`;
      const firstCity = (request.requesters || []).find(r => r.city)?.city || '';
      // Sub-communities created with it: the admin's list (prefilled with what the
      // requesters typed), one per name ("Rathore" = "rathore")
      const subNames = [];
      (Array.isArray(req.body.subCommunities) ? req.body.subCommunities : [])
        .map(s => String(s || '').trim().replace(/\s+/g, ' ').slice(0, 80))
        .filter(Boolean)
        .forEach(s => { if (!subNames.some(x => CommunityRequest.keyOf(x) === CommunityRequest.keyOf(s))) subNames.push(s); });
      community = await Community.create({
        name, slug, isActive: true,
        ...(firstCity ? { city: firstCity } : {}),
        subCommunities: subNames.map(s => ({ name: s, isActive: true }))
      });
    } else if (action === 'merge') {
      if (!mongoose.Types.ObjectId.isValid(String(req.body.communityId || ''))) {
        return res.status(400).json({ status: 'error', message: 'Choose the community to add them to.' });
      }
      community = await Community.findById(req.body.communityId);
      if (!community || community.isActive === false) {
        return res.status(400).json({ status: 'error', message: 'Choose an active community.' });
      }
    }

    if (community) {
      // Into the community like any new member: the Head still approves them
      await User.updateMany(
        { _id: { $in: waitingIds } },
        { $set: { communityId: community._id, community: community.name, requestedCommunity: '', accountStatus: 'pending verification', verificationStatus: 'pending' } }
      );
      // The sub-community each of them typed: join it if the community has it now;
      // otherwise it becomes a sub-community request for the admin
      const fresh = await Community.findById(community._id).select('subCommunities.name subCommunities.isActive').lean();
      const subsByKey = new Map((fresh?.subCommunities || []).filter(s => s.isActive !== false).map(s => [CommunityRequest.keyOf(s.name), s.name]));
      const waitingUsers = await User.find({ _id: { $in: waitingIds } }).select('requestedSubCommunity city state').lean();
      for (const u of waitingUsers) {
        const typed = String(u.requestedSubCommunity || '').trim();
        if (!typed) continue;
        const key = CommunityRequest.keyOf(typed);
        if (subsByKey.has(key)) {
          await User.updateOne({ _id: u._id }, { $set: { subCommunity: subsByKey.get(key), requestedSubCommunity: '' } });
        } else if (key) {
          const subReq = await CommunityRequest.findOneAndUpdate(
            { kind: 'subCommunity', parentCommunityId: community._id, nameKey: key },
            { $setOnInsert: { kind: 'subCommunity', parentCommunityId: community._id, name: typed, nameKey: key } },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );
          if (subReq.status !== 'pending') { subReq.status = 'pending'; subReq.resolvedAt = null; subReq.resolvedBy = null; subReq.note = ''; }
          if (!subReq.requesters.some(q => String(q.userId) === String(u._id))) {
            subReq.requesters.push({ userId: u._id, typedName: typed, city: u.city || '', state: u.state || '' });
          }
          await subReq.save();
        }
      }
      waitingIds.forEach(userId => createNotification({
        userId, module: 'community', type: 'community_request_approved',
        title: `${community.name} is now on ApniSamaj`,
        message: `You have been added to ${community.name}. Finish your profile so your community Head can approve you.`,
        icon: '🎉', priority: 'high', actionUrl: '/member/home'
      }));
    } else {
      // Dismissed: they choose another community (or "Other" again) in onboarding
      await User.updateMany({ _id: { $in: waitingIds } }, { $set: { requestedCommunity: '' } });
      waitingIds.forEach(userId => createNotification({
        userId, module: 'community', type: 'community_request_dismissed',
        title: `"${request.name}" was not added`,
        message: note || 'Please choose your community from the list, or contact support.',
        icon: 'ℹ️', priority: 'normal', actionUrl: '/member/onboarding'
      }));
    }

    request.status = action === 'create' ? 'created' : action === 'merge' ? 'merged' : 'dismissed';
    request.resolvedCommunityId = community?._id || null;
    request.resolvedBy = req.user?._id || null;
    request.resolvedAt = new Date();
    request.note = note;
    await request.save();
    require('../../utils/cacheService').invalidate('auth_user_');

    const who = `${waitingIds.length} member${waitingIds.length === 1 ? '' : 's'}`;
    res.json({
      success: true,
      message: action === 'create'
        ? `Community "${community.name}" created; ${who} added (they still need Head approval).`
        : action === 'merge'
          ? `${who} added to "${community.name}" (they still need Head approval).`
          : `Request dismissed; ${who} will choose another community.`,
      data: { communityId: community?._id || null, membersMoved: waitingIds.length }
    });
  } catch (error) {
    console.error('resolveCommunityRequest error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Who and what a delete would affect (counts only, changes nothing)
// @route   GET /api/v1/admin/communities/:id/deletion-impact?subCommunity=
// @access  Admin
// ─────────────────────────────────────────────
exports.getDeletionImpact = async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ status: 'error', message: 'Invalid community' });
    }
    const { deletionImpact } = require('../../services/communityDeletionService');
    const data = await deletionImpact(req.params.id, String(req.query.subCommunity || '').trim());
    res.json({ success: true, data });
  } catch (error) {
    console.error('getDeletionImpact error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Delete a single sub-community
// @route   DELETE /api/v1/admin/communities/:id/sub-communities/:subId
// @access  Admin
// ─────────────────────────────────────────────
exports.deleteSubCommunity = async (req, res) => {
  try {
    const community = await Community.findById(req.params.id);
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const sub = community.subCommunities.find(s => String(s._id) === req.params.subId);
    if (!sub) {
      return res.status(404).json({ status: 'error', message: 'Sub-community not found' });
    }

    const name = sub.name;
    community.subCommunities = community.subCommunities.filter(s => String(s._id) !== req.params.subId);
    await community.save();

    // Its members are logged out and must choose a sub-community again; its heads are
    // deactivated; its own home content goes (services/communityDeletionService).
    const { deleteSubCommunityData } = require('../../services/communityDeletionService');
    const result = await deleteSubCommunityData(community._id, name);
    console.log(`[deleteSubCommunity] "${name}" of ${community.name} deleted by ${req.user?._id}:`, JSON.stringify(result));

    res.json({
      success: true,
      message: `"${name}" deleted. ${result.membersLoggedOut} member(s) were logged out and will choose a sub-community again${result.staffDeactivated ? `; ${result.staffDeactivated} head account(s) deactivated` : ''}.`,
      data: result
    });
  } catch (error) {
    console.error('deleteSubCommunity error:', error);
    res.status(500).json({ status: 'error', message: 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Get detailed real location-wise breakdown for a sub-community
// @route   GET /api/v1/admin/communities/:id/sub-communities/:subName/locations
// @access  Admin
// ─────────────────────────────────────────────
exports.getSubCommunityLocationBreakdown = async (req, res) => {
  try {
    const { id, subName } = req.params;
    const decodedSubName = decodeURIComponent(subName || '').trim();

    const community = await Community.findById(id)
      .populate('cityIds', 'name state district slug code isActive')
      .populate('headId', 'name email phone avatar')
      .lean();

    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    // Fetch all active users in this community
    const allUsers = await User.find({
      $or: [
        { communityId: community._id },
        { assignedCommunityId: community._id },
        { assignedCommunityIds: community._id }
      ],
      accountStatus: { $ne: 'deleted' }
    })
      .select('communityId name email phone role accountType subHeadType city state gotra subCommunity avatar joiningDate plainPassword accountStatus createdAt headPermissions group groupVisibleOnHome designation mantriMandal')
      .populate('mantriMandal.userId', 'name phone avatar city')
      .sort({ createdAt: -1 })
      .lean();

    const subLower = decodedSubName.toLowerCase();
    
    const effectiveUsers = membersOfSub(allUsers, decodedSubName, community._id);

    // Local leaders belong to exactly one sub-community. Old accounts saved before the
    // sub-community was recorded have none — they used to appear inside EVERY
    // sub-community's groups (e.g. the same Ujjain Local Head in each Mali sub-community).
    // Now they're listed separately (unplacedLocalLeaders) for the admin to move or delete.
    const subOf = (u) => String(u.subCommunity || '').trim().toLowerCase();
    const inThisSub = (u) => !subLower || subOf(u) === subLower;
    const isLocalHeadUser = (u) => u.accountType === 'local_head' || u.role === 'local_head' ||
      (u.role === 'sub_head' && (u.accountType === 'local_head' || (!u.accountType && u.subHeadType === 'local')));
    const isLocalSubHeadUser = (u) => u.accountType === 'local_sub_head';
    const unplacedLocalLeaders = subLower
      ? allUsers.filter(u => !subOf(u) && (isLocalHeadUser(u) || isLocalSubHeadUser(u))).map(u => ({
          id: u._id,
          name: u.name,
          phone: u.phone,
          email: u.email,
          avatar: u.avatar,
          city: u.city || '',
          group: (u.group && u.group.trim()) || 'Group 1',
          designation: u.designation,
          accountType: isLocalHeadUser(u) ? 'local_head' : 'local_sub_head',
          accountStatus: u.accountStatus || 'active',
          headPermissions: u.headPermissions || {}
        }))
      : [];

    // Community Heads of this sub-community, plus heads of the whole community (no
    // sub-community). With one sub-community (or none) every head belongs here.
    const separateHeads = (community.subCommunities?.length || 0) > 1;
    const communityHeads = allUsers.filter(u =>
      u.role === 'head' && (!separateHeads || !subOf(u) || inThisSub(u))
    );

    // Real Local Heads created in this community
    const localHeads = allUsers.filter(u => inThisSub(u) && (
      u.accountType === 'local_head' || 
      u.role === 'local_head' ||
      (u.role === 'sub_head' && (u.accountType === 'local_head' || (!u.accountType && u.subHeadType === 'local')))
    ));

    // Real Local Sub Community Heads created in this community.
    // IMPORTANT: this must NOT match 'community_sub_head' — a Sub-Community Head
    // (reports to a Community Head) and a Local Sub-Head (reports to a Local Head)
    // are different roles. An earlier, overly broad version of this filter
    // ("any sub_head that isn't local_head") caught community_sub_head users too,
    // which made one real account appear as — and share its delete action with —
    // both a "Sub Community Head" and a "Local Sub Community Head" at once.
    const localSubHeads = allUsers.filter(u => inThisSub(u) && (
      u.accountType === 'local_sub_head' ||
      // Legacy fallback: old records created before accountType was reliably set,
      // identifiable only by their subHeadType.
      (u.role === 'sub_head' && !u.accountType && u.subHeadType === 'local')
    ));

    // Locations = ONLY the cities actually assigned to this community (Community.cityIds,
    // or the legacy single `city` field when no cityIds exist). Cities that members or
    // heads merely live in, and the old hard-coded showcase cities, are NOT locations.
    const cityMap = locationCityMap(community, decodedSubName);

    // People living in cities that are not (yet) a location — reported so the UI can
    // tell the admin/head instead of silently hiding them.
    const unlistedMap = new Map();
    const countUnlisted = (u, field) => {
      const key = (u.city || '').trim().toLowerCase();
      if (!key || cityMap.has(key)) return;
      if (!unlistedMap.has(key)) unlistedMap.set(key, { name: u.city.trim(), users: 0, localHeads: 0, localSubHeads: 0 });
      unlistedMap.get(key)[field]++;
    };
    effectiveUsers.forEach(u => countUnlisted(u, 'users'));
    localHeads.forEach(u => countUnlisted(u, 'localHeads'));
    localSubHeads.forEach(u => countUnlisted(u, 'localSubHeads'));
    const unlistedCities = Array.from(unlistedMap.values()).sort((a, b) => a.name.localeCompare(b.name));
    const noAddressCount = effectiveUsers.filter(hasNoAddress).length;

    // Illustration types helper
    const getIllustrationType = (cityName) => {
      const lower = (cityName || '').toLowerCase();
      if (lower.includes('ujjain')) return 'temple_orange';
      if (lower.includes('bhopal')) return 'palace';
      if (lower.includes('khandwa')) return 'fort';
      return 'temple'; // Default Indore Rajwada
    };

    const colorClasses = ['grp-header-blue', 'grp-header-pink', 'grp-header-green', 'grp-header-yellow'];

    // Build location objects with real user counts, local heads, and sub heads
    const locations = Array.from(cityMap.values()).map((cityObj) => {
      const cityName = cityObj.name;
      const cLower = cityName.toLowerCase();

      // Filter users in this city
      const cityUsers = effectiveUsers.filter(u => u.city && u.city.trim().toLowerCase() === cLower);
      const cityLocalHeads = localHeads.filter(u => u.city && u.city.trim().toLowerCase() === cLower);
      const cityLocalSubHeads = localSubHeads.filter(u => u.city && u.city.trim().toLowerCase() === cLower);

      // Groups are matched by their exact label (a missing label counts as "Group 1",
      // same as assignment). Only groups that actually have leaders are returned —
      // the admin starts a new group with "+ Add Group" in the UI.
      const labelOf = (u) => (u.group && u.group.trim()) || 'Group 1';
      const groupLabels = Array.from(new Set(cityLocalHeads.concat(cityLocalSubHeads).map(labelOf)));
      const groupNumber = (label) => { const m = /^group\s+(\d+)$/i.exec(label); return m ? Number(m[1]) : Number.MAX_SAFE_INTEGER; };
      groupLabels.sort((a, b) => groupNumber(a) - groupNumber(b) || a.localeCompare(b));

      const groups = groupLabels.map((gName, gIdx) => {
        const colorClass = colorClasses[gIdx % colorClasses.length];
        const grpHeads = cityLocalHeads.filter(h => labelOf(h) === gName);
        const grpSubHeads = cityLocalSubHeads.filter(sh => labelOf(sh) === gName);

        return {
          id: `g-${gName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: gName,
          colorClass,
          heads: grpHeads.length,
          subHeads: grpSubHeads.length,
          isVisibleOnHome: grpHeads[0]?.groupVisibleOnHome !== false,
          localHeadsList: grpHeads.map(h => ({
            id: h._id,
            name: h.name,
            phone: h.phone,
            email: h.email,
            avatar: h.avatar,
            accountStatus: h.accountStatus || 'active',
            plainPassword: h.plainPassword || '******',
            headPermissions: h.headPermissions || {},
            designation: h.designation,
            mantriMandal: (h.mantriMandal || []).map(m => ({
              userId: m.userId?._id || m.userId,
              name: m.userId?.name || 'Unknown',
              phone: m.userId?.phone || '',
              avatar: m.userId?.avatar || '',
              city: m.userId?.city || '',
              designation: m.designation || ''
            }))
          })),
          subHeadsList: grpSubHeads.map(sh => ({
            id: sh._id,
            name: sh.name,
            phone: sh.phone,
            email: sh.email,
            avatar: sh.avatar,
            accountStatus: sh.accountStatus || 'active',
            plainPassword: sh.plainPassword || '******',
            headPermissions: sh.headPermissions || {}
          }))
        };
      });

      return {
        id: `loc-${cLower.replace(/\s+/g, '-')}`,
        name: cityName,
        cityId: cityObj.cityId,
        state: cityObj.state,
        district: cityObj.district,
        fullName: `${cityName} Location`,
        illustrationType: getIllustrationType(cityName),
        isActive: cityObj.isActive !== false,
        userCount: cityUsers.length,
        localHeadsCount: cityLocalHeads.length,
        localSubHeadsCount: cityLocalSubHeads.length,
        localHeadsList: cityLocalHeads.map(h => ({
          id: h._id,
          name: h.name,
          phone: h.phone,
          email: h.email,
          city: h.city,
          accountStatus: h.accountStatus || 'active',
          plainPassword: h.plainPassword || '******',
          headPermissions: h.headPermissions || {}
        })),
        groups
      };
    });

    const activeLocationsCount = locations.filter(l => l.isActive).length;
    const totalCommunityHeadsCount = communityHeads.length;
    const totalLocalCommunityHeadsCount = localHeads.length;
    const totalLocalSubCommunityHeadsCount = localSubHeads.length;
    const totalUsersCount = effectiveUsers.length;

    res.json({
      success: true,
      data: {
        community: {
          _id: community._id,
          name: community.name,
          slug: community.slug,
          logoUrl: community.logoUrl,
          createdAt: community.createdAt,
          isActive: community.isActive !== false
        },
        subCommunity: {
          name: decodedSubName,
          isActive: findSubCommunity(community, decodedSubName)?.isActive !== false
        },
        stats: {
          activeLocationsCount,
          totalCommunityHeadsCount,
          totalLocalCommunityHeadsCount,
          totalLocalSubCommunityHeadsCount,
          totalUsersCount
        },
        locations,
        unlistedCities,
        noAddressCount,
        unplacedLocalLeaders,
        allLocalHeads: localHeads.map(h => ({
          id: h._id,
          name: h.name,
          phone: h.phone,
          email: h.email,
          city: h.city,
          state: h.state,
          accountStatus: h.accountStatus,
          plainPassword: h.plainPassword,
          headPermissions: h.headPermissions || {},
          createdAt: h.createdAt
        })),
        allSubHeads: localSubHeads.map(sh => ({
          id: sh._id,
          name: sh.name,
          phone: sh.phone,
          email: sh.email,
          city: sh.city,
          state: sh.state,
          group: sh.group,
          accountStatus: sh.accountStatus,
          plainPassword: sh.plainPassword,
          headPermissions: sh.headPermissions || {},
          createdAt: sh.createdAt
        }))
      }
    });
  } catch (error) {
    console.error('getSubCommunityLocationBreakdown error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Admin / Head: Assign or Create Local Head / Sub-Head for a Location & Group
// @route   POST /api/v1/admin/communities/:id/sub-communities/:subName/assign-head
// @access  Admin / Head
// ─────────────────────────────────────────────
exports.assignLocalHeadToLocationGroup = async (req, res) => {
  try {
    const { id, subName } = req.params;
    const { userId, name, email, phone, password, city, state, group, accountType, designation } = req.body;
    // headPermissions arrives as a JSON string when the form is submitted as
    // multipart/form-data (i.e. a profile photo was attached).
    let { headPermissions } = req.body;
    if (typeof headPermissions === 'string') {
      try { headPermissions = JSON.parse(headPermissions); } catch (e) { headPermissions = {}; }
    }

    const community = await Community.findById(id);
    if (!community) {
      return res.status(404).json({ status: 'error', message: 'Community not found' });
    }

    const decodedSubName = decodeURIComponent(subName || '').trim();
    const effectiveGroup = (group && group.trim()) || 'Group 1';

    let targetRole = 'sub_head';
    let targetAccountType = 'local_head';
    let subHeadType = 'local';

    if (accountType === 'community_head') {
      targetRole = 'head';
      targetAccountType = 'community_head';
      subHeadType = 'community';
    } else if (accountType === 'sub_community_head' || accountType === 'community_sub_head') {
      targetRole = 'sub_head';
      targetAccountType = 'community_sub_head';
      subHeadType = 'community';
    } else if (accountType === 'local_sub_head') {
      targetRole = 'sub_head';
      targetAccountType = 'local_sub_head';
      subHeadType = 'local';
    } else {
      targetRole = 'sub_head';
      targetAccountType = 'local_head';
      subHeadType = 'local';
    }

    // Default permissions setup
    let finalPermissions = headPermissions || {};
    if (targetRole === 'head' || targetAccountType === 'community_head') {
      finalPermissions = {
        canViewDashboard: true,
        canViewMembers: true,
        canAddMembers: true,
        canEditMembers: true,
        canRemoveMembers: true,
        canApproveProfiles: true,
        canViewProfiles: true,
        canEditProfiles: true,
        canViewEvents: true,
        canCreateEvents: true,
        canEditEvents: true,
        canDeleteEvents: true,
        canViewFunds: true,
        canManageFunds: true,
        canViewDonations: true,
        canCreateDonationCampaigns: true,
        canViewSocial: true,
        canManageSocial: true,
        canViewDharmashala: true,
        canManageDharmashala: true,
        canViewDirectory: true,
        canManageDirectory: true,
        canViewInvitations: true,
        canCreateInvitations: true,
        canViewObituary: true,
        canManageObituary: true,
        canSendNotifications: true,
        canViewCensus: true,
        canManageLeadership: true,
        canManageSubHeads: true,
        canManageLocalCommunity: true,
        ...(headPermissions || {})
      };
    } else if (targetAccountType === 'local_head') {
      finalPermissions = {
        canViewDashboard: true,
        canViewMembers: true,
        canAddMembers: true,
        canEditMembers: true,
        canApproveProfiles: true,
        canViewProfiles: true,
        canViewEvents: true,
        canCreateEvents: true,
        canViewFunds: true,
        canManageFunds: true,
        canViewDonations: true,
        canViewSocial: true,
        canViewDharmashala: true,
        canSendNotifications: true,
        canViewCensus: true,
        canManageSubHeads: true,
        canManageLocalCommunity: true,
        ...(headPermissions || {})
      };
    } else {
      // Local Sub-Head default permissions if none specified
      finalPermissions = {
        canViewDashboard: true,
        canViewMembers: true,
        ...(headPermissions || {})
      };
    }

    const roleTitle = targetRole === 'head' ? 'Community Head' : (targetAccountType === 'community_sub_head' ? 'Sub-Community Head' : (targetAccountType === 'local_sub_head' ? 'Local Sub-Head' : 'Local Head'));
    // Admin can set a custom designation (e.g. "Adhyaksh", "President") instead of
    // the generic role title — falls back to the generic title when left blank.
    const effectiveDesignation = (designation && designation.trim()) || roleTitle;

    // Heads created before the Group field existed have no `group` stored at all
    // (not even "Group 1") — so a strict { group: "Group 1" } match would never find
    // them. Treat a missing/empty group as equivalent to "Group 1" when matching.
    const groupMatchCondition = (targetGroup) => targetGroup === 'Group 1'
      ? { $or: [{ group: 'Group 1' }, { group: { $in: [null, ''] } }, { group: { $exists: false } }] }
      : { group: targetGroup };

    // Resolve the specific parent Head this Sub-Head reports to, so the member-facing
    // leadership directory can nest them under the right Community Head / Local Head
    // banner instead of just grouping by matching Group label.
    let parentHead = null;
    if (targetAccountType === 'local_head') {
      // A Local Head reports to the Community Head of THEIR sub-community and group
      // (e.g. Sagarvanshi Mali / Group 1 → dolat ji), not the community's first Head.
      // Without this they got no parent and fell back to the oldest Community Head.
      const { findGroupHead } = require('../../services/modulePermissionService');
      parentHead = await findGroupHead(community._id, decodedSubName, effectiveGroup);
    } else if (targetAccountType === 'community_sub_head') {
      parentHead = await User.findOne({
        communityId: community._id,
        role: 'head',
        accountStatus: { $ne: 'deleted' },
        subCommunity: new RegExp(`^${decodedSubName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
        ...groupMatchCondition(effectiveGroup)
      });
      // Fall back to any Head in this Group if none matches the sub-community exactly
      if (!parentHead) {
        parentHead = await User.findOne({
          communityId: community._id,
          role: 'head',
          accountStatus: { $ne: 'deleted' },
          ...groupMatchCondition(effectiveGroup)
        }).sort({ createdAt: 1 });
      }
    } else if (targetAccountType === 'local_sub_head') {
      const cityRegex = city ? new RegExp(`^${city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') : null;
      parentHead = await User.findOne({
        communityId: community._id,
        role: 'sub_head',
        accountType: 'local_head',
        accountStatus: { $ne: 'deleted' },
        ...groupMatchCondition(effectiveGroup),
        ...(cityRegex ? { city: cityRegex } : {})
      }).sort({ createdAt: 1 });
      if (!parentHead && cityRegex) {
        parentHead = await User.findOne({
          communityId: community._id,
          role: 'sub_head',
          accountType: 'local_head',
          accountStatus: { $ne: 'deleted' },
          city: cityRegex
        }).sort({ createdAt: 1 });
      }
    }

    // A local leader works in one city: make sure that city is a location here,
    // otherwise they are hidden from the location-wise view.
    if (subHeadType === 'local') {
      const leaderCity = (typeof city === 'string' && city.trim())
        || (userId && mongoose.Types.ObjectId.isValid(userId)
          ? (await User.findById(userId).select('city').lean())?.city
          : '');
      await ensureCityIsLocation(community, decodedSubName, leaderCity);
    }

    // Promote existing user
    if (userId) {
      const user = await User.findById(userId);
      if (!user) {
        return res.status(404).json({ status: 'error', message: 'User not found' });
      }

      // Identity & login fields edited in the admin form. Each must not belong to another account.
      const newName = typeof name === 'string' ? name.trim() : '';
      const newPhone = typeof phone === 'string' ? phone.trim() : '';
      const newEmail = typeof email === 'string' ? email.toLowerCase().trim() : undefined;
      const newLoginId = typeof req.body.loginId === 'string' ? req.body.loginId.trim() : '';

      const takenBy = async (filter) => User.findOne({ ...filter, _id: { $ne: user._id } }).select('_id').lean();
      if (newPhone && newPhone !== user.phone && await takenBy({ phone: newPhone })) {
        return res.status(400).json({ status: 'error', message: 'This phone number is already used by another account.' });
      }
      if (newEmail && newEmail !== user.email && await takenBy({ email: newEmail })) {
        return res.status(400).json({ status: 'error', message: 'This email is already used by another account.' });
      }
      if (newLoginId && newLoginId !== user.loginId && await takenBy({ $or: [{ loginId: newLoginId }, { loginId: newLoginId.toLowerCase() }] })) {
        return res.status(400).json({ status: 'error', message: 'This Login ID is already used by another account.' });
      }

      if (newName) user.name = newName;
      if (newPhone) user.phone = newPhone;
      if (newEmail !== undefined) user.email = newEmail || undefined; // empty field clears the email
      if (newLoginId) user.loginId = newLoginId;

      user.communityId = community._id;
      user.subCommunity = decodeURIComponent(subName || user.subCommunity || '');
      if (city) user.city = city;
      if (state) user.state = state;
      user.role = targetRole;
      user.accountType = targetAccountType;
      user.subHeadType = subHeadType;
      user.designation = effectiveDesignation;
      user.accountStatus = 'active';
      user.group = effectiveGroup;
      if (parentHead) user.parentHeadId = parentHead._id;
      user.headPermissions = finalPermissions;
      user.markModified('headPermissions');
      if (password && password.length >= 6) {
        user.password = password;
        user.plainPassword = password;
      }

      user.assignedCommunityId = community._id;
      if (!user.assignedCommunityIds || user.assignedCommunityIds.length === 0) {
        user.assignedCommunityIds = [community._id];
      }

      // Optional profile photo upload (multipart form via `upload.uploadProfileMedia`)
      const promotedAvatarUrl = await resolveAvatarUpload(req, user._id.toString());
      if (promotedAvatarUrl) {
        user.avatar = promotedAvatarUrl;
      }

      await user.save();
      invalidateEffectiveCache();

      // If assigned as community head and community has no head, link them
      if (targetRole === 'head' && !community.headId) {
        community.headId = user._id;
        await community.save();
      }

      return res.status(200).json({
        success: true,
        message: `${user.name} has been assigned as ${effectiveDesignation} successfully.`,
        data: user
      });
    }

    // Create fresh user account
    if (!name || !phone) {
      return res.status(400).json({ status: 'error', message: 'Name and phone are required.' });
    }
    if (!password || password.length < 6) {
      return res.status(400).json({ status: 'error', message: 'A login password of at least 6 characters is required.' });
    }

    const cleanPhone = phone.trim();
    const existing = await User.findOne({ phone: cleanPhone });
    if (existing) {
      return res.status(400).json({ status: 'error', message: 'Phone number already registered. Please select user to promote.' });
    }

    const rawPassword = password;
    const userLoginId = (req.body.loginId && req.body.loginId.trim()) ? req.body.loginId.trim() : cleanPhone;

    const newUser = new User({
      name: name.trim(),
      phone: cleanPhone,
      email: email ? email.toLowerCase().trim() : undefined,
      loginId: userLoginId,
      password: rawPassword,
      plainPassword: rawPassword,
      communityId: community._id,
      assignedCommunityId: community._id,
      assignedCommunityIds: [community._id],
      subCommunity: decodeURIComponent(subName || ''),
      city: city || community.city || 'Indore',
      state: state || 'Madhya Pradesh',
      role: targetRole,
      accountType: targetAccountType,
      subHeadType: subHeadType,
      designation: effectiveDesignation,
      accountStatus: 'active',
      verificationStatus: 'verified',
      isPhoneVerified: true,
      isEmailVerified: true,
      group: effectiveGroup,
      parentHeadId: parentHead ? parentHead._id : null,
      headPermissions: finalPermissions
    });

    // Optional profile photo upload (multipart form via `upload.uploadProfileMedia`)
    const avatarUrl = await resolveAvatarUpload(req, newUser._id.toString());
    if (avatarUrl) {
      newUser.avatar = avatarUrl;
    }

    await newUser.save();

    if (targetRole === 'head' && !community.headId) {
      community.headId = newUser._id;
      await community.save();
    }

    res.status(201).json({
      success: true,
      message: `${newUser.name} created as ${effectiveDesignation} successfully.`,
      data: newUser
    });
  } catch (error) {
    console.error('assignLocalHeadToLocationGroup error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// ─────────────────────────────────────────────
// @desc    Search existing community members to add to a Head's Mantri Mandal —
//          excludes anyone already a Head/Sub-Head so only plain members show up.
// @route   GET /admin/communities/:id/mantri-mandal/search?q=...
exports.searchMantriMandalCandidates = async (req, res) => {
  try {
    const { id } = req.params;
    const q = (req.query.q || '').trim();
    const query = {
      communityId: id,
      role: 'user',
      accountStatus: { $ne: 'deleted' }
    };
    if (q) {
      const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      query.$or = [{ name: regex }, { phone: regex }, { email: regex }];
    }
    const users = await User.find(query)
      .select('name phone email avatar city state subCommunity loginId')
      .sort({ name: 1 })
      .limit(30)
      .lean();
    res.json({ status: 'success', data: users });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
};

// @desc    Add an existing member to a Head's Mantri Mandal (display-only — no
//          role/permission change for that member).
// @route   POST /admin/communities/heads/:headId/mantri-mandal
exports.addMantriMandalMember = async (req, res) => {
  try {
    const { headId } = req.params;
    const { userId, designation } = req.body;
    if (!userId) return res.status(400).json({ status: 'error', message: 'userId is required.' });

    const head = await User.findById(headId);
    if (!head) return res.status(404).json({ status: 'error', message: 'Head not found.' });

    const member = await User.findById(userId).select('name phone avatar city');
    if (!member) return res.status(404).json({ status: 'error', message: 'Member not found.' });

    const alreadyIn = (head.mantriMandal || []).some(m => m.userId?.toString() === userId);
    if (alreadyIn) {
      return res.status(400).json({ status: 'error', message: `${member.name} is already in the Mantri Mandal.` });
    }

    head.mantriMandal = [...(head.mantriMandal || []), { userId, designation: (designation || '').trim() }];
    await head.save();

    res.status(201).json({
      status: 'success',
      message: `${member.name} added to Mantri Mandal.`,
      data: { userId, name: member.name, phone: member.phone, avatar: member.avatar, city: member.city, designation: (designation || '').trim() }
    });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
};

// @desc    Remove a member from a Head's Mantri Mandal.
// @route   DELETE /admin/communities/heads/:headId/mantri-mandal/:userId
exports.removeMantriMandalMember = async (req, res) => {
  try {
    const { headId, userId } = req.params;
    const head = await User.findById(headId);
    if (!head) return res.status(404).json({ status: 'error', message: 'Head not found.' });

    head.mantriMandal = (head.mantriMandal || []).filter(m => m.userId?.toString() !== userId);
    await head.save();

    res.json({ status: 'success', message: 'Removed from Mantri Mandal.' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: error.message });
  }
};

// ─────────────────────────────────────────────
// @desc    Rename a Group and/or toggle whether it's shown on the member-facing
//          Home/Leadership page. A "Group" isn't its own stored entity — it's a
//          label shared by a Head and their Sub-Heads — so this bulk-updates every
//          User currently carrying that label (scoped to this community, and
//          optionally to one sub-community / city to disambiguate Local Head groups
//          that reuse the same "Group 1" name in different cities).
// @route   PATCH /api/v1/admin/communities/:id/groups/:groupName
// @access  Admin / Head
// ─────────────────────────────────────────────
exports.updateGroupMeta = async (req, res) => {
  try {
    const { id, groupName } = req.params;
    const { subCommunity, city, newName, isVisibleOnHome, scope } = req.body;
    const decodedGroupName = decodeURIComponent(groupName || '').trim();

    if (!decodedGroupName) {
      return res.status(400).json({ status: 'error', message: 'Group name is required.' });
    }

    // `group` is a generic field every User has (default "Group 1"), including plain
    // members and the *other* hierarchy's heads — without this, renaming/hiding a
    // Community Head group would also silently rename regular members' own `group`
    // value, and Local Head groups, just because they happened to share the same
    // label. `scope` restricts the bulk update to exactly the role/accountType set
    // the admin is actually looking at.
    const SCOPE_ROLE_CONDITIONS = {
      community_head: [
        { role: 'head' },
        { role: 'sub_head', accountType: 'community_sub_head' }
      ],
      local_head: [
        { role: 'sub_head', accountType: 'local_head' },
        { role: 'sub_head', accountType: 'local_sub_head' }
      ]
    };
    const roleCondition = SCOPE_ROLE_CONDITIONS[scope];
    if (!roleCondition) {
      return res.status(400).json({ status: 'error', message: 'A valid scope ("community_head" or "local_head") is required.' });
    }

    const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Heads created before the Group field existed have no `group` stored — they are
    // shown under "Group 1", so renaming/hiding "Group 1" must include them too.
    const groupCondition = decodedGroupName === 'Group 1'
      ? { $or: [{ group: 'Group 1' }, { group: { $in: [null, ''] } }, { group: { $exists: false } }] }
      : { group: decodedGroupName };
    const matchQuery = {
      communityId: id,
      $and: [groupCondition, { $or: roleCondition }]
    };

    if (city && city.trim()) {
      // A Local Head group card — getSubCommunityLocationBreakdown scopes these by
      // city only (never subCommunity), so the write must match that exactly or it
      // could silently rename/hide the wrong person.
      matchQuery.city = new RegExp(`^${escapeRegex(city.trim())}$`, 'i');
    } else if (subCommunity && subCommunity.trim()) {
      // A Community Head group card — getSubCommunityStats only scopes by
      // subCommunity when the community actually has more than one; with just one,
      // every Head/Sub-Community-Head in the community is shown there regardless of
      // their own subCommunity tag, so the write must match that same behavior.
      const community = await Community.findById(id).select('subCommunities').lean();
      const subCommunityCount = Array.isArray(community?.subCommunities) ? community.subCommunities.length : 0;
      if (subCommunityCount > 1) {
        matchQuery.subCommunity = new RegExp(`^${escapeRegex(subCommunity.trim())}$`, 'i');
      }
    }

    const update = {};
    const trimmedNewName = (newName || '').trim();
    if (trimmedNewName && trimmedNewName !== decodedGroupName) {
      update.group = trimmedNewName;
    }
    if (typeof isVisibleOnHome === 'boolean') {
      update.groupVisibleOnHome = isVisibleOnHome;
    }
    if (Object.keys(update).length === 0) {
      return res.status(400).json({ status: 'error', message: 'Nothing to update — provide a new name and/or visibility.' });
    }

    const result = await User.updateMany(matchQuery, { $set: update });
    if (result.matchedCount === 0) {
      return res.status(404).json({ status: 'error', message: 'No members found in this group.' });
    }

    res.status(200).json({
      status: 'success',
      message: update.group
        ? `Group renamed to "${update.group}" successfully.`
        : `Group visibility updated successfully.`,
      data: { matched: result.matchedCount, modified: result.modifiedCount, ...update }
    });
  } catch (error) {
    console.error('updateGroupMeta error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};


// ─────────────────────────────────────────────
// Locations of a Community = its assigned Cities (Community.cityIds).
// City records are shared master data (Admin → Cities); these endpoints only
// attach/detach them to ONE community and switch them on/off for that community.
// ─────────────────────────────────────────────

const escapeCityRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ── Per-sub-community locations ──────────────────────────────────────────────
// Each sub-community keeps its own list of locations, so adding Bhopal to one
// sub-community never makes it appear under another. Community.cityIds stays the
// union of all of them (other features read it as "cities this community is in").

const findSubCommunity = (community, subName) => {
  const key = (subName || '').trim().toLowerCase();
  if (!key) return null;
  return (community.subCommunities || []).find(s => (s.name || '').trim().toLowerCase() === key) || null;
};

// Older sub-communities have no list of their own yet and share the community list.
// Before the first per-sub change, give every sub-community a snapshot of that shared
// list — otherwise a city added to one sub would leak to the others via the fallback.
const ensureSubLocationLists = (community) => {
  (community.subCommunities || []).forEach(sub => {
    if (!Array.isArray(sub.cityIds)) sub.cityIds = [...(community.cityIds || [])];
    if (!Array.isArray(sub.inactiveCityIds)) sub.inactiveCityIds = [...(community.inactiveCityIds || [])];
  });
};

/** Location list that applies to a sub-community (its own, or the shared legacy list). */
const effectiveLocationLists = (community, sub) => ({
  cityIds: sub && Array.isArray(sub.cityIds) ? sub.cityIds : (community.cityIds || []),
  inactiveCityIds: sub && Array.isArray(sub.inactiveCityIds) ? sub.inactiveCityIds : (community.inactiveCityIds || [])
});

/**
 * The locations of a sub-community, by lower-case name. Members are matched to a location
 * by their city text, so that name is the key. `community` is lean with cityIds populated.
 */
const locationCityMap = (community, subName) => {
  const cityMap = new Map();
  const lists = effectiveLocationLists(community, findSubCommunity(community, subName));
  const inactive = new Set((lists.inactiveCityIds || []).map(String));
  // Populated docs only exist on community.cityIds — look the sub's ids up there
  const populatedById = new Map((community.cityIds || []).filter(c => c && c._id).map(c => [String(c._id), c]));
  (lists.cityIds || []).map(c => populatedById.get(String(c._id || c))).forEach(c => {
    if (!c || !c.name) return;
    cityMap.set(c.name.trim().toLowerCase(), {
      cityId: c._id,
      name: c.name.trim(),
      state: c.state || '',
      district: c.district || '',
      isActive: c.isActive !== false && !inactive.has(String(c._id))
    });
  });
  if (!Array.isArray(findSubCommunity(community, subName)?.cityIds) && cityMap.size === 0 && community.city && community.city.trim()) {
    cityMap.set(community.city.trim().toLowerCase(), { cityId: null, name: community.city.trim(), state: '', district: '', isActive: true });
  }
  return cityMap;
};

// Match getSubCommunityStats. The location query also loads assigned leaders.
const membersOfSub = (allUsers, subName, communityId) => {
  const key = String(subName || '').trim().toLowerCase();
  if (!key) return [];
  return allUsers.filter(u =>
    u.role === 'user' && String(u.communityId) === String(communityId) &&
    String(u.subCommunity || '').trim().toLowerCase() === key
  );
};

/** No city saved, so they can't be counted in any location (Heads and Admins don't need one) */
const hasNoAddress = (u) => !(u.city || '').trim() && !['head', 'admin'].includes(u.role);

/** Adds a City to the sub-community's locations and the community-wide list; true when something changed */
const attachCityAsLocation = async (community, subName, cityId) => {
  const id = String(cityId);
  const has = (list) => (list || []).some(c => String(c._id || c) === id);
  let changed = false;

  let sub = findSubCommunity(community, subName);
  if (sub) {
    ensureSubLocationLists(community);
    sub = findSubCommunity(community, sub.name);
    if (!has(sub.cityIds)) { sub.cityIds.push(cityId); changed = true; }
  }
  if (!has(community.cityIds)) {
    community.cityIds = community.cityIds || [];
    community.cityIds.push(cityId);
    changed = true;
  }

  if (changed) {
    community.markModified('subCommunities');
    await community.save();
  }
  return changed;
};

// Makes `cityName` (an existing, active City) a location of the sub-community — and of
// the community-wide list — so a local leader appointed there shows up in the
// location-wise view. Saves the community and returns true when something was added.
const ensureCityIsLocation = async (community, subName, cityName) => {
  const name = (cityName || '').trim();
  if (!name) return false;
  const City = mongoose.model('City');
  const cityDoc = await City.findOne({ name: new RegExp(`^${escapeCityRegex(name)}$`, 'i'), isActive: true }).select('_id').lean();
  if (!cityDoc) return false;
  return attachCityAsLocation(community, subName, cityDoc._id);
};

exports.findSubCommunity = findSubCommunity;
exports.locationCityMap = locationCityMap;
exports.membersOfSub = membersOfSub;
exports.hasNoAddress = hasNoAddress;
exports.attachCityAsLocation = attachCityAsLocation;
exports.effectiveLocationLists = effectiveLocationLists;

// Sub-community the request targets: ?subName=… or { subName } in the body
const requestedSubName = (req) => decodeURIComponent((req.query?.subName || req.body?.subName || '').toString()).trim();

// Loads the community and (optionally) the requested sub-community. Sends the error
// response itself and returns null when something is missing.
const loadLocationTarget = async (req, res) => {
  const community = await Community.findById(req.params.id);
  if (!community) {
    res.status(404).json({ status: 'error', message: 'Community not found' });
    return null;
  }
  // A name that matches no sub-community (e.g. a community without any) means the
  // whole community, as before.
  const sub = findSubCommunity(community, requestedSubName(req));
  return { community, sub, scopeLabel: sub ? `"${sub.name}"` : 'this community' };
};

// @desc    Cities that can still be added as a location (of the community, or of one sub-community)
// @route   GET /api/v1/admin/communities/:id/locations/available?subName=…
exports.getAvailableLocationCities = async (req, res) => {
  try {
    const City = mongoose.model('City');
    const target = await loadLocationTarget(req, res);
    if (!target) return;
    const { cityIds } = effectiveLocationLists(target.community, target.sub);

    const cities = await City.find({ isActive: true, _id: { $nin: cityIds } })
      .select('name state')
      .sort({ state: 1, name: 1 })
      .lean();
    res.status(200).json({ success: true, data: cities.map(c => ({ id: c._id, name: c.name, state: c.state || '' })) });
  } catch (error) {
    console.error('getAvailableLocationCities error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// @desc    Add an existing City as a location — to one sub-community when subName is given
// @route   POST /api/v1/admin/communities/:id/locations  { cityId, subName? }
exports.addLocation = async (req, res) => {
  try {
    const City = mongoose.model('City');
    const { cityId } = req.body;
    if (!cityId || !mongoose.Types.ObjectId.isValid(cityId)) {
      return res.status(400).json({ status: 'error', message: 'Please select a city.' });
    }
    const city = await City.findOne({ _id: cityId, isActive: true }).select('name').lean();
    if (!city) return res.status(404).json({ status: 'error', message: 'City not found or inactive.' });

    const target = await loadLocationTarget(req, res);
    if (!target) return;
    const { community, scopeLabel } = target;
    let { sub } = target;

    if (sub) {
      ensureSubLocationLists(community);
      sub = findSubCommunity(community, sub.name);
      if (sub.cityIds.some(c => String(c) === String(cityId))) {
        return res.status(409).json({ status: 'error', message: `${city.name} is already a location of ${scopeLabel}.` });
      }
      sub.cityIds.push(cityId);
      // Keep the community-wide list as the union of all sub-community locations
      if (!(community.cityIds || []).some(c => String(c) === String(cityId))) community.cityIds.push(cityId);
    } else {
      if ((community.cityIds || []).some(c => String(c) === String(cityId))) {
        return res.status(409).json({ status: 'error', message: `${city.name} is already a location of this community.` });
      }
      community.cityIds.push(cityId);
    }

    await community.save();
    res.status(201).json({ success: true, message: `${city.name} added as a location of ${scopeLabel}.` });
  } catch (error) {
    console.error('addLocation error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// @desc    Activate / deactivate a location (for one sub-community when subName is given)
// @route   PATCH /api/v1/admin/communities/:id/locations/:cityId/toggle?subName=…
exports.toggleLocation = async (req, res) => {
  try {
    const { cityId } = req.params;
    const target = await loadLocationTarget(req, res);
    if (!target) return;
    const { community, scopeLabel } = target;
    let { sub } = target;

    let holder = community; // the document whose lists we change
    if (sub) {
      ensureSubLocationLists(community);
      sub = findSubCommunity(community, sub.name);
      holder = sub;
    }
    if (!(holder.cityIds || []).some(c => String(c) === String(cityId))) {
      return res.status(404).json({ status: 'error', message: `This location is not part of ${scopeLabel}.` });
    }

    const inactive = (holder.inactiveCityIds || []).map(String);
    const nowActive = inactive.includes(String(cityId));
    holder.inactiveCityIds = nowActive
      ? (holder.inactiveCityIds || []).filter(c => String(c) !== String(cityId))
      : [...(holder.inactiveCityIds || []), cityId];
    await community.save();
    res.status(200).json({ success: true, isActive: nowActive, message: `Location ${nowActive ? 'activated' : 'deactivated'} for ${scopeLabel}.` });
  } catch (error) {
    console.error('toggleLocation error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// @desc    Remove a location (from one sub-community when subName is given).
//          Blocked while Local Heads of that (sub-)community are assigned there.
// @route   DELETE /api/v1/admin/communities/:id/locations/:cityId?subName=…
exports.removeLocation = async (req, res) => {
  try {
    const City = mongoose.model('City');
    const { cityId } = req.params;
    const target = await loadLocationTarget(req, res);
    if (!target) return;
    const { community, scopeLabel } = target;
    let { sub } = target;

    const { cityIds } = effectiveLocationLists(community, sub);
    if (!cityIds.some(c => String(c) === String(cityId))) {
      return res.status(404).json({ status: 'error', message: `This location is not part of ${scopeLabel}.` });
    }

    const city = await City.findById(cityId).select('name').lean();
    if (city) {
      const headQuery = {
        communityId: community._id,
        role: 'sub_head',
        accountType: { $in: ['local_head', 'local_sub_head'] },
        accountStatus: { $ne: 'deleted' },
        city: new RegExp(`^${escapeCityRegex(city.name)}$`, 'i')
      };
      if (sub) headQuery.subCommunity = new RegExp(`^${escapeCityRegex(sub.name)}$`, 'i');
      const headsThere = await User.countDocuments(headQuery);
      if (headsThere > 0) {
        return res.status(409).json({
          status: 'error',
          message: `${city.name} still has ${headsThere} Local Head/Sub-Head account(s) in ${scopeLabel}. Remove or move them before deleting this location.`
        });
      }
    }

    const without = (list) => (list || []).filter(c => String(c) !== String(cityId));
    if (sub) {
      ensureSubLocationLists(community);
      sub = findSubCommunity(community, sub.name);
      sub.cityIds = without(sub.cityIds);
      sub.inactiveCityIds = without(sub.inactiveCityIds);
      // Drop it from the community-wide list only when no sub-community uses it any more
      const stillUsed = (community.subCommunities || []).some(s => (s.cityIds || []).some(c => String(c) === String(cityId)));
      if (!stillUsed) {
        community.cityIds = without(community.cityIds);
        community.inactiveCityIds = without(community.inactiveCityIds);
      }
    } else {
      community.cityIds = without(community.cityIds);
      community.inactiveCityIds = without(community.inactiveCityIds);
      (community.subCommunities || []).forEach(s => {
        if (Array.isArray(s.cityIds)) s.cityIds = without(s.cityIds);
        if (Array.isArray(s.inactiveCityIds)) s.inactiveCityIds = without(s.inactiveCityIds);
      });
    }
    await community.save();
    res.status(200).json({ success: true, message: `${city?.name || 'Location'} removed from ${scopeLabel}.` });
  } catch (error) {
    console.error('removeLocation error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};
