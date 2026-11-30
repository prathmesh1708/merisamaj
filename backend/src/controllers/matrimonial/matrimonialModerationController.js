/**
 * matrimonialModerationController.js
 * Handles: Shortlist, Visitors, Block/Unblock, Report
 */
const Shortlist       = require('../../models/Shortlist');
const ProfileVisitor  = require('../../models/ProfileVisitor');
const UserBlock       = require('../../models/UserBlock');
const ProfileReport   = require('../../models/ProfileReport');
const MatrimonialProfile = require('../../models/MatrimonialProfile');
const { visibleNameOf } = require('../../middleware/matrimonialPrivacy');
const { presentProfiles } = require('../../services/matrimonialPresentProfiles');

// The block/report target: an account id, or a matrimonial profile id (restricted
// profiles don't carry the account id)
const resolveUserId = async ({ userId, profileId }) => {
  if (profileId) {
    const p = await MatrimonialProfile.findById(profileId).select('userId').lean();
    if (p) return p.userId;
  }
  if (userId) {
    const p = await MatrimonialProfile.findById(userId).select('userId').lean().catch(() => null);
    return p ? p.userId : userId;
  }
  return null;
};

// ─── Shortlist ────────────────────────────────────────────────────────────────
exports.addToShortlist = async (req, res) => {
  try {
    const { profileId, notes } = req.body;
    const profile = await MatrimonialProfile.findOne({ _id: profileId, status: 'active', isDeleted: false });
    if (!profile) return res.status(404).json({ status: 'error', message: 'Profile not found.' });

    const item = await Shortlist.findOneAndUpdate(
      { userId: req.user._id, profileId },
      { notes },
      { upsert: true, new: true }
    );
    res.json({ status: 'success', message: 'Added to shortlist.', data: { shortlist: item } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

exports.removeFromShortlist = async (req, res) => {
  try {
    const { profileId } = req.params;
    await Shortlist.findOneAndDelete({ userId: req.user._id, profileId });
    res.json({ status: 'success', message: 'Removed from shortlist.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

exports.getShortlist = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const total = await Shortlist.countDocuments({ userId: req.user._id });
    const items = await Shortlist.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit))
      .populate({ path: 'profileId', populate: { path: 'userId', select: 'name avatar verificationStatus isAadharVerified aadhaarVerifiedName' } })
      .lean({ virtuals: true });
    const shown = await presentProfiles(req.user._id, items.map(i => i.profileId));
    const safeItems = items.map(i => ({ ...i, profileId: i.profileId ? shown.get(String(i.profileId._id)) : null }));
    res.json({ status: 'success', data: { items: safeItems, total, page: Number(page) } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Contact Views ────────────────────────────────────────────────────────────
// Recorded when a member taps Call on a connected profile (accepted interest only).
exports.recordContactView = async (req, res) => {
  try {
    const ContactView = require('../../models/ContactView');
    const InterestRequest = require('../../models/InterestRequest');
    const profile = await MatrimonialProfile.findOne({ _id: req.body?.profileId, isDeleted: false }).select('_id userId').lean();
    if (!profile) return res.status(404).json({ status: 'error', message: 'Profile not found.' });
    if (String(profile.userId) === String(req.user._id)) return res.json({ status: 'success' });
    const connected = await InterestRequest.exists({
      status: 'accepted',
      $or: [
        { senderId: req.user._id, receiverId: profile.userId },
        { senderId: profile.userId, receiverId: req.user._id }
      ]
    });
    if (!connected) return res.status(403).json({ status: 'error', message: 'Contact details are shared only after an interest is accepted.' });
    await ContactView.findOneAndUpdate(
      { viewerId: req.user._id, ownerId: profile.userId },
      { $set: { profileId: profile._id, lastViewedAt: new Date() }, $inc: { count: 1 } },
      { upsert: true, setDefaultsOnInsert: true }
    );
    res.json({ status: 'success' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// Shared: rows → [{ _id, viewedAt, count, profileId: <profile as this member may see it> }]
const presentContactRows = async (viewerUserId, rows, otherUserIdOf) => {
  const otherIds = rows.map(otherUserIdOf);
  const profiles = await MatrimonialProfile.find({ userId: { $in: otherIds }, isDeleted: false })
    .populate('userId', 'name avatar verificationStatus isAadharVerified aadhaarVerifiedName')
    .lean({ virtuals: true });
  const shown = await presentProfiles(viewerUserId, profiles);
  const byUser = new Map(profiles.map(p => [String(p.userId?._id || p.userId), p]));
  return rows
    .map(r => {
      const raw = byUser.get(String(otherUserIdOf(r)));
      return raw ? { _id: r._id, viewedAt: r.lastViewedAt, count: r.count, profileId: shown.get(String(raw._id)) || null } : null;
    })
    .filter(r => r && r.profileId);
};

// "Contacts viewed by me" — my own history (not a plan feature)
exports.getContactsIViewed = async (req, res) => {
  try {
    const ContactView = require('../../models/ContactView');
    const rows = await ContactView.find({ viewerId: req.user._id }).sort({ lastViewedAt: -1 }).limit(200).lean();
    const items = await presentContactRows(req.user._id, rows, r => r.ownerId);
    res.json({ status: 'success', data: { items, total: items.length } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// "Viewed my contact" — who looked at my number. Like visitors, seeing WHO needs the
// plan (contactDetailsAccess); without it only the count is sent.
exports.getWhoViewedMyContact = async (req, res) => {
  try {
    const ContactView = require('../../models/ContactView');
    const blocks = await UserBlock.find({ $or: [{ userId: req.user._id }, { blockedUserId: req.user._id }] }).select('userId blockedUserId').lean();
    const blocked = new Set(blocks.flatMap(b => [String(b.userId), String(b.blockedUserId)]));
    blocked.delete(String(req.user._id));
    const rows = (await ContactView.find({ ownerId: req.user._id }).sort({ lastViewedAt: -1 }).limit(200).lean())
      .filter(r => !blocked.has(String(r.viewerId)));

    const { getEffectiveFeatures } = require('../../middleware/subscriptionMiddleware');
    const { features } = await getEffectiveFeatures(req.user._id);
    if (!features.contactDetailsAccess) {
      return res.json({ status: 'success', data: { items: [], total: rows.length, locked: true } });
    }
    const items = await presentContactRows(req.user._id, rows, r => r.viewerId);
    res.json({ status: 'success', data: { items, total: items.length, locked: false } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Who Shortlisted Me ───────────────────────────────────────────────────────
// The "They Shortlisted" tab. Seeing WHO is the same kind of information as profile
// visitors, so it follows the plan's visitorHistory feature: with it, the profiles
// (each shown as this member may see it); without it, only how many. People blocked
// either way, and profiles that are not active, are left out.
exports.getWhoShortlistedMe = async (req, res) => {
  try {
    const myProfile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false }).select('_id').lean();
    if (!myProfile) return res.json({ status: 'success', data: { items: [], total: 0, locked: false } });

    const rows = await Shortlist.find({ profileId: myProfile._id, userId: { $ne: req.user._id } })
      .sort({ createdAt: -1 }).limit(200).lean();
    const blocks = await UserBlock.find({
      $or: [{ userId: req.user._id }, { blockedUserId: req.user._id }]
    }).select('userId blockedUserId').lean();
    const blocked = new Set(blocks.flatMap(b => [String(b.userId), String(b.blockedUserId)]));
    blocked.delete(String(req.user._id));

    const theirProfiles = await MatrimonialProfile.find({
      userId: { $in: rows.map(r => r.userId).filter(id => !blocked.has(String(id))) },
      status: 'active',
      isDeleted: false
    }).populate('userId', 'name avatar verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true });
    const profileByUser = new Map(theirProfiles.map(p => [String(p.userId?._id || p.userId), p]));
    const visibleRows = rows.filter(r => profileByUser.has(String(r.userId)));

    const { getEffectiveFeatures } = require('../../middleware/subscriptionMiddleware');
    const { features } = await getEffectiveFeatures(req.user._id);
    const allowed = features.visitorHistory === true || (typeof features.visitorHistory === 'number' && features.visitorHistory !== 0);
    if (!allowed) {
      return res.json({ status: 'success', data: { items: [], total: visibleRows.length, locked: true } });
    }

    const shown = await presentProfiles(req.user._id, theirProfiles);
    const items = visibleRows
      .map(r => ({ _id: r._id, shortlistedAt: r.createdAt, profileId: shown.get(String(profileByUser.get(String(r.userId))._id)) || null }))
      .filter(i => i.profileId);
    res.json({ status: 'success', data: { items, total: items.length, locked: false } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Visitors (Premium Only) ─────────────────────────────────────────────────
exports.getMyVisitors = async (req, res) => {
  try {
    const myProfile = await MatrimonialProfile.findOne({ userId: req.user._id, isDeleted: false });
    if (!myProfile) return res.status(404).json({ status: 'error', message: 'No matrimonial profile found.' });

    // Populate visitorId as 'visitorProfile' — matches MatrimonialContext normalizer:
    // v.visitorProfile?.personal?.fullName, v.visitorProfile?.photos, etc.
    const { page = 1, limit = 20 } = req.query;
    const total = await ProfileVisitor.countDocuments({ profileId: myProfile._id });
    const visitors = await ProfileVisitor.find({ profileId: myProfile._id })
      .sort({ lastVisited: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit))
      .populate({
        path: 'visitorId',
        select: 'name avatar',
      })
      .lean();

    // Enrich each visitor with their matrimonial profile, as this member may see it
    const visitorProfiles = await MatrimonialProfile.find({
      userId: { $in: visitors.map(v => v.visitorId?._id || v.visitorId).filter(Boolean) },
      isDeleted: false
    }).lean({ virtuals: true });
    const shown = await presentProfiles(req.user._id, visitorProfiles);
    const profileByUser = new Map(visitorProfiles.map(p => [String(p.userId), p]));
    const enriched = visitors.map(v => {
      const raw = profileByUser.get(String(v.visitorId?._id || v.visitorId));
      const visitorProfile = raw ? shown.get(String(raw._id)) : null;
      const out = { ...v, visitorProfile };
      if (visitorProfile?.isRestricted) {
        out.visitorId = { name: visibleNameOf(raw) || 'Member', avatar: visitorProfile.photos?.[0]?.url || null };
      }
      return out;
    });

    res.json({ status: 'success', data: { visitors: enriched, total, page: Number(page) } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Profiles I Visited ───────────────────────────────────────────────────────
// My own viewing history (not a plan feature), each profile as I'm allowed to see it now.
exports.getMyVisited = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const visits = await ProfileVisitor.find({ visitorId: req.user._id })
      .sort({ lastVisited: -1 })
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit))
      .lean();
    const profiles = await MatrimonialProfile.find({
      _id: { $in: visits.map(v => v.profileId) }, status: 'active', isDeleted: false
    }).populate('userId', 'name avatar verificationStatus isAadharVerified aadhaarVerifiedName').lean({ virtuals: true });
    const shown = await presentProfiles(req.user._id, profiles);
    const visited = visits
      .filter(v => shown.has(String(v.profileId)))
      .map(v => ({ _id: v._id, lastVisited: v.lastVisited, visitCount: v.visitCount, profile: shown.get(String(v.profileId)) }));
    const total = await ProfileVisitor.countDocuments({ visitorId: req.user._id });
    res.json({ status: 'success', data: { visited, total, page: Number(page) } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Block User ───────────────────────────────────────────────────────────────
exports.blockUser = async (req, res) => {
  try {
    const { reason } = req.body;
    const blockedUserId = await resolveUserId(req.body);
    if (!blockedUserId) return res.status(400).json({ status: 'error', message: 'userId or profileId is required.' });
    if (req.user._id.equals(blockedUserId)) {
      return res.status(400).json({ status: 'error', message: 'You cannot block yourself.' });
    }
    await UserBlock.findOneAndUpdate(
      { userId: req.user._id, blockedUserId },
      { reason },
      { upsert: true, new: true }
    );
    res.json({ status: 'success', message: 'User blocked successfully.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

exports.unblockUser = async (req, res) => {
  try {
    const blockedUserId = await resolveUserId({ userId: req.params.userId });
    await UserBlock.findOneAndDelete({ userId: req.user._id, blockedUserId });
    res.json({ status: 'success', message: 'User unblocked.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

exports.getBlockedUsers = async (req, res) => {
  try {
    const blocks = await UserBlock.find({ userId: req.user._id })
      .populate('blockedUserId', 'name avatar')
      .lean();
    // Their name/photo only as their privacy settings allow (blocked = never connected now)
    const theirProfiles = await MatrimonialProfile.find({
      userId: { $in: blocks.map(b => b.blockedUserId?._id).filter(Boolean) }, isDeleted: false
    }).lean({ virtuals: true });
    const shown = await presentProfiles(req.user._id, theirProfiles);
    const profileByUser = new Map(theirProfiles.map(p => [String(p.userId), p]));
    const blockedUsers = blocks.map(b => {
      const raw = b.blockedUserId && profileByUser.get(String(b.blockedUserId._id));
      if (!raw) return b;
      const view = shown.get(String(raw._id));
      if (!view?.isRestricted) return b;
      return { ...b, blockedUserId: { _id: b.blockedUserId._id, name: visibleNameOf(raw) || 'Member', avatar: view.photos?.[0]?.url || null } };
    });
    // Response key is 'blockedUsers' to match frontend MatrimonialContext contract
    res.json({ status: 'success', data: { blockedUsers } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Report Profile ───────────────────────────────────────────────────────────
exports.reportProfile = async (req, res) => {
  try {
    const { reason, description } = req.body;
    const reportedUserId = await resolveUserId({ userId: req.body.reportedUserId, profileId: req.body.profileId });
    if (!reportedUserId) return res.status(400).json({ status: 'error', message: 'reportedUserId or profileId is required.' });
    if (req.user._id.equals(reportedUserId)) {
      return res.status(400).json({ status: 'error', message: 'You cannot report yourself.' });
    }
    const urgent = ['child_safety', 'underage'].includes(reason);
    const report = await ProfileReport.create({
      reporterId:   req.user._id,
      reportedUserId,
      reason,
      description,
      priority: urgent ? 'urgent' : 'normal',
      status: 'pending'
    });
    if (urgent) console.warn(`[ProfileReport] URGENT ${reason} report on user ${reportedUserId}`);
    res.status(201).json({
      status: 'success',
      message: urgent
        ? 'Report sent to our child safety team. If a child is in danger, call 112 or 1098 now.'
        : 'Report submitted. Our team will review it.',
      data: { report }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};
