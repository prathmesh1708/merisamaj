const mongoose = require('mongoose');
const User = require('../models/User');
const cacheService = require('../utils/cacheService');

const model = (name) => mongoose.models[name] || require(`../models/${name}`);

/**
 * Permanently deletes a user account and all personal/module records tied to it.
 * Once deleted, their mobile number is completely free to register again.
 */
const permanentlyDeleteUser = async (userId) => {
  const user = await User.findById(userId).select('_id role phone').lean();
  if (!user) return { found: false };
  if (user.role === 'admin') {
    return { found: true, forbidden: true, message: 'Admin accounts cannot be deleted.' };
  }

  const uid = user._id;

  // Clear head references on communities and sub-heads
  await Promise.allSettled([
    model('Community').updateMany({ headId: uid }, { $set: { headId: null } }),
    User.updateMany({ parentHeadId: uid }, { $set: { parentHeadId: null } }),
  ]);

  // Collect matrimonial profile IDs and conversation IDs before deleting them
  const [profiles, conversations] = await Promise.all([
    model('MatrimonialProfile').find({ userId: uid }).select('_id').lean().catch(() => []),
    model('Conversation').find({ participants: uid }).select('_id').lean().catch(() => []),
  ]);
  const profileIds = profiles.map(p => p._id);
  const convIds = conversations.map(c => c._id);

  const tasks = [
    model('MatrimonialProfile').deleteMany({ userId: uid }),
    model('InterestRequest').deleteMany({
      $or: [
        { senderId: uid },
        { receiverId: uid },
        ...(profileIds.length ? [{ senderProfileId: { $in: profileIds } }, { receiverProfileId: { $in: profileIds } }] : []),
      ],
    }),
    model('Shortlist').deleteMany({
      $or: [
        { userId: uid },
        { shortlistedUserId: uid },
        ...(profileIds.length ? [{ shortlistedProfileId: { $in: profileIds } }] : []),
      ],
    }),
    model('ProfileVisitor').deleteMany({
      $or: [
        { visitorId: uid },
        { profileOwnerId: uid },
        ...(profileIds.length ? [{ profileId: { $in: profileIds } }] : []),
      ],
    }),
    model('MarriageRequest').deleteMany({ $or: [{ senderId: uid }, { receiverId: uid }] }),
    model('ProfileReport').deleteMany({ $or: [{ reporterId: uid }, { reportedUserId: uid }] }),
    model('ContactView').deleteMany({ $or: [{ viewerId: uid }, { targetUserId: uid }] }),
    model('Message').deleteMany({
      $or: [{ senderId: uid }, ...(convIds.length ? [{ conversationId: { $in: convIds } }] : [])],
    }),
    model('Conversation').deleteMany({ participants: uid }),
    model('Post').deleteMany({ $or: [{ userId: uid }, { authorId: uid }] }),
    model('Story').deleteMany({ userId: uid }),
    model('Comment').deleteMany({ userId: uid }),
    model('PostLike').deleteMany({ userId: uid }),
    model('PostShare').deleteMany({ userId: uid }),
    model('PostView').deleteMany({ userId: uid }),
    model('SavedPost').deleteMany({ userId: uid }),
    model('StoryLike').deleteMany({ userId: uid }),
    model('StoryView').deleteMany({ userId: uid }),
    model('Follower').deleteMany({ $or: [{ followerId: uid }, { followingId: uid }] }),
    model('UserBlock').deleteMany({ $or: [{ blockerId: uid }, { blockedId: uid }] }),
    model('Family').deleteMany({ $or: [{ headUserId: uid }, { createdBy: uid }] }),
    model('FamilyMember').deleteMany({ $or: [{ userId: uid }, { addedBy: uid }] }),
    model('CensusUpdateRequest').deleteMany({ userId: uid }),
    model('Professional').deleteMany({ ownerId: uid }),
    model('Invitation').deleteMany({ $or: [{ userId: uid }, { hostId: uid }] }),
    model('EventResponse').deleteMany({ userId: uid }),
    model('Vote').deleteMany({ userId: uid }),
    model('UserNotification').deleteMany({ userId: uid }),
    model('UserPushToken').deleteMany({ userId: uid }),
    model('Notification').deleteMany({ $or: [{ userId: uid }, { recipientId: uid }] }),
    model('SupportRequest').deleteMany({ userId: uid }),
    model('UserSubscription').deleteMany({ userId: uid }),
    model('Referral').deleteMany({ $or: [{ referrerId: uid }, { refereeId: uid }] }),
    model('RewardTransaction').deleteMany({ userId: uid }),
    model('RedemptionRequest').deleteMany({ userId: uid }),
    model('DiscountCodeUsage').deleteMany({ userId: uid }),
    model('AadhaarKycRecord').deleteMany({ userId: uid }),
    model('AadhaarVerification').deleteMany({ userId: uid }),
    model('AadhaarAccessLog').deleteMany({ userId: uid }),
    model('GroupInvitation').deleteMany({ userId: uid }),
    model('GroupJoinRequest').deleteMany({ userId: uid }),
  ];

  if (user.phone) {
    tasks.push(model('OtpCode').deleteMany({ phone: user.phone }));
  }

  await Promise.allSettled(tasks);
  await User.findByIdAndDelete(uid);
  cacheService.del(`auth_user_${uid}`);

  return { found: true, deleted: true };
};

module.exports = { permanentlyDeleteUser };
