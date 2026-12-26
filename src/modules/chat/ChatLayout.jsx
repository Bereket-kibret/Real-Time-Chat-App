import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { LogOut, MessageSquare, Settings, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useWebSocket } from '../status/WebSocketContext';
import {
  deleteMessage,
  editMessage,
  fetchAllMessagesForUser,
  fetchUsers,
  getConversationId,
  markMessagesRead,
  saveMessage,
  subscribeUsers,
} from '../../services/chatService';
import Avatar from '../../components/Avatar';
import UserList from '../users/UserList';
import ProfileModal from '../users/ProfileModal';
import ChatWindow from './ChatWindow';
import { isFirebaseConfigured } from '../../firebase/config';

export default function ChatLayout() {
  const { user, logout } = useAuth();
  const {
    connected,
    onlineUserIds,
    typingUsers,
    subscribe,
    sendMessageWs,
    sendTypingWs,
    sendReadReceiptWs,
    sendEditWs,
    sendDeleteWs,
  } = useWebSocket();

  const [users, setUsers] = useState([]);
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [messagesByConv, setMessagesByConv] = useState({});
  const [profileOpen, setProfileOpen] = useState(false);

  // Load users and subscribe to updates
  useEffect(() => {
    const unsub = subscribeUsers((list) => {
      setUsers(list);
    });
    return () => unsub();
  }, []);

  // Load all existing chat history for the signed-in user
  useEffect(() => {
    if (!user?.uid) return;
    fetchAllMessagesForUser(user.uid)
      .then((allMsgs) => {
        const grouped = {};
        for (const m of allMsgs) {
          if (!grouped[m.conversationId]) grouped[m.conversationId] = [];
          grouped[m.conversationId].push(m);
        }
        for (const convId of Object.keys(grouped)) {
          grouped[convId].sort((a, b) => a.timestamp - b.timestamp);
        }
        setMessagesByConv(grouped);
      })
      .catch(console.error);
  }, [user?.uid]);

  // Subscribe to real-time WebSocket events
  useEffect(() => {
    const unsub = subscribe((event) => {
      switch (event.type) {
        case 'new_message': {
          const msg = event.message;
          setMessagesByConv((prev) => {
            const list = prev[msg.conversationId] || [];
            if (list.some((m) => m.id === msg.id)) return prev;
            return {
              ...prev,
              [msg.conversationId]: [...list, msg],
            };
          });

          // If this conversation is currently open and we are the receiver, mark as read immediately
          if (
            user?.uid &&
            msg.receiverId === user.uid &&
            selectedUserId === msg.senderId
          ) {
            markMessagesRead(msg.conversationId, [msg.id]).catch(console.error);
            sendReadReceiptWs(msg.conversationId, msg.senderId, [msg.id]);
            setMessagesByConv((prev) => ({
              ...prev,
              [msg.conversationId]: (prev[msg.conversationId] || []).map((m) =>
                m.id === msg.id ? { ...m, status: 'read' } : m
              ),
            }));
          }
          break;
        }

        case 'message_status': {
          const { conversationId, messageId, status } = event;
          setMessagesByConv((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] || []).map((m) =>
              m.id === messageId ? { ...m, status } : m
            ),
          }));
          break;
        }

        case 'message_status_batch': {
          const { conversationId, messageIds, status } = event;
          const idSet = new Set(messageIds);
          setMessagesByConv((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] || []).map((m) =>
              idSet.has(m.id) ? { ...m, status } : m
            ),
          }));
          break;
        }

        case 'message_edited': {
          const { conversationId, messageId, text, editedAt } = event;
          setMessagesByConv((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] || []).map((m) =>
              m.id === messageId ? { ...m, text, edited: true, editedAt } : m
            ),
          }));
          break;
        }

        case 'message_deleted': {
          const { conversationId, messageId } = event;
          setMessagesByConv((prev) => ({
            ...prev,
            [conversationId]: (prev[conversationId] || []).map((m) =>
              m.id === messageId
                ? { ...m, deleted: true, text: 'This message was deleted' }
                : m
            ),
          }));
          break;
        }

        case 'user_updated': {
          const updated = event.user;
          setUsers((prev) => {
            const exists = prev.some((u) => u.uid === updated.uid);
            if (!exists) return [...prev, updated];
            return prev.map((u) => (u.uid === updated.uid ? updated : u));
          });
          break;
        }

        case 'users_changed': {
          fetchUsers().then(setUsers).catch(console.error);
          break;
        }

        default:
          break;
      }
    });
    return () => unsub();
  }, [subscribe, user?.uid, selectedUserId, sendReadReceiptWs]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUserId) || null,
    [users, selectedUserId]
  );

  const activeConversationId = useMemo(() => {
    if (!user?.uid || !selectedUser?.uid) return null;
    return getConversationId(user.uid, selectedUser.uid);
  }, [user?.uid, selectedUser?.uid]);

  const activeMessages = useMemo(
    () => (activeConversationId ? messagesByConv[activeConversationId] || [] : []),
    [messagesByConv, activeConversationId]
  );

  // Mark unread messages as read when opening a conversation
  useEffect(() => {
    if (!user?.uid || !selectedUser?.uid || !activeConversationId) return;
    const unreadIds = activeMessages
      .filter((m) => m.receiverId === user.uid && m.status !== 'read')
      .map((m) => m.id);

    if (unreadIds.length > 0) {
      markMessagesRead(activeConversationId, unreadIds).catch(console.error);
      sendReadReceiptWs(activeConversationId, selectedUser.uid, unreadIds);
      const idSet = new Set(unreadIds);
      setMessagesByConv((prev) => ({
        ...prev,
        [activeConversationId]: (prev[activeConversationId] || []).map((m) =>
          idSet.has(m.id) ? { ...m, status: 'read' } : m
        ),
      }));
    }
  }, [activeConversationId, selectedUser?.uid, user?.uid, activeMessages, sendReadReceiptWs]);

  const lastMessagesByUser = useMemo(() => {
    const map = {};
    if (!user?.uid) return map;
    for (const u of users) {
      if (u.uid === user.uid) continue;
      const convId = getConversationId(user.uid, u.uid);
      const list = messagesByConv[convId];
      if (list && list.length > 0) {
        map[u.uid] = list[list.length - 1];
      }
    }
    return map;
  }, [users, user?.uid, messagesByConv]);

  const unreadCountsByUser = useMemo(() => {
    const map = {};
    if (!user?.uid) return map;
    for (const u of users) {
      if (u.uid === user.uid) continue;
      const convId = getConversationId(user.uid, u.uid);
      const list = messagesByConv[convId] || [];
      map[u.uid] = list.filter(
        (m) => m.receiverId === user.uid && m.status !== 'read'
      ).length;
    }
    return map;
  }, [users, user?.uid, messagesByConv]);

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

      setMessagesByConv((prev) => ({
        ...prev,
        [activeConversationId]: [...(prev[activeConversationId] || []), msg],
      }));

      sendMessageWs(msg);
      await saveMessage(msg);
    },
    [user?.uid, selectedUser?.uid, activeConversationId, onlineUserIds, sendMessageWs]
  );

  const handleEditMessage = useCallback(
    async (msg, newText) => {
      if (!selectedUser?.uid) return;
      const { editedAt } = await editMessage(msg.conversationId, msg.id, newText);
      setMessagesByConv((prev) => ({
        ...prev,
        [msg.conversationId]: (prev[msg.conversationId] || []).map((m) =>
          m.id === msg.id ? { ...m, text: newText, edited: true, editedAt } : m
        ),
      }));
      sendEditWs({
        conversationId: msg.conversationId,
        messageId: msg.id,
        senderId: msg.senderId,
        receiverId: msg.receiverId,
        text: newText,
        editedAt,
      });
    },
    [selectedUser?.uid, sendEditWs]
  );

  const handleDeleteMessage = useCallback(
    async (msg) => {
      await deleteMessage(msg.conversationId, msg.id);
      setMessagesByConv((prev) => ({
        ...prev,
        [msg.conversationId]: (prev[msg.conversationId] || []).map((m) =>
          m.id === msg.id
            ? { ...m, deleted: true, text: 'This message was deleted' }
            : m
        ),
      }));
      sendDeleteWs({
        conversationId: msg.conversationId,
        messageId: msg.id,
        senderId: msg.senderId,
        receiverId: msg.receiverId,
      });
    },
    [sendDeleteWs]
  );

  const handleTyping = useCallback(
    (isTyping) => {
      if (selectedUser?.uid) {
        sendTypingWs(selectedUser.uid, isTyping);
      }
    },
    [selectedUser?.uid, sendTypingWs]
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
                  {isFirebaseConfigured ? 'Firebase' : 'Local Mode'}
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
