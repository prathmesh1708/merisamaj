/**
 * matrimonialChatGuard.js
 * The matrimonial chat rules, for every path that reads or sends messages in a
 * conversation of type 'matrimonial' (matrimonial routes, the main chat routes and
 * the chat socket). Since 2026-12-04 matrimonial chats open in the main chat screen,
 * so these rules must hold there too:
 *   - the member's plan includes chat
 *   - the conversation is backed by an accepted interest
 *   - sending: not archived after marriage, within the plan's message limit
 *
 * Each check returns null when allowed, else { status, code, message } for the reply.
 */
const InterestRequest = require('../models/InterestRequest');

const isMatrimonial = (conversation) => conversation?.type === 'matrimonial';

const blockedMessage = async (userId, fallback) => {
  const { getActiveSubscription, planBlockMessage } = require('../middleware/subscriptionMiddleware');
  return planBlockMessage(userId, await getActiveSubscription(userId), fallback);
};

const featuresOf = async (userId) => {
  const { getEffectiveFeatures } = require('../middleware/subscriptionMiddleware');
  return (await getEffectiveFeatures(userId)).features || {};
};

/** May this member open / read this matrimonial chat? */
const matrimonialReadBlock = async (conversation, userId, features = null) => {
  if (!isMatrimonial(conversation)) return null;
  const f = features || await featuresOf(userId);
  if (!f.chat) {
    return { status: 403, code: 'FEATURE_LOCKED', feature: 'chat', message: await blockedMessage(userId, 'Chat is a premium feature. Upgrade your plan to message your matches.') };
  }
  const interest = conversation.referenceId
    ? await InterestRequest.exists({ _id: conversation.referenceId, status: 'accepted' })
    : null;
  if (!interest) {
    return { status: 403, code: 'INTEREST_NOT_ACCEPTED', message: 'Chat is only available after an interest is accepted.' };
  }
  return null;
};

/** May this member send a message in this matrimonial chat now? */
const matrimonialSendBlock = async (conversation, userId) => {
  if (!isMatrimonial(conversation)) return null;
  if (conversation.isReadOnly) {
    return {
      status: 403,
      code: 'CONVERSATION_ARCHIVED',
      message: 'This matrimonial conversation has been archived after marriage confirmation. Messages are read-only.'
    };
  }
  const features = await featuresOf(userId);
  const readBlock = await matrimonialReadBlock(conversation, userId, features);
  if (readBlock) return readBlock;

  // Message limit from the sender's plan (-1 = unlimited), per day or per month
  const limit = features.messageLimit;
  if (typeof limit === 'number' && limit !== -1) {
    const { countMessages } = require('./matrimonialUsageService');
    const period = features.messagePeriod === 'day' ? 'day' : 'month';
    const used = await countMessages(userId, period);
    if (used >= limit) {
      return {
        status: 403,
        code: 'MESSAGE_LIMIT_REACHED',
        message: await blockedMessage(userId, `You have reached your ${period === 'day' ? 'daily' : 'monthly'} limit of ${limit} messages. Upgrade your plan to send more.`),
        used,
        limit
      };
    }
  }
  return null;
};

/** Blue "seen" ticks in matrimonial chats follow the viewer's plan (readReceipts). */
const canSeeReadReceipts = async (conversation, userId) =>
  !isMatrimonial(conversation) || !!(await featuresOf(userId)).readReceipts;

module.exports = { isMatrimonial, matrimonialReadBlock, matrimonialSendBlock, canSeeReadReceipts };
