/**
 * memberChatController.js
 * REST endpoints for 1-to-1 Community Member Chat.
 *
 * Rules:
 *  - Both users must belong to the same community
 *  - Both must be verified members
 *  - Find or create a Conversation{type:'member'} automatically
 *  - Real-time messages via chatSocketService (chat:* events)
 */
const mongoose = require('mongoose');
const User    = require('../../models/User');
const Conversation = require('../../models/Conversation');
const Message = require('../../models/Message');
const { findOrCreateConversation, getUserConversations } = require('../../services/conversationService');
const { createMessage, getMessages, markMessagesSeen, markConversationSeen, deleteMessageForMe, deleteMessageForEveryone, editMessage: editMessageService, clearConversationMessages } = require('../../services/messageService');
const { notifyNewMessage, pushChatMessage, chatMessagePreview } = require('../../services/notificationService');
const { isUserOnline } = require('../../services/chatSocketService');
const { getIO } = require('../../services/socketRegistry');

const getSocketIO = (req) => req?.app?.get('io') || getIO();
const { isMatrimonial, matrimonialReadBlock, matrimonialSendBlock, canSeeReadReceipts } = require('../../services/matrimonialChatGuard');


// ─── Open or Find Conversation ────────────────────────────────────────────────
exports.openConversation = async (req, res) => {
  try {
    const { targetUserId } = req.body;
    if (!targetUserId || targetUserId === 'undefined' || targetUserId === 'null' || !mongoose.Types.ObjectId.isValid(targetUserId)) {
      return res.status(400).json({ status: 'error', message: 'Valid member user ID is required.' });
    }

    const myId = req.user._id;
    if (myId.toString() === targetUserId.toString()) {
      return res.status(400).json({ status: 'error', message: 'You cannot chat with yourself.' });
    }

    // Fetch target user and verify same community
    const targetUser = await User.findOne({
      _id: targetUserId,
      accountStatus: { $ne: 'deleted' }
    }).select('name avatar communityId verificationStatus role accountStatus accountType');

    if (!targetUser) {
      return res.status(404).json({ status: 'error', message: 'User not found.' });
    }

    // req.user.communityId may be a populated Community object
    const myCommId    = req.user.communityId?._id || req.user.communityId;
    const theirCommId = targetUser.communityId?._id || targetUser.communityId;

    if (!myCommId || !theirCommId) {
      return res.status(403).json({ status: 'error', message: 'Both users must belong to a community to chat.' });
    }

    if (myCommId.toString() !== theirCommId.toString()) {
      return res.status(403).json({ status: 'error', message: 'You can only chat with members of your own community.' });
    }

    const { conversation, isNew } = await findOrCreateConversation(myId, targetUserId, 'member');

    res.json({
      status: 'success',
      data: {
        conversation,
        isNew,
        otherUser: {
          _id: targetUser._id,
          name: targetUser.name,
          avatar: targetUser.avatar
        }
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Unread badge count (one light query instead of three conversation lists) ─
// GET /api/v1/member/chat/unread-count
exports.getUnreadChatCount = async (req, res) => {
  try {
    const { getUnreadChatTotal } = require('../../services/conversationService');
    const unreadChatCount = await getUnreadChatTotal(req.user._id);
    res.json({ status: 'success', data: { unreadChatCount } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Get All Conversations ────────────────────────────────────────────────────
exports.getConversations = async (req, res) => {
  try {
    const conversations = await getUserConversations(req.user._id, 'member', 50);

    // Attach "other user" info for 1-to-1 display
    const myId = req.user._id.toString();
    // One row per person: older double "open chat" requests created two chats for some
    // pairs, so that person was listed twice. Keep the most recently active one (the
    // list is sorted newest first); new messages go to that same chat.
    const seenOthers = new Set();
    const unique = conversations.filter(conv => {
      const other = (conv.participants || []).find(p => String(p?._id || p) !== myId);
      const key = other ? String(other._id || other) : '';
      if (!key) return true;
      if (seenOthers.has(key)) return false;
      seenOthers.add(key);
      return true;
    });
    const enriched = unique.map(conv => {
      const other = conv.participants.find(p => p._id.toString() !== myId);
      const baseConv = typeof conv.toObject === 'function' ? conv.toObject() : conv;
      return {
        ...baseConv,
        otherUser: other || null
      };
    });

    res.json({ status: 'success', data: { conversations: enriched } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Get Messages ─────────────────────────────────────────────────────────────
exports.getMessages = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    const userId = req.user._id;

    // Verify participant. Matrimonial chats open in this screen too (since 2026-12-04),
    // under the matrimonial rules: chat plan + accepted interest.
    const found = await Conversation.findOne({
      _id: conversationId,
      participants: userId,
      type: { $in: ['member', 'matrimonial'] },
      isDeleted: false
    }).select('type').lean();
    if (!found) return res.status(403).json({ status: 'error', message: 'Access denied.' });
    const matrimonial = isMatrimonial(found);
    // Matrimonial partners get name and photo only: contact details follow the
    // matrimonial profile's own rules (plan contact access, contact sharing)
    const conv = await Conversation.findById(conversationId)
      .populate('participants', matrimonial ? 'name avatar' : 'name avatar role communityId about bio phone');
    if (!conv) return res.status(403).json({ status: 'error', message: 'Access denied.' });
    const block = await matrimonialReadBlock(conv, userId);
    if (block) return res.status(block.status).json({ status: 'error', ...block });

    const otherParticipant = conv?.participants?.find(p => p._id.toString() !== userId.toString());
    // Matrimonial extras for the chat screen: the partner's matrimonial profile (header
    // link), blue ticks only on plans with read receipts, archived after marriage
    let matrimonialInfo = null;
    if (matrimonial) {
      const MatrimonialProfile = require('../../models/MatrimonialProfile');
      const partnerProfile = otherParticipant
        ? await MatrimonialProfile.findOne({ userId: otherParticipant._id, isDeleted: false }).select('_id').lean()
        : null;
      matrimonialInfo = {
        partnerProfileId: partnerProfile?._id || null,
        readReceipts: await canSeeReadReceipts(conv, userId),
        isReadOnly: !!conv.isReadOnly
      };
    }

    // Opening the chat marks it seen. Background catch-up fetches pass
    // ?markSeen=false so they don't turn the sender's ticks blue.
    const shouldMarkSeen = req.query.markSeen !== 'false';
    if (shouldMarkSeen) await markConversationSeen(conversationId, userId);

    // Emit seen event via socket to both conversation room & user personal rooms
    const io = getSocketIO(req);
    if (io && shouldMarkSeen) {
      io.to(`conv:${conversationId}`).emit('chat:messages_seen', {
        conversationId,
        seenBy: userId,
        userId
      });
      for (const p of conv.participants) {
        io.to(`user:${(p._id || p).toString()}`).emit('chat:messages_seen', {
          conversationId,
          seenBy: userId,
          userId
        });
      }
    }

    const { messages, total } = await getMessages(conversationId, userId, Number(page), Number(limit));

    res.json({ 
      status: 'success', 
      data: { 
        messages, 
        total, 
        page: Number(page),
        otherUser: otherParticipant || null,
        conversation: conv,
        matrimonial: matrimonialInfo
      }
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Send Message (REST fallback; prefer socket) ──────────────────────────────
exports.sendMessage = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { message, type = 'text', replyTo, mentionedUsers } = req.body;
    const userId = req.user._id;

    const conv = await Conversation.findOne({
      _id: conversationId,
      participants: userId,
      type: { $in: ['member', 'matrimonial'] },
      isDeleted: false
    });
    if (!conv) return res.status(403).json({ status: 'error', message: 'Access denied.' });
    // Matrimonial: chat plan, accepted interest, not archived, within the message limit
    const sendBlock = await matrimonialSendBlock(conv, userId);
    if (sendBlock) return res.status(sendBlock.status).json({ status: 'error', ...sendBlock });
    const chatModule = isMatrimonial(conv) ? 'matrimonial' : 'chat';

    let mediaUrl = null, mediaPublicId = null, msgType = type;
    if (req.file) {
      if (req.file.path) {
        mediaUrl = req.file.path;
      } else if (req.file.buffer) {
        mediaUrl = `data:${req.file.mimetype || 'application/octet-stream'};base64,${req.file.buffer.toString('base64')}`;
      }
      mediaPublicId = req.file.filename || req.file.public_id || null;
      if (req.file.mimetype && req.file.mimetype.startsWith('audio/')) {
        msgType = 'audio';
      } else if (req.file.mimetype && req.file.mimetype.startsWith('image/')) {
        msgType = 'image';
      } else if (req.file.mimetype && req.file.mimetype.startsWith('video/')) {
        msgType = 'video';
      } else {
        msgType = req.body.type === 'video' ? 'video' : 'file';
      }

      // Without cloud storage the file is kept inside the message record, which
      // MongoDB caps at 16 MB — refuse big files clearly instead of failing.
      if (req.file.buffer && req.file.size > 10 * 1024 * 1024) {
        return res.status(413).json({
          status: 'error',
          message: 'This file is too large to send (max 10 MB). Please send a smaller or shorter video.'
        });
      }
    }

    let parsedMetadata = null;
    if (req.body.metadata) {
      try {
        parsedMetadata = typeof req.body.metadata === 'string' ? JSON.parse(req.body.metadata) : req.body.metadata;
      } catch (e) {
        parsedMetadata = null;
      }
    }

    const populatedMsg = await createMessage({
      conversationId,
      senderId: userId,
      type: msgType,
      message: message || '',
      mediaUrl,
      mediaPublicId,
      replyTo: replyTo || null,
      mentionedUsers: mentionedUsers ? (typeof mentionedUsers === 'string' ? JSON.parse(mentionedUsers) : mentionedUsers) : [],
      metadata: parsedMetadata
    });

    // Emit via socket
    const io = getSocketIO(req);
    const otherParticipants = conv.participants.filter(p => p.toString() !== userId.toString());

    // Recipient's app is connected right now → delivered immediately (double grey tick)
    const onlineChecks = await Promise.all(
      otherParticipants.map(async (p) => ((await isUserOnline(io, p.toString())) ? p : null))
    );
    const onlineRecipients = onlineChecks.filter(Boolean);
    const onlineRecipientIds = new Set(onlineRecipients.map(p => p.toString()));
    if (onlineRecipients.length) {
      await Message.updateOne({ _id: populatedMsg._id }, { $addToSet: { deliveredTo: { $each: onlineRecipients } } });
      onlineRecipients.forEach(p => {
        if (!populatedMsg.deliveredTo.some(d => d.toString() === p.toString())) populatedMsg.deliveredTo.push(p);
      });
    }

    if (io) {
      io.to(`conv:${conversationId}`).emit('chat:new_message', populatedMsg);
      for (const pid of otherParticipants) {
        io.to(`user:${pid.toString()}`).emit('chat:new_message', populatedMsg);
      }
    }

    // Offline → bell notification + push; online → push only (their phone may be in a pocket)
    const preview = chatMessagePreview(msgType, message);
    for (const pid of otherParticipants) {
      if (onlineRecipientIds.has(pid.toString())) {
        pushChatMessage({ userId: pid, senderName: req.user.name, preview, conversationId, module: chatModule });
      } else {
        notifyNewMessage(pid, req.user.name, conversationId, chatModule, preview);
      }
    }

    res.status(201).json({ status: 'success', data: { message: populatedMsg } });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Mark Messages as Seen ───────────────────────────────────────────────────
exports.markSeen = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const { messageIds } = req.body;
    const userId = req.user._id;

    const conv = await Conversation.findOne({
      _id: conversationId,
      participants: userId,
      isDeleted: false
    });
    if (!conv) return res.status(403).json({ status: 'error', message: 'Access denied.' });

    if (Array.isArray(messageIds) && messageIds.length > 0) {
      await markMessagesSeen(messageIds, userId);
    } else {
      await markConversationSeen(conversationId, userId);
    }

    // Emit seen event via socket to conv room and all participant user rooms
    const io = getSocketIO(req);
    if (io) {
      io.to(`conv:${conversationId}`).emit('chat:messages_seen', {
        conversationId,
        seenBy: userId,
        userId,
        messageIds
      });
      for (const p of conv.participants) {
        io.to(`user:${p.toString()}`).emit('chat:messages_seen', {
          conversationId,
          seenBy: userId,
          userId,
          messageIds
        });
      }
    }

    res.json({ status: 'success', message: 'Messages marked as seen.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Delete Message ───────────────────────────────────────────────────────────
exports.deleteMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    // Accept deleteFor from query string OR body
    const { deleteFor = 'me' } = { ...req.query, ...req.body };
    const userId = req.user._id;

    const Message = require('../../models/Message');
    const msg = await Message.findOne({ _id: messageId, isDeleted: false });
    if (!msg) return res.status(404).json({ status: 'error', message: 'Message not found.' });

    if (deleteFor === 'everyone') {
      await deleteMessageForEveryone(messageId, userId);

      const io = getSocketIO(req);
      if (io) {
        io.to(`conv:${msg.conversationId}`).emit('chat:message_deleted', {
          messageId,
          conversationId: msg.conversationId
        });
      }
    } else {
      await deleteMessageForMe(messageId, userId);
    }

    res.json({ status: 'success', message: 'Message deleted.' });
  } catch (err) {
    if (err.message?.includes('own messages')) {
      return res.status(403).json({ status: 'error', message: err.message });
    }
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Edit Message ─────────────────────────────────────────────────────────────
exports.editMessage = async (req, res) => {
  try {
    const { messageId } = req.params;
    const { message } = req.body;
    const userId = req.user._id;

    if (!message || !message.trim()) {
      return res.status(400).json({ status: 'error', message: 'Message content is required.' });
    }

    // Matrimonial chats: no edits once archived after marriage or without chat access
    const original = await Message.findById(messageId).select('conversationId').lean();
    const conv = original ? await Conversation.findById(original.conversationId).select('type isReadOnly referenceId').lean() : null;
    if (isMatrimonial(conv)) {
      const block = conv.isReadOnly
        ? { status: 403, code: 'CONVERSATION_ARCHIVED', message: 'This matrimonial conversation has been archived after marriage confirmation. Messages are read-only.' }
        : await matrimonialReadBlock(conv, userId);
      if (block) return res.status(block.status).json({ status: 'error', ...block });
    }

    const updatedMsg = await editMessageService(messageId, userId, message.trim());

    // Emit via socket
    const io = getSocketIO(req);
    if (io) {
      io.to(`conv:${updatedMsg.conversationId}`).emit('chat:message_edited', updatedMsg);
    }

    res.json({ status: 'success', data: { message: updatedMsg } });
  } catch (err) {
    res.status(400).json({ status: 'error', message: err.message });
  }
};

// ─── Clear Chat ───────────────────────────────────────────────────────────────
exports.clearChat = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user._id;

    const conv = await Conversation.findOne({ _id: conversationId, participants: userId });
    if (!conv) return res.status(403).json({ status: 'error', message: 'Access denied.' });

    await clearConversationMessages(conversationId, userId);

    res.json({ status: 'success', message: 'Chat cleared successfully.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};

// ─── Delete Conversation ─────────────────────────────────────────────────────
exports.deleteConversation = async (req, res) => {
  try {
    const { conversationId } = req.params;
    const userId = req.user._id;

    const conv = await Conversation.findOne({ _id: conversationId, participants: userId });
    if (!conv) return res.status(403).json({ status: 'error', message: 'Access denied.' });

    await clearConversationMessages(conversationId, userId);

    res.json({ status: 'success', message: 'Conversation deleted.' });
  } catch (err) {
    res.status(500).json({ status: 'error', message: err.message });
  }
};
