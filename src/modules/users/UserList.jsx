import React, { useMemo, useState } from 'react';
import { Search, Users } from 'lucide-react';
import Avatar from '../../components/Avatar';

export default function UserList({
  users,
  currentUserId,
  selectedUserId,
  onSelectUser,
  onlineUserIds,
  typingUsers,
  lastMessagesByUser,
  unreadCountsByUser,
}) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users
      .filter((u) => u.uid !== currentUserId)
      .filter(
        (u) =>
          !q ||
          (u.displayName || '').toLowerCase().includes(q) ||
          (u.email || '').toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const aTime = lastMessagesByUser[a.uid]?.timestamp || 0;
        const bTime = lastMessagesByUser[b.uid]?.timestamp || 0;
        if (bTime !== aTime) return bTime - aTime;
        const aOnline = onlineUserIds.has(a.uid) ? 1 : 0;
        const bOnline = onlineUserIds.has(b.uid) ? 1 : 0;
        if (bOnline !== aOnline) return bOnline - aOnline;
        return (a.displayName || '').localeCompare(b.displayName || '');
      });
  }, [users, currentUserId, searchQuery, lastMessagesByUser, onlineUserIds]);

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-[#F4F8FB]">
      <div className="p-3 border-b border-[#DBEAFE] bg-[#F4F8FB]">
        <div className="relative">
          <Search className="w-4 h-4 text-[#0284C7] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search users by name..."
            className="w-full bg-white border border-[#CBD5E1] rounded-xl pl-9 pr-3 py-2 text-sm text-[#1E293B] placeholder-[#64748B] focus:outline-none focus:border-[#0EA5E9] focus:ring-1 focus:ring-[#0EA5E9]/30 transition"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-12 px-4 text-[#64748B]">
            <Users className="w-8 h-8 mb-2 text-[#0EA5E9]/60" />
            <p className="text-sm font-medium text-[#1E293B]">No users found</p>
            <p className="text-xs mt-1">
              {searchQuery
                ? 'Try a different name or email.'
                : 'Register another account to start chatting.'}
            </p>
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isOnline = onlineUserIds.has(u.uid);
            const isSelected = selectedUserId === u.uid;
            const isTyping = Boolean(typingUsers[u.uid]);
            const lastMsg = lastMessagesByUser[u.uid];
            const unread = unreadCountsByUser[u.uid] || 0;

            return (
              <button
                key={u.uid}
                onClick={() => onSelectUser(u)}
                className={`w-full flex items-center gap-3 p-3 rounded-xl text-left transition cursor-pointer ${
                  isSelected
                    ? 'bg-gradient-to-r from-[#E0F2FE] to-[#E8F7E6] border border-[#0EA5E9]/60 shadow-sm'
                    : 'bg-white hover:bg-[#EFF6FF] border border-[#E2E8F0]'
                }`}
              >
                <Avatar user={u} size="md" showOnline isOnline={isOnline} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#1E293B] truncate">
                      {u.displayName}
                    </span>
                    {lastMsg && (
                      <span className="text-[11px] text-[#64748B] shrink-0">
                        {new Date(lastMsg.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-xs truncate text-[#64748B]">
                      {isTyping ? (
                        <span className="text-[#0284C7] font-medium">typing...</span>
                      ) : lastMsg ? (
                        lastMsg.deleted ? (
                          <span className="italic text-[#64748B]">Message deleted</span>
                        ) : (
                          lastMsg.text
                        )
                      ) : (
                        <span className="text-[#64748B]">Start a conversation</span>
                      )}
                    </p>
                    {unread > 0 && (
                      <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#0EA5E9] text-white text-[11px] font-semibold flex items-center justify-center shrink-0">
                        {unread}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
