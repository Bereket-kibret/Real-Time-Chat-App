import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { LogOut, MessageSquare, Settings, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useWebSocket } from '../status/WebSocketContext';
import {
  deleteMessage,
  editMessage,
  getConversationId,
  markMessagesDelivered,
  markMessagesRead,
  saveMessage,
  subscribeUserConversationsAndMessages,
  subscribeUsers,
} from '../../services/chatService';
import Avatar from '../../components/Avatar';
import UserList from '../users/UserList';
import ProfileModal from '../users/ProfileModal';
import ChatWindow from './ChatWindow';
import { isFirebaseConfigured } from '../../firebase/config';

export default function ChatLayout() {
  const { user, logout } = useAuth();
  const { connected, onlineUserIds, lastSeenByUser, typingUsers, sendTypingWs } =
    useWebSocket();

  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [pendingMsgsByConv, setPendingMsgsByConv] = useState({});
  const [profileOpen, setProfileOpen] = useState(false);

  // Track in-flight status transitions so snapshots never trigger duplicate writes
  const pendingDeliveredRef = useRef(new Set());
  const pendingReadRef = useRef(new Set());

  // Live subscription to all registered users in Firestore
  useEffect(() => {
    if (!user?.uid) {
      setUsers([]);
      return;
    }
    const unsub = subscribeUsers((list) => {
      setUsers(list);
    });
    return () => unsub();
  }, [user?.uid]);

  // Live subscription to conversations & messages in Firestore (no refresh needed)
  useEffect(() => {
    if (!user?.uid) {
      setMessagesByConv({});
      setPendingMsgsByConv({});
      pendingDeliveredRef.current.clear();
      pendingReadRef.current.clear();
      return;
    }

    const unsub = subscribeUserConversationsAndMessages(
      user.uid,
      (convId, msgs) => {
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: msgs,
        }));
        const syncedIds = new Set(msgs.map((m) => m.id));
        setPendingMsgsByConv((prev) => {
          const pending = prev[convId];
          if (!pending?.length) return prev;
          const remaining = pending.filter((m) => !syncedIds.has(m.id));
          if (remaining.length === pending.length) return prev;
          if (remaining.length === 0) {
            const next = { ...prev };
            delete next[convId];
            return next;
          }
          return { ...prev, [convId]: remaining };
        });
      },
      (removedConvId) => {
        setMessagesByConv((prev) => {
          if (!(removedConvId in prev)) return prev;
          const next = { ...prev };
          delete next[removedConvId];
          return next;
        });
      }
    );

    return () => unsub();
  }, [user?.uid]);

  // Automatically promote incoming messages to 'delivered' or 'read'
  useEffect(() => {
    if (!user?.uid) return;

    for (const [convId, msgs] of Object.entries(messagesByConv)) {
      const toRead = [];
      const toDeliver = [];

      for (const m of msgs) {
        if (m.receiverId !== user.uid) continue;

        if (m.status === 'read') {
          pendingReadRef.current.delete(m.id);
          pendingDeliveredRef.current.delete(m.id);
          continue;
        }

        if (m.status === 'delivered') {
          pendingDeliveredRef.current.delete(m.id);
        }

        const isActiveChat = selectedUserId === m.senderId;
        if (isActiveChat) {
          if (!pendingReadRef.current.has(m.id)) {
            pendingReadRef.current.add(m.id);
            toRead.push(m.id);
          }
        } else if (m.status === 'sent') {
          if (!pendingDeliveredRef.current.has(m.id)) {
            pendingDeliveredRef.current.add(m.id);
            toDeliver.push(m.id);
          }
        }
      }

      if (toRead.length > 0) {
        markMessagesRead(convId, toRead).catch((err) => {
          console.error('Failed to mark messages read:', err);
          for (const id of toRead) pendingReadRef.current.delete(id);
        });
      }

      if (toDeliver.length > 0) {
        markMessagesDelivered(convId, toDeliver).catch((err) => {
          console.error('Failed to mark messages delivered:', err);
          for (const id of toDeliver) pendingDeliveredRef.current.delete(id);
        });
      }
    }
  }, [messagesByConv, selectedUserId, user?.uid]);

  const selectedUser = useMemo(() => {
    const found = users.find((u) => u.uid === selectedUserId);
    if (!found) return null;
    const liveLastSeen = lastSeenByUser[found.uid];
    if (typeof liveLastSeen === 'number' && liveLastSeen > (found.lastSeen || 0)) {
      return { ...found, lastSeen: liveLastSeen };
    }
    return found;
  }, [users, selectedUserId, lastSeenByUser]);

  const activeConversationId = useMemo(() => {
    if (!user?.uid || !selectedUser?.uid) return null;
    return getConversationId(user.uid, selectedUser.uid);
  }, [user?.uid, selectedUser?.uid]);

  const mergedMessagesByConv = useMemo(() => {
    const pendingKeys = Object.keys(pendingMsgsByConv);
    if (pendingKeys.length === 0) return messagesByConv;
    const merged = { ...messagesByConv };
    for (const convId of pendingKeys) {
      const base = merged[convId] || [];
      const baseIds = new Set(base.map((m) => m.id));
      const extras = (pendingMsgsByConv[convId] || []).filter((m) => !baseIds.has(m.id));
      if (extras.length > 0) {
        merged[convId] = [...base, ...extras].sort((a, b) => a.timestamp - b.timestamp);
      }
    }
    return merged;
  }, [messagesByConv, pendingMsgsByConv]);

  const activeMessages = useMemo(
    () => (activeConversationId ? mergedMessagesByConv[activeConversationId] || [] : []),
    [mergedMessagesByConv, activeConversationId]
  );

  const lastMessagesByUser = useMemo(() => {
    const map = {};
    if (!user?.uid) return map;
    for (const u of users) {
      if (u.uid === user.uid) continue;
      const convId = getConversationId(user.uid, u.uid);
      const list = mergedMessagesByConv[convId];
      if (list && list.length > 0) {
        map[u.uid] = list[list.length - 1];
      }
    }
    return map;
  }, [users, user?.uid, mergedMessagesByConv]);

  const unreadCountsByUser = useMemo(() => {
    const map = {};
    if (!user?.uid) return map;
    for (const u of users) {
      if (u.uid === user.uid) continue;
      const convId = getConversationId(user.uid, u.uid);
      const list = mergedMessagesByConv[convId] || [];
      map[u.uid] = list.filter(
        (m) => m.receiverId === user.uid && m.status !== 'read'
      ).length;
    }
    return map;
  }, [users, user?.uid, mergedMessagesByConv]);

  const handleSendMessage = useCallback(
    async (text) => {
      if (!user?.uid || !selectedUser?.uid || !activeConversationId) return;
      const msg = {
        id: crypto.randomUUID(),
        conversationId: activeConversationId,
        senderId: user.uid,
        receiverId: selectedUser.uid,
        text,
        timestamp: Date.now(),
        status: onlineUserIds.has(selectedUser.uid) ? 'delivered' : 'sent',
        edited: false,
        deleted: false,
      };
      setPendingMsgsByConv((prev) => ({
        ...prev,
        [activeConversationId]: [...(prev[activeConversationId] || []), msg],
      }));
      try {
        await saveMessage(msg);
      } catch (err) {
        console.error('Failed to send message:', err);
        setPendingMsgsByConv((prev) => {
          const remaining = (prev[activeConversationId] || []).filter((m) => m.id !== msg.id);
          if (remaining.length === 0) {
            const next = { ...prev };
            delete next[activeConversationId];
            return next;
          }
          return { ...prev, [activeConversationId]: remaining };
        });
      }
    },
    [user?.uid, selectedUser?.uid, activeConversationId, onlineUserIds]
  );

  const handleEditMessage = useCallback(async (msg, newText) => {
    try {
      await editMessage(msg.conversationId, msg.id, newText);
    } catch (err) {
      console.error('Failed to edit message:', err);
    }
  }, []);

  const handleDeleteMessage = useCallback(async (msg) => {
    try {
      await deleteMessage(msg.conversationId, msg.id);
    } catch (err) {
      console.error('Failed to delete message:', err);
    }
  }, []);

  const handleTyping = useCallback(
    (receiverId, isTyping) => {
      if (receiverId) {
        sendTypingWs(receiverId, isTyping);
      }
    },
    [sendTypingWs]
  );

  return (
    <div className="h-screen w-screen flex bg-[#FAF9F6] text-black overflow-hidden">
      {/* Left Sidebar: Users & Profile */}
      <aside
        className={`${
          selectedUser ? 'hidden md:flex' : 'flex'
        } w-full md:w-80 lg:w-96 flex-col border-r border-[#CBD5E1] bg-[#F4F8FB]`}
      >
        {/* App Header */}
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[#DBEAFE] bg-gradient-to-r from-[#EFF6FF] via-white to-[#F0FDF4]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0EA5E9] to-[#4AB943] flex items-center justify-center shadow-sm shadow-[#0EA5E9]/25">
              <MessageSquare className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#1E293B] leading-tight">PulseChat</h1>
              <div className="flex items-center gap-1.5 text-[11px]">
                {connected ? (
                  <span className="inline-flex items-center gap-1 text-[#4AB943] font-medium">
                    <Wifi className="w-3 h-3" /> WS Live
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[#64748B]">
                    <WifiOff className="w-3 h-3" /> Reconnecting
                  </span>
                )}
                <span className="text-[#94A3B8]">•</span>
                <span className="px-1.5 py-0.5 rounded-md bg-[#E0F2FE] text-[#0369A1] font-medium">
                  {isFirebaseConfigured ? 'Firebase' : 'Not Configured'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setProfileOpen(true)}
              title="Edit Profile"
              className="p-2 rounded-xl text-[#64748B] hover:text-[#0284C7] hover:bg-[#E0F2FE] transition cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              onClick={logout}
              title="Logout"
              className="p-2 rounded-xl text-[#64748B] hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Current User Banner */}
        <button
          onClick={() => setProfileOpen(true)}
          className="flex items-center gap-3 px-4 py-3 border-b border-[#DBEAFE] bg-white hover:bg-[#EFF6FF]/60 text-left transition cursor-pointer"
        >
          <Avatar user={user} size="md" showOnline isOnline={connected} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#1E293B] truncate">{user?.displayName}</p>
            <p className="text-xs text-[#64748B] truncate">
              {user?.bio || 'Click to edit profile'}
            </p>
          </div>
        </button>

        {/* Registered Users List */}
        <UserList
          users={users}
          currentUserId={user?.uid}
          selectedUserId={selectedUserId}
          onSelectUser={(u) => setSelectedUserId(u.uid)}
          onlineUserIds={onlineUserIds}
          typingUsers={typingUsers}
          lastMessagesByUser={lastMessagesByUser}
          unreadCountsByUser={unreadCountsByUser}
        />
      </aside>

      {/* Right Pane: Active Private Chat */}
      <main className={`${selectedUser ? 'flex' : 'hidden md:flex'} flex-1 min-w-0`}>
        <ChatWindow
          currentUser={user}
          selectedUser={selectedUser}
          messages={activeMessages}
          isOnline={selectedUser ? onlineUserIds.has(selectedUser.uid) : false}
          isTyping={selectedUser ? Boolean(typingUsers[selectedUser.uid]) : false}
          onSendMessage={handleSendMessage}
          onTyping={handleTyping}
          onEditMessage={handleEditMessage}
          onDeleteMessage={handleDeleteMessage}
          onBackMobile={() => setSelectedUserId(null)}
        />
      </main>

      <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
    </div>
  );
}
