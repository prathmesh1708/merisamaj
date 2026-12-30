const User = require('../../models/User');
const { notifyUserBlocked, notifyUserActivated } = require('../../services/notificationService');
const { sendPushNotification } = require('../../services/pushNotificationService');
const Community = require('../../models/Community');
const Post = require('../../models/Post');
const Donation = require('../../models/Donation');
const { applyScopeFilter } = require('../../utils/queryScopeHelper');
const { invalidateEffectiveCache } = require('../../services/modulePermissionService');
const { publicAadhaar } = require('../../utils/aadhaarSerializer');

// Everyone except the master admin counts as a user; heads/sub-heads are tagged in the list
const LISTED_ROLES = ['user', 'member', 'head', 'sub_head', 'admin_sub_head'];

// ─── Helper: normalize filter value to lowercase for DB match ───
const statusMap = {
  'active': 'active',
  'inactive': 'inactive',
  'blocked': 'blocked',
  'deleted': 'deleted',
  'pending verification': 'pending verification',
};

// ─── Helper: map DB user to a consistent frontend-friendly shape ───
const formatUser = (user, matriProfile = null) => {
  const comm = user.communityId;
  const hasHead = Boolean(comm && comm.headId);
  const headName = comm?.headId?.name || null;
  const headPhone = comm?.headId?.phone || null;

  const headStatus = !comm ? 'no_community' : (hasHead ? 'assigned' : 'unassigned');
  const reviewer = user.membershipReview?.by;
  const hasMatrimonialProfile = Boolean(matriProfile);
  const matrimonialLive = Boolean(
    matriProfile &&
    matriProfile.status === 'active' &&
    !matriProfile.isClosed &&
    (matriProfile.photos || []).some(p => !p.isDeleted) &&
    (matriProfile.profileCompletion?.percentage ?? 0) >= 50
  );

  return {
    id: user._id,
    customerId: String(user._id).slice(-8).toUpperCase(),
    verifiedByName: reviewer?.name || null,
    verifiedAt: user.membershipReview?.at || null,
    pincode: user.pincode || null,
    name: user.name || 'N/A',
    email: user.email || null,
    phone: user.phone || 'N/A',
    avatar: user.avatar || null,
    gender: user.gender || null,
    dob: user.dob || null,
    maritalStatus: user.maritalStatus || matriProfile?.personal?.maritalStatus || null,
    hasMatrimonialProfile,
    matrimonialLive,
    matrimonialStatus: matriProfile?.status || null,
    city: user.city || null,
    state: user.state || null,
    district: user.district || null,
    community: comm?.name || user.community || null,
    communityId: comm?._id || user.communityId || null,
    hasHead: hasHead,
    headStatus: headStatus,
    headName: headName,
    headPhone: headPhone,
    subCommunity: user.subCommunity || null,
    role: user.role,
    accountType: user.accountType || null,
    subHeadType: user.subHeadType || null,
    accountStatus: user.accountStatus,
    verificationStatus: user.verificationStatus,
    isVerified: user.verificationStatus === 'verified',
    registrationSource: user.registrationSource,
    profession: user.profession || null,
    qualification: user.qualification || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
    familyMembers: user.familyMembers || [],
    // Summary only — full Aadhaar details come from GET /admin/users/:id/aadhaar (audited)
    ...publicAadhaar(user),
  };
};

// @desc    Get paginated + filtered list of users
// @route   GET /api/v1/admin/users
// @access  Admin
exports.getUsers = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      status = '',
      verificationStatus = '',
      communityId = '',
      city = '',
      headStatus = '',
      communityName = '',
      subCommunity = '',
      state = '',
      district = '',
      location = '',
      verifiedBy = '',
      customerId = '',
      name = '',
      gender = '',
      hasPhoto = '',
      aadhaarVerified = '',
      dateFrom = '',
      dateTo = '',
      all = '',
      sortBy = 'createdAt',
      sortOrder = 'desc',
    } = req.query;

    const pageNum = Math.max(1, parseInt(page));
    // all=true is used by Export to get every matching row in one go
    const limitNum = all === 'true' ? Number.MAX_SAFE_INTEGER : Math.min(100, Math.max(1, parseInt(limit)));

    // Build query — only regular users (not admin/head)
    const query = { role: { $in: LISTED_ROLES } };
    const and = [];

    const escapeRegex = (str) => (str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const rx = (str) => new RegExp(escapeRegex(String(str).trim()), 'i');
    // Customer ID shown in UI = last 8 hex chars of _id, so match on the stringified _id
    const idMatch = (str) => ({
      $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: escapeRegex(String(str).trim()), options: 'i' } },
    });
    const isHexLike = (str) => /^[0-9a-f]{4,24}$/i.test(String(str).trim());

    // Search
    if (search && search.trim()) {
      const searchRegex = rx(search);
      const or = [
        { name: searchRegex },
        { email: searchRegex },
        { phone: searchRegex },
      ];
      if (isHexLike(search)) or.push(idMatch(search));
      and.push({ $or: or });
    }

    if (customerId && customerId.trim()) and.push(idMatch(customerId));
    if (name && name.trim()) query.name = rx(name);
    if (subCommunity && subCommunity.trim()) query.subCommunity = rx(subCommunity);
    if (state && state.trim()) query.state = rx(state);
    if (district && district.trim()) query.district = rx(district);
    if (gender && gender !== 'all') query.gender = new RegExp(`^${escapeRegex(gender)}$`, 'i');

    if (location && location.trim()) {
      const locRx = rx(location);
      and.push({ $or: [{ city: locRx }, { district: locRx }, { state: locRx }, { pincode: locRx }, { pincodeAddress: locRx }] });
    }

    if (hasPhoto === 'yes') query.avatar = { $exists: true, $nin: [null, ''] };
    else if (hasPhoto === 'no') and.push({ $or: [{ avatar: { $exists: false } }, { avatar: null }, { avatar: '' }] });

    // Aadhaar: yes = verified (UIDAI OTP or Head approval), no = not verified
    if (aadhaarVerified === 'yes') query.isAadharVerified = true;
    else if (aadhaarVerified === 'no') query.isAadharVerified = { $ne: true };

    if (dateFrom || dateTo) {
      query.createdAt = {};
      if (dateFrom) query.createdAt.$gte = new Date(dateFrom);
      if (dateTo) {
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }

    if (and.length) query.$and = and;

    // Status filter
    if (status && status !== 'all') {
      query.accountStatus = status.toLowerCase();
    }

    // Verification filter
    if (verificationStatus && verificationStatus !== 'all') {
      query.verificationStatus = verificationStatus.toLowerCase();
    }

    // Community filter
    if (communityId && communityId !== 'all') {
      query.communityId = communityId;
    }

    // City filter
    if (city && city !== 'all') {
      query.city = { $regex: city, $options: 'i' };
    }

    const sortObj = {};
    sortObj[sortBy] = sortOrder === 'asc' ? 1 : -1;

    let users = await User.find(query)
      .select('-password -plainPassword -deviceTokens')
      .populate({
        path: 'communityId',
        select: 'name _id headId city cityIds',
        populate: { path: 'headId', select: 'name phone email' }
      })
      .populate({ path: 'membershipReview.by', select: 'name' })
      .sort(sortObj)
      .lean();

    // In-memory filter for headStatus if requested
    if (headStatus && headStatus !== 'all') {
      if (headStatus === 'unassigned') {
        users = users.filter(u => !u.communityId || !u.communityId.headId);
      } else if (headStatus === 'assigned') {
        users = users.filter(u => u.communityId && u.communityId.headId);
      }
    }

    // Community name lives on the populated Community (or legacy string field)
    if (communityName && communityName !== 'all') {
      const target = communityName.trim().toLowerCase();
      users = users.filter(u => (u.communityId?.name || u.community || '').trim().toLowerCase() === target);
    }

    // Head name: whoever approved the membership, or the community's current head
    if (verifiedBy && verifiedBy.trim()) {
      const vRx = rx(verifiedBy);
      users = users.filter(u => vRx.test(u.membershipReview?.by?.name || '') || vRx.test(u.communityId?.headId?.name || ''));
    }

    const totalCount = users.length;
    const paginatedUsers = users.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    // Load matrimonial profile live/marital summary for the visible page of users
    const MatrimonialProfile = require('../../models/MatrimonialProfile');
    const pageUserIds = paginatedUsers.map(u => u._id);
    const matriDocs = pageUserIds.length > 0
      ? await MatrimonialProfile.find({ userId: { $in: pageUserIds }, isDeleted: false })
          .select('userId status isClosed profileCompletion.percentage photos.isDeleted personal.maritalStatus')
          .lean()
      : [];
    const matriByUserId = new Map(matriDocs.map(mp => [String(mp.userId), mp]));

    res.status(200).json({
      status: 'success',
      data: paginatedUsers.map(u => formatUser(u, matriByUserId.get(String(u._id)) || null)),
      pagination: {
        page: pageNum,
        limit: limitNum,
        totalCount,
        totalPages: Math.ceil(totalCount / limitNum),
        hasNextPage: pageNum < Math.ceil(totalCount / limitNum),
        hasPrevPage: pageNum > 1,
      },
    });
  } catch (error) {
    console.error('Get Users Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch users' });
  }
};

// @desc    Distinct values for the admin users filter dropdowns
// @route   GET /api/v1/admin/users/filter-options
// @access  Admin
exports.getUserFilterOptions = async (req, res) => {
  try {
    const roleQuery = { role: { $in: LISTED_ROLES } };
    const clean = (arr) => [...new Set(arr.filter(Boolean).map(v => String(v).trim()).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b));

    const [communityNames, legacyCommunities, subCommunities, states, heads] = await Promise.all([
      Community.distinct('name'),
      User.distinct('community', roleQuery),
      User.distinct('subCommunity', roleQuery),
      User.distinct('state', roleQuery),
      User.find({ role: { $in: ['head', 'sub_head'] } }).select('name').lean(),
    ]);

    res.status(200).json({
      status: 'success',
      data: {
        communities: clean([...communityNames, ...legacyCommunities]),
        subCommunities: clean(subCommunities),
        states: clean(states),
        heads: clean(heads.map(h => h.name)),
      },
    });
  } catch (error) {
    console.error('Get User Filter Options Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch filter options' });
  }
};

// @desc    Assign or promote a head for user's community & city
// @route   POST /api/v1/admin/users/:id/assign-head
// @access  Admin
exports.assignHeadToUserCommunity = async (req, res) => {
  const mongoose = require('mongoose');
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { action, targetHeadId, headPermissions } = req.body;
    const targetUserId = req.params.id;

    const user = await User.findById(targetUserId).session(session);
    if (!user) {
      await session.abortTransaction();
      session.endSession();
      return res.status(404).json({ status: 'error', message: 'User not found' });
    }

    let community = null;
    if (user.communityId) {
      community = await Community.findById(user.communityId).session(session);
    }
    if (!community && user.community) {
      community = await Community.findOne({ name: user.community }).session(session);
    }

    // If community doesn't exist, create it automatically
    if (!community) {
      const commName = user.community || `${user.name}'s Community`;
      community = new Community({
        name: commName,
        city: user.city || '',
        cityIds: [],
        isActive: true,
        createdBy: req.user._id
      });
    }

    // Ensure user's city is included in community.cityIds if applicable
    if (user.city) {
      const City = require('../../models/City');
      const cityDoc = await City.findOne({ name: new RegExp(`^${user.city.trim()}$`, 'i') }).session(session);
      if (cityDoc && !community.cityIds.some(id => String(id) === String(cityDoc._id))) {
        community.cityIds.push(cityDoc._id);
      }
    }

    if (action === 'promote_user') {
      // Promote this user to head
      user.role = 'head';
      user.communityId = community._id;
      user.assignedCommunityId = community._id;
      user.assignedCommunityIds = [community._id];
      if (headPermissions) {
        user.headPermissions = { ...user.headPermissions, ...headPermissions };
      }
      await user.save({ session });

      community.headId = user._id;
      await community.save({ session });
    } else if (action === 'assign_existing_head' && targetHeadId) {
      const existingHead = await User.findById(targetHeadId).session(session);
      if (!existingHead) {
        await session.abortTransaction();
        session.endSession();
        return res.status(404).json({ status: 'error', message: 'Selected head user not found' });
      }

      community.headId = existingHead._id;
      await community.save({ session });

      if (!Array.isArray(existingHead.assignedCommunityIds)) existingHead.assignedCommunityIds = [];
      if (!existingHead.assignedCommunityIds.some(id => String(id) === String(community._id))) {
        existingHead.assignedCommunityIds.push(community._id);
      }
      existingHead.communityId = community._id;
      await existingHead.save({ session });

      user.communityId = community._id;
      await user.save({ session });
    } else {
      await session.abortTransaction();
      session.endSession();
      return res.status(400).json({ status: 'error', message: 'Invalid action or missing targetHeadId' });
    }

    await session.commitTransaction();
    session.endSession();
    invalidateEffectiveCache();

    res.status(200).json({
      status: 'success',
      message: action === 'promote_user' ? `${user.name} was promoted to Community Head` : 'Community Head assigned successfully',
      data: {
        userId: user._id,
        communityId: community._id,
        headId: community.headId
      }
    });
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    console.error('assignHeadToUserCommunity error:', error);
    res.status(500).json({ status: 'error', message: error.message || 'Server error' });
  }
};

// @desc    Get user management dashboard stats
// @route   GET /api/v1/admin/users/stats
// @access  Admin
exports.getUserStats = async (req, res) => {
  try {
    const memberQuery = { role: { $in: LISTED_ROLES } };

    const [
      totalUsers,
      activeUsers,
      pendingVerification,
      suspendedUsers,
      blockedUsers,
      newUsersThisMonth,
    ] = await Promise.all([
      User.countDocuments(memberQuery),
      User.countDocuments({ ...memberQuery, accountStatus: 'active' }),
      User.countDocuments({ ...memberQuery, verificationStatus: 'pending' }),
      User.countDocuments({ ...memberQuery, accountStatus: 'inactive' }),
      User.countDocuments({ ...memberQuery, accountStatus: 'blocked' }),
      User.countDocuments({
        ...memberQuery,
        createdAt: { $gte: new Date(new Date().setDate(1)) }, // from 1st of current month
      }),
    ]);

    // Sidebar badge: members who registered after the admin last opened All Users
    let newSinceSeen;
    const since = req.query.since ? new Date(req.query.since) : null;
    if (since && !Number.isNaN(since.getTime())) {
      newSinceSeen = await User.countDocuments({ role: { $in: ['user', 'member'] }, createdAt: { $gt: since } });
    }

    res.status(200).json({
      status: 'success',
      data: {
        newSinceSeen,
        totalUsers,
        activeUsers,
        pendingVerification,
        suspendedUsers,
        blockedUsers,
        newUsersThisMonth,
        pendingComplaints: 0,      // stub — no Complaint model yet
        pendingTransfers: 0,       // stub — no TransferRequest model yet
      },
    });
  } catch (error) {
    console.error('User Stats Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch user stats' });
  }
};

// @desc    Get single user details with activity
// @route   GET /api/v1/admin/users/:id
// @access  Admin
exports.getUserById = async (req, res) => {
  try {
    const user = await User.findById(req.params.id)
      .select('-password -plainPassword -deviceTokens')
      .populate('communityId', 'name _id city isActive')
      .lean();

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }

    // Fetch recent activity from available models (routed through applyScopeFilter)
    const donationFilter = applyScopeFilter(req, { user: user._id });
    const [recentPosts, recentDonations] = await Promise.all([
      Post.find({ authorId: user._id }).sort({ createdAt: -1 }).limit(5).select('content createdAt').lean(),
      Donation.find(donationFilter).sort({ createdAt: -1 }).limit(5).select('amount status createdAt').lean(),
    ]);

    const activityFeed = [
      ...recentPosts.map(p => ({ type: 'Post', description: (p.content || '').substring(0, 80) + (p.content?.length > 80 ? '...' : ''), date: p.createdAt, module: 'Social' })),
      ...recentDonations.map(d => ({ type: 'Donation', description: `₹${d.amount} donation — ${d.status}`, date: d.createdAt, module: 'Donations' })),
    ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 15);

    res.status(200).json({
      status: 'success',
      data: {
        ...formatUser(user),
        // Extra detail fields not in list view
        bloodGroup: user.bloodGroup,
        maritalStatus: user.maritalStatus,
        gotra: user.gotra,
        houseNumber: user.houseNumber,
        streetAddress: user.streetAddress,
        landmark: user.landmark,
        areaAddress: user.areaAddress,
        pincode: user.pincode,
        alternatePhone: user.alternatePhone,
        alternateEmail: user.alternateEmail,
        qualification: user.qualification,
        school: user.school,
        passingYear: user.passingYear,
        profession: user.profession,
        company: user.company,
        annualIncome: user.annualIncome,
        workCity: user.workCity,
        notificationPreferences: user.notificationPreferences,
        activityFeed,
        stats: {
          posts: await Post.countDocuments({ authorId: user._id }),
          donations: await Donation.countDocuments(donationFilter),
          invitations: 0,
        },
      },
    });
  } catch (error) {
    console.error('Get User By ID Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to fetch user details' });
  }
};

// @desc    Update user profile
// @route   PUT /api/v1/admin/users/:id
// @access  Admin
exports.updateUser = async (req, res) => {
  try {
    const allowedFields = [
      'name', 'email', 'phone', 'gender', 'dob', 'city', 'state', 'district',
      'community', 'subCommunity', 'qualification', 'profession', 'company',
      'communityId', 'verificationStatus',
    ];

    const updates = {};
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) updates[field] = req.body[field];
    });

    if (updates.gender !== undefined) {
      const g = { male: 'Male', female: 'Female', other: 'Other' }[String(updates.gender).trim().toLowerCase()];
      if (!g) return res.status(400).json({ status: 'fail', message: 'Gender must be Male, Female or Other.' });
      updates.gender = g;
    }

    const Community = require('../../models/Community');
    const mongoose = require('mongoose');

    if (updates.communityId && mongoose.isValidObjectId(updates.communityId)) {
      const commDoc = await Community.findById(updates.communityId);
      if (commDoc) {
        updates.communityId = commDoc._id;
        updates.community = commDoc.name;
      }
    } else if (updates.community && typeof updates.community === 'string') {
      const rawComm = updates.community.trim();
      const commDoc = await Community.findOne({ name: new RegExp(`^${rawComm}$`, 'i') });
      if (commDoc) {
        updates.communityId = commDoc._id;
        updates.community = commDoc.name;
      }
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    )
      .select('-password -plainPassword -deviceTokens')
      .populate('communityId', 'name _id headId city cityIds');

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }

    const cacheService = require('../../utils/cacheService');
    cacheService.del(`auth_user_${user._id}`);

    // Members can't change their gender themselves (only Admins can, here);
    // keep the matrimonial profile's gender in step with the account.
    const matrimonialGender = { male: 'male', female: 'female', other: 'other' }[String(updates.gender || '').toLowerCase()];
    if (matrimonialGender) {
      const MatrimonialProfile = require('../../models/MatrimonialProfile');
      await MatrimonialProfile.updateOne({ userId: user._id, isDeleted: false }, { $set: { 'personal.gender': matrimonialGender } });
    }

    res.status(200).json({ status: 'success', data: formatUser(user) });
  } catch (error) {
    console.error('Update User Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to update user' });
  }
};

// @desc    Verify user account
// @route   PATCH /api/v1/admin/users/:id/verify
// @access  Admin
exports.verifyUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          verificationStatus: 'verified',
          accountStatus: 'active',
        },
      },
      { new: true }
    ).select('-password -plainPassword').populate('communityId', 'name _id');

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }

    res.status(200).json({ status: 'success', data: formatUser(user), message: 'User verified successfully' });
  } catch (error) {
    console.error('Verify User Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to verify user' });
  }
};

// @desc    Suspend user (set to inactive)
// @route   PATCH /api/v1/admin/users/:id/suspend
// @access  Admin
exports.suspendUser = async (req, res) => {
  try {
    const { reason } = req.body;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          accountStatus: 'inactive',
          suspensionReason: reason || 'Suspended by Admin',
          suspendedBy: req.user._id,
          suspendedAt: new Date(),
        },
        $inc: { sessionVersion: 1 },
      },
      { new: true }
    ).select('-password -plainPassword').populate('communityId', 'name _id');

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }

    const cacheService = require('../../utils/cacheService');
    cacheService.del(`auth_user_${user._id}`);

    res.status(200).json({ status: 'success', data: formatUser(user), message: 'User suspended successfully' });
  } catch (error) {
    console.error('Suspend User Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to suspend user' });
  }
};

// @desc    Block user
// @route   PATCH /api/v1/admin/users/:id/block
// @access  Admin
exports.blockUser = async (req, res) => {
  try {
    const { reason } = req.body;

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          accountStatus: 'blocked',
          blockReason: reason || 'Blocked by Admin',
          blockedBy: req.user._id,
          blockedAt: new Date(),
        },
        $inc: { sessionVersion: 1 },
      },
      { new: true }
    ).select('-password -plainPassword').populate('communityId', 'name _id');

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }

    const cacheService = require('../../utils/cacheService');
    cacheService.del(`auth_user_${user._id}`);

    // ── Notification: notify blocked user ────────────────────────────────────────
    try {
      const notifDoc = await notifyUserBlocked(user._id, reason);
      if (notifDoc) {
        sendPushNotification({
          userId: user._id,
          notificationId: notifDoc._id,
          type: 'account_blocked',
          title: 'Account Blocked 🛑',
          message: `Your account has been restricted by an administrator. Reason: ${reason || 'Violation of community policies'}`,
          icon: '🛑',
          actionUrl: '/member/profile'
        }).catch(err => console.error('[AccountPushError]', err.message));
      }
    } catch (notifErr) {
      console.warn('[Notify] blockUser account_blocked failed:', notifErr.message);
    }

    res.status(200).json({ status: 'success', data: formatUser(user), message: 'User blocked successfully' });
  } catch (error) {
    console.error('Block User Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to block user' });
  }
};

// @desc    Activate user account
// @route   PATCH /api/v1/admin/users/:id/activate
// @access  Admin
exports.activateUser = async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: { accountStatus: 'active' },
        $unset: {
          suspensionReason: '',
          blockReason: '',
          suspendedBy: '',
          suspendedAt: '',
          blockedBy: '',
          blockedAt: '',
        },
      },
      { new: true }
    ).select('-password -plainPassword').populate('communityId', 'name _id');

    if (!user) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }

    const cacheService = require('../../utils/cacheService');
    cacheService.del(`auth_user_${user._id}`);

    // ── Notification: notify activated user ───────────────────────────────────────
    try {
      const notifDoc = await notifyUserActivated(user._id);
      if (notifDoc) {
        sendPushNotification({
          userId: user._id,
          notificationId: notifDoc._id,
          type: 'account_activated',
          title: 'Account Activated ✅',
          message: 'Your account has been restored to active status. Welcome back!',
          icon: '✅',
          actionUrl: '/member/home'
        }).catch(err => console.error('[AccountPushError]', err.message));
      }
    } catch (notifErr) {
      console.warn('[Notify] activateUser account_activated failed:', notifErr.message);
    }

    res.status(200).json({ status: 'success', data: formatUser(user), message: 'User activated successfully' });
  } catch (error) {
    console.error('Activate User Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to activate user' });
  }
};

// @desc    Permanently delete user and all associated data
// @route   DELETE /api/v1/admin/users/:id
// @access  Admin
exports.deleteUser = async (req, res) => {
  try {
    const { permanentlyDeleteUser } = require('../../services/userDeletionService');
    const result = await permanentlyDeleteUser(req.params.id);

    if (!result.found) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }
    if (result.forbidden) {
      return res.status(400).json({ status: 'fail', message: result.message });
    }

    res.status(200).json({ status: 'success', message: 'User and all associated data permanently deleted' });
  } catch (error) {
    console.error('Delete User Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to delete user' });
  }
};

// @desc    Remove head/sub-head role and demote back to normal member ('user')
// @route   PATCH /api/v1/admin/users/:id/remove-head-role
// @access  Admin
exports.removeHeadRole = async (req, res) => {
  try {
    const target = await User.findById(req.params.id);
    if (!target) {
      return res.status(404).json({ status: 'fail', message: 'User not found' });
    }
    if (target.role === 'admin' || target.role === 'admin_sub_head') {
      return res.status(400).json({ status: 'fail', message: 'Admin accounts cannot be demoted from here.' });
    }

    const HEAD_ACCOUNT_TYPES = ['community_head', 'head', 'local_head', 'community_sub_head', 'local_sub_head', 'leadership'];
    const isHeadRole = target.role === 'head' || target.role === 'sub_head' || HEAD_ACCOUNT_TYPES.includes(target.accountType);
    if (!isHeadRole) {
      return res.status(400).json({ status: 'fail', message: 'This user is already a regular member.' });
    }

    const Community = require('../../models/Community');
    const cacheService = require('../../utils/cacheService');

    await Community.updateMany(
      { headId: target._id },
      { $set: { headId: null } }
    );

    // Clear parentHeadId on any sub-heads that reported to this head
    await User.updateMany(
      { parentHeadId: target._id },
      { $set: { parentHeadId: null } }
    );

    const updated = await User.findByIdAndUpdate(
      target._id,
      {
        $set: {
          role: 'user',
          assignedCommunityIds: [],
        },
        $unset: {
          accountType: '',
          subHeadType: '',
          parentHeadId: '',
          designation: '',
          headPermissions: '',
        },
        $inc: { sessionVersion: 1 },
      },
      { new: true }
    )
      .select('-password -plainPassword -deviceTokens')
      .populate('communityId', 'name _id headId city cityIds');

    cacheService.del(`auth_user_${target._id}`);

    res.status(200).json({
      status: 'success',
      message: 'Head role removed. User is now a regular member.',
      data: formatUser(updated),
    });
  } catch (error) {
    console.error('Remove Head Role Error:', error);
    res.status(500).json({ status: 'error', message: 'Failed to remove head role' });
  }
};
