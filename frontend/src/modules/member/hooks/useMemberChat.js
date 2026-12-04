/**
 * useMemberChat.js
 * State management hook for 1-to-1 Community Member Chat.
 * Handles conversation list, messages, and real-time socket updates.
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { memberChatService } from '../../../core/api/memberChatService';
import { useChatSocket } from './useChatSocket';
import { useAuth } from '../../../core/auth/useAuth';

/**
 * For the conversation list (ChatListPage)
 */
export const useMemberConversations = () => {
  const [conversations, setConversations] = useState([]);
  const [loading, setLoading]             = useState(false);
  const [error, setError]                 = useState(null);
  const { user } = useAuth();

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await memberChatService.getConversations();
      setConversations(res.data?.data?.conversations || []);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load chats.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  // Socket: update conversation list when a new message arrives (bring to top)
  const { isConnected } = useChatSocket({
    onNewMessage: (msg) => {
      setConversations(prev => {
        const convId = msg.conversationId?.toString();
        const idx = prev.findIndex(c => c._id === convId);
        const preview = msg.message || (msg.type === 'image' ? '📷 Photo' : msg.type === 'video' ? '🎥 Video' : msg.type === 'file' ? '📎 File' : '💬 Message');
        const msgTime = msg.createdAt || new Date().toISOString();

        if (idx === -1) {
          // Construct new conversation entry locally from socket payload
          const sender = typeof msg.senderId === 'object' && msg.senderId?.name ? msg.senderId : null;
          const myProfile = user ? { _id: user.id || user._id, name: user.name, avatar: user.avatar } : null;
          const participants = [];
          if (sender) participants.push(sender);
          if (myProfile && (!sender || sender._id?.toString() !== myProfile._id?.toString())) {
            participants.push(myProfile);
          }

          const newConversation = {
            _id: convId,
            lastMessageAt: msgTime,
            lastMessagePreview: preview,
            unreadCount: msg.senderId?._id?.toString() !== (user?.id || user?._id)?.toString() ? 1 : 0,
            participants,
            createdAt: msgTime,
            updatedAt: msgTime
          };
          return [newConversation, ...prev];
        }

        const updated = {
          ...prev[idx],
          lastMessageAt: msgTime,
          lastMessagePreview: preview,
          unreadCount: msg.senderId?._id?.toString() !== (user?.id || user?._id)?.toString() 
            ? (prev[idx].unreadCount || 0) + 1 
            : prev[idx].unreadCount || 0
        };
        const rest = prev.filter((_, i) => i !== idx);
        return [updated, ...rest];
      });
    }
  });

  const openConversation = useCallback(async (targetUserId) => {
    const res = await memberChatService.openConversation(targetUserId);
    return res.data?.data;
  }, []);

  return { conversations, loading, error, refresh: fetch, openConversation, isConnected };
};

/**
 * For the chat room (ChatRoomPage) — loads and manages messages for one conversation
 */
export const useMemberChat = (conversationId) => {
  const [messages, setMessages]     = useState([]);
  const [loading, setLoading]       = useState(false);
  const [sending, setSending]       = useState(false);
  const [error, setError]           = useState(null);
  const [typingUsers, setTypingUsers] = useState([]);
  const [hasMore, setHasMore]       = useState(false);
  const [page, setPage]             = useState(1);
  const [otherUser, setOtherUser]   = useState(null);
  // Matrimonial chats only: { partnerProfileId, readReceipts, isReadOnly }
  const [matrimonial, setMatrimonial] = useState(null);
  const [errorCode, setErrorCode]   = useState(null);
  const { user } = useAuth();
  const LIMIT = 50;

  // ── Load messages ──────────────────────────────────────────────────────────
  const fetchMessages = useCallback(async (pageNum = 1, prepend = false) => {
    if (!conversationId) return;
    setLoading(true);
    try {
      // Opening the chat in a background tab must not mark it seen
      // Never mark seen while loading — the chat page first finds the unread messages
      // (to open at the first one), then marks them seen itself.
      const params = { page: pageNum, limit: LIMIT, markSeen: 'false' };
      const res = await memberChatService.getMessages(conversationId, params);
      const fetched   = res.data?.data?.messages || [];
      const total     = res.data?.data?.total || 0;
      const targetUser = res.data?.data?.otherUser;
      if (targetUser) setOtherUser(targetUser);
      if (pageNum === 1) setMatrimonial(res.data?.data?.matrimonial || null);
      setMessages(prev => prepend ? [...fetched, ...prev] : fetched);
      setHasMore(total > pageNum * LIMIT);
      setPage(pageNum);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to load messages.');
      setErrorCode(err.response?.data?.code || null);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    setMessages([]);
    setPage(1);
    fetchMessages(1);
  }, [conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadOlderMessages = useCallback(() => {
    if (hasMore && !loading) fetchMessages(page + 1, true);
  }, [fetchMessages, hasMore, loading, page]);

  // ── Socket integration ────────────────────────────────────────────────────
  const { startTyping, stopTyping, markSeen, isConnected, isUserOnline } = useChatSocket({
    conversationId,
    markSeenOnJoin: false,

    onNewMessage: (msg) => {
      const incomingConvId = (msg.conversationId?._id || msg.conversationId)?.toString();
      const currentConvId = (conversationId?._id || conversationId)?.toString();
      if (!incomingConvId || !currentConvId || incomingConvId !== currentConvId) return;
      const currentUserId = (user?.id || user?._id)?.toString();

      setMessages(prev => {
        // Direct deduplication check by _id
        if (prev.some(m => m._id?.toString() === msg._id?.toString())) return prev;

        // If the socket message is from the current user, check if there's a pending optimistic temp_ message to replace
        const msgSenderId = (msg.senderId?._id || msg.senderId?.id || msg.senderId)?.toString();
        if (msgSenderId && currentUserId && msgSenderId === currentUserId) {
          const tempIndex = prev.findIndex(m => typeof m._id === 'string' && m._id.startsWith('temp_'));
          if (tempIndex !== -1) {
            const updated = [...prev];
            updated[tempIndex] = { ...msg, status: 'sent' };
            return updated;
          }
        }

        return [...prev, msg];
      });

      // Auto mark as seen if message is from another user — only while the chat is on screen
      const msgSenderId = (msg.senderId?._id || msg.senderId?.id || msg.senderId)?.toString();
      const onScreen = typeof document === 'undefined' || document.visibilityState === 'visible';
      if (msgSenderId && currentUserId && msgSenderId !== currentUserId && onScreen) {
        markSeen([msg._id]);
      }
    },

    onUserTyping: ({ userId: typingUserId, conversationId: cId }) => {
      const incomingCId = (cId?._id || cId)?.toString();
      const currentConvId = (conversationId?._id || conversationId)?.toString();
      if (incomingCId !== currentConvId) return;
      setTypingUsers(prev =>
        prev.includes(typingUserId?.toString()) ? prev : [...prev, typingUserId?.toString()]
      );
    },

    onUserStoppedTyping: ({ userId: typingUserId, conversationId: cId }) => {
      const incomingCId = (cId?._id || cId)?.toString();
      const currentConvId = (conversationId?._id || conversationId)?.toString();
      if (incomingCId !== currentConvId) return;
      setTypingUsers(prev => prev.filter(id => id !== typingUserId?.toString()));
    },

    onMessageDeleted: ({ messageId, conversationId: cId }) => {
      if (cId !== conversationId) return;
      setMessages(prev => prev.map(m =>
        m._id === messageId
          ? { ...m, isDeleted: true, type: 'deleted', message: 'This message was deleted' }
          : m
      ));
    },

    onMessageEdited: (updatedMsg) => {
      const cId = updatedMsg.conversationId?._id || updatedMsg.conversationId;
      if (cId?.toString() !== conversationId?.toString()) return;
      setMessages(prev => prev.map(m =>
        m._id === updatedMsg._id ? { ...m, ...updatedMsg } : m
      ));
    },

    onMessagesSeen: ({ userId: seenByUserId, messageIds, conversationId: seenConvId }) => {
      // Events for other chats arrive here too (personal room): ignore them, or opening
      // one chat could turn this chat's ticks blue
      if (seenConvId && seenConvId.toString() !== conversationId?.toString()) return;
      setMessages(prev => prev.map(m =>
        (!messageIds || messageIds.includes(m._id))
          ? {
              ...m,
              seenBy: [
                ...(m.seenBy || []).filter(s => (s.userId?._id || s.userId || s)?.toString() !== seenByUserId?.toString()),
                { userId: seenByUserId, seenAt: new Date().toISOString() }
              ]
            }
          : m
      ));
    },

    onMessagesDelivered: ({ userId: deliveredTo, conversationId: cId }) => {
      if (cId && cId.toString() !== conversationId?.toString()) return;
      const who = deliveredTo?.toString();
      setMessages(prev => prev.map(m => {
        const sender = (m.senderId?._id || m.senderId)?.toString();
        if (!who || sender === who) return m; // my own messages aren't "delivered to me"
        const already = (m.deliveredTo || []).some(d => (d?._id || d)?.toString() === who);
        return already ? m : { ...m, deliveredTo: [...(m.deliveredTo || []), who] };
      }));
    },

    // Back online / back in the app: pull in messages that never arrived live
    onReconnect: async () => {
      if (!conversationId) return;
      try {
        const res = await memberChatService.getMessages(conversationId, { page: 1, limit: LIMIT, markSeen: 'false' });
        const fetched = res.data?.data?.messages || [];
        setMessages(prev => {
          const temps = prev.filter(m => typeof m._id === 'string' && m._id.startsWith('temp_'));
          const byId = new Map(prev.filter(m => !temps.includes(m)).map(m => [m._id?.toString(), m]));
          fetched.forEach(m => byId.set(m._id?.toString(), { ...(byId.get(m._id?.toString()) || {}), ...m }));
          const merged = [...byId.values()].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
          return [...merged, ...temps];
        });
      } catch {
        /* next reconnect / focus will retry */
      }
    }
  });

  // ── Send message ───────────────────────────────────────────────────────────
  const sendMessage = useCallback(async ({ text, imageFile, videoFile, audioBlob, file, replyTo, metadata }) => {
    if (!conversationId) return;
    setSending(true);

    // Optimistic update
    const tempId = `temp_${Date.now()}`;
    const userId = user?.id || user?._id;
    if (!userId) return;

    let optimisticType = 'text';
    let optimisticMediaUrl = null;

    if (imageFile) {
      optimisticType = 'image';
      optimisticMediaUrl = URL.createObjectURL(imageFile);
    } else if (videoFile) {
      optimisticType = 'video';
      optimisticMediaUrl = URL.createObjectURL(videoFile);
    } else if (audioBlob) {
      optimisticType = 'audio';
      optimisticMediaUrl = URL.createObjectURL(audioBlob);
    } else if (file) {
      optimisticType = 'file';
      optimisticMediaUrl = null;
    }

    const optimistic = {
      _id: tempId,
      conversationId,
      senderId: { _id: userId, name: user.name, avatar: user.avatar },
      message: text || '',
      type: optimisticType,
      mediaUrl: optimisticMediaUrl,
      replyTo: replyTo || null,
      metadata: metadata || null,
      createdAt: new Date().toISOString(),
      status: 'sending',
      seenBy: [],
      deliveredTo: []
    };
    setMessages(prev => [...prev, optimistic]);

    try {
      let res;
      if (imageFile || videoFile || audioBlob || file) {
        const formData = new FormData();
        if (text) formData.append('message', text);
        if (imageFile) formData.append('photo', imageFile);
        if (videoFile) { formData.append('photo', videoFile); formData.append('type', 'video'); }
        if (audioBlob) formData.append('photo', audioBlob, `voice_${Date.now()}.webm`);
        if (file) formData.append('photo', file);
        if (replyTo) formData.append('replyTo', replyTo);
        if (metadata) formData.append('metadata', JSON.stringify(metadata));
        res = await memberChatService.sendMediaMessage(conversationId, formData);
      } else {
        res = await memberChatService.sendMessage(conversationId, {
          message: text,
          type: 'text',
          replyTo: replyTo || undefined,
          metadata: metadata || undefined
        });
      }

      const saved = res.data?.data?.message;
      if (saved && saved._id) {
        setMessages(prev => {
          const alreadyHasReal = prev.some(m => m._id === saved._id);
          if (alreadyHasReal) {
            return prev.filter(m => m._id !== tempId);
          } else {
            return prev.map(m => m._id === tempId ? { ...saved, status: 'sent' } : m);
          }
        });
      }
    } catch (err) {
      // Mark as failed
      setMessages(prev => prev.map(m => m._id === tempId ? { ...m, status: 'failed' } : m));
      throw err;
    } finally {
      setSending(false);
    }
  }, [conversationId, user]);

  // ── Edit message ───────────────────────────────────────────────────────────
  const editMessage = useCallback(async (messageId, newText) => {
    const res = await memberChatService.editMessage(messageId, newText);
    const updated = res.data?.data?.message;
    if (updated) {
      setMessages(prev => prev.map(m => m._id === messageId ? { ...m, ...updated } : m));
    }
    return updated;
  }, []);

  // ── Delete message ─────────────────────────────────────────────────────────
  const deleteMessage = useCallback(async (messageId, deleteFor = 'me') => {
    await memberChatService.deleteMessage(messageId, deleteFor);
    if (deleteFor === 'everyone') {
      setMessages(prev => prev.map(m =>
        m._id === messageId
          ? { ...m, isDeleted: true, type: 'deleted', message: 'This message was deleted' }
          : m
      ));
    } else {
      setMessages(prev => prev.filter(m => m._id !== messageId));
    }
  }, []);

  // ── Clear chat ─────────────────────────────────────────────────────────────
  const clearChat = useCallback(async () => {
    if (!conversationId) return;
    await memberChatService.clearChat(conversationId);
    setMessages([]);
  }, [conversationId]);

  // ── Delete conversation ────────────────────────────────────────────────────
  const deleteConversation = useCallback(async () => {
    if (!conversationId) return;
    await memberChatService.deleteConversation(conversationId);
    setMessages([]);
  }, [conversationId]);

  return {
    messages,
    otherUser,
    matrimonial,
    errorCode,
    loading,
    sending,
    error,
    hasMore,
    typingUsers,
    isConnected,
    isUserOnline,
    loadOlderMessages,
    sendMessage,
    editMessage,
    deleteMessage,
    clearChat,
    deleteConversation,
    startTyping,
    stopTyping,
    markSeen
  };
};

export default useMemberChat;
