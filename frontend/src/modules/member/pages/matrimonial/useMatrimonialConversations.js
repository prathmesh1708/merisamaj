import { useState, useEffect, useCallback, useRef } from 'react';
import { matrimonialChatService } from '../../../../core/api/matrimonialService';
import { useAuth } from '../../../../core/auth/useAuth';
import { useChatSocket } from '../../hooks/useChatSocket';

const idOf = (v) => String(v?._id || v || '');

// Same words the server stores as the conversation's preview
const PREVIEW_BY_TYPE = {
  image: '📷 Photo',
  video: '🎥 Video',
  audio: '🎤 Voice message',
  voice: '🎤 Voice message',
  file: '📎 File',
  deleted: '🗑️ This message was deleted'
};

/** Text of the last message in a list row ('' = nothing sent yet) */
export const previewOf = (conv) => {
  const last = conv.lastMessageId;
  if (last && typeof last === 'object') return PREVIEW_BY_TYPE[last.type] || last.message || conv.lastMessagePreview || '';
  return conv.lastMessagePreview || '';
};

/** A message arrived: new preview, unread +1 (theirs) or a tick (mine), row moves to the top */
export const applyNewMessage = (list, msg, myId) => {
  const row = list.find(c => idOf(c) === idOf(msg.conversationId));
  if (!row) return list;
  const senderId = idOf(msg.senderId);
  const mine = senderId === myId;
  const reachedThem = (msg.deliveredTo || []).some(d => idOf(d) !== myId);
  const updated = {
    ...row,
    lastMessageId: { _id: msg._id, type: msg.type, message: msg.message, senderId, createdAt: msg.createdAt },
    lastMessageAt: msg.createdAt,
    lastMessageStatus: mine ? (reachedThem ? 'delivered' : 'sent') : null,
    unreadCount: (Number(row.unreadCount) || 0) + (mine ? 0 : 1)
  };
  return [updated, ...list.filter(c => c !== row)];
};

/** The other person's phone received my messages: ✓ → ✓✓ */
export const applyDelivered = (list, { conversationId, userId }, myId) => {
  if (!userId || idOf(userId) === myId) return list;
  return list.map(c => (idOf(c) === idOf(conversationId) && c.lastMessageStatus === 'sent'
    ? { ...c, lastMessageStatus: 'delivered' } : c));
};

/** I read the chat: unread is cleared. They read it: my ticks turn blue (if the plan shows read receipts) */
export const applySeen = (list, { conversationId, userId }, myId) => list.map(c => {
  if (idOf(c) !== idOf(conversationId)) return c;
  if (idOf(userId) === myId) return { ...c, unreadCount: 0 };
  return c.lastMessageStatus
    ? { ...c, lastMessageStatus: c.readReceipts === false ? 'delivered' : 'seen' } : c;
});

/**
 * The Matrimonial → Chat list, kept up to date live: new messages, ✓ / ✓✓ / blue ✓✓ and
 * unread counts. `unreadTotal` is the red number on the Chat tab.
 */
export const useMatrimonialConversations = () => {
  const { user } = useAuth();
  const myId = idOf(user?._id || user?.id);
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const listRef = useRef([]);
  const countedRef = useRef(new Set());  // the server sends each message twice (chat room + my room)
  const otherChatsRef = useRef(new Set()); // community and group chats, not part of this list

  const update = useCallback((change) => {
    listRef.current = change(listRef.current);
    setConversations(listRef.current);
  }, []);

  const refresh = useCallback(async () => {
    if (!myId) return false;
    try {
      const res = await matrimonialChatService.getConversations();
      update(() => res.data?.data?.conversations || []);
      return true;
    } catch (err) {
      console.error('Could not load matrimonial chats:', err);
      return false;
    } finally {
      setLoading(false);
    }
  }, [myId, update]);

  useEffect(() => { refresh(); }, [refresh]);

  useChatSocket({
    onNewMessage: async (msg) => {
      const msgId = idOf(msg);
      if (countedRef.current.has(msgId)) return;
      countedRef.current.add(msgId);
      const convId = idOf(msg.conversationId);
      if (listRef.current.some(c => idOf(c) === convId)) {
        update(list => applyNewMessage(list, msg, myId));
      } else if (!otherChatsRef.current.has(convId)) {
        // A chat that just started, or a community/group chat: the server knows which
        const loaded = await refresh();
        if (loaded && !listRef.current.some(c => idOf(c) === convId)) otherChatsRef.current.add(convId);
      }
    },
    onMessagesDelivered: (data) => update(list => applyDelivered(list, data, myId)),
    onMessagesSeen: (data) => update(list => applySeen(list, data, myId)),
    onReconnect: refresh // back online, or the app was reopened
  });

  const unreadTotal = conversations.reduce((sum, c) => sum + (Number(c.unreadCount) || 0), 0);
  return { conversations, loading, unreadTotal, refresh };
};
