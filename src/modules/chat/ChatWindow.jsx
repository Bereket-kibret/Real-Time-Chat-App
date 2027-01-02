import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Search, MessageSquareDashed } from 'lucide-react';
import Avatar from '../../components/Avatar';
import { OnlineBadge, TypingIndicator } from '../status/StatusIndicator';
import MessageItem from '../messages/MessageItem';
import MessageSearchBar from '../messages/MessageSearchBar';
import MessageInput from './MessageInput';

function formatDateHeader(timestamp) {
  const d = new Date(timestamp);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);

  if (d.toDateString() === today.toDateString()) return 'Today';
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function ChatWindow({
  currentUser,
  selectedUser,
  messages,
  isOnline,
  isTyping,
  onSendMessage,
  onTyping,
  onEditMessage,
  onDeleteMessage,
  onBackMobile,
}) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [editingMessage, setEditingMessage] = useState(null);
  const bottomRef = useRef(null);

  const selectedUid = selectedUser?.uid || null;

  // Reset search & editing state when switching conversations
  useEffect(() => {
    setSearchOpen(false);
    setSearchQuery('');
    setEditingMessage(null);
  }, [selectedUid]);

  useEffect(() => {
    if (!searchQuery) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, isTyping, selectedUid, searchQuery]);

  const handleTypingForActiveUser = useCallback(
    (typing) => {
      if (selectedUid) onTyping(selectedUid, typing);
    },
    [selectedUid, onTyping]
  );

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return messages;
    return messages.filter(
      (m) => !m.deleted && (m.text || '').toLowerCase().includes(q)
    );
  }, [messages, searchQuery]);

  if (!selectedUser) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#1D4ED8] via-[#60A5FA] to-[#F8FAFC]">
        <div className="bg-white/95 border border-[#0EA5E9]/25 rounded-2xl p-8 shadow-xl flex flex-col items-center max-w-sm">
          <div className="w-16 h-16 rounded-2xl bg-[#E0F2FE] border border-[#38BDF8] flex items-center justify-center mb-4 shadow-sm">
            <MessageSquareDashed className="w-8 h-8 text-[#0284C7]" />
          </div>
          <h3 className="text-lg font-semibold text-black">Select a conversation</h3>
          <p className="text-sm text-[#475569] mt-1">
            Choose a registered user from the sidebar to view chat history and exchange real-time private messages.
          </p>
        </div>
      </div>
    );
  }

  // Group messages with date dividers
  let lastDateLabel = null;

  return (
    <div className="flex-1 flex flex-col min-w-0 h-full bg-gradient-to-br from-[#1D4ED8] via-[#60A5FA] to-[#F8FAFC]">
      {/* Chat Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#3E2723]/15 bg-white">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onBackMobile}
            className="md:hidden p-1.5 -ml-1 rounded-lg text-[#4E342E] hover:text-black hover:bg-[#FAF9F6] cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <Avatar user={selectedUser} size="md" showOnline isOnline={isOnline} />
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-black truncate">
              {selectedUser.displayName}
            </h3>
            <OnlineBadge isOnline={isOnline} lastSeen={selectedUser.lastSeen} />
          </div>
        </div>

        <button
          onClick={() => {
            setSearchOpen((prev) => !prev);
            if (searchOpen) setSearchQuery('');
          }}
          title="Search messages"
          className={`p-2 rounded-xl transition cursor-pointer ${
            searchOpen
              ? 'bg-[#DCFCE7] text-[#3E2723] border border-[#81C784]'
              : 'text-[#4E342E] hover:text-black hover:bg-[#FAF9F6]'
          }`}
        >
          <Search className="w-4 h-4" />
        </button>
      </div>

      {/* Message Search Bar */}
      {searchOpen && (
        <MessageSearchBar
          query={searchQuery}
          onChange={setSearchQuery}
          matchCount={filteredMessages.length}
          onClose={() => {
            setSearchOpen(false);
            setSearchQuery('');
          }}
        />
      )}

      {/* Messages History */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
        {filteredMessages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center py-12">
            <p className="text-sm px-4 py-2 rounded-xl bg-white/90 text-black shadow-sm">
              {searchQuery
                ? 'No messages match your search.'
                : `No messages yet with ${selectedUser.displayName}. Say hello!`}
            </p>
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const dateLabel = formatDateHeader(msg.timestamp);
            const showDate = dateLabel !== lastDateLabel;
            lastDateLabel = dateLabel;

            return (
              <React.Fragment key={msg.id}>
                {showDate && (
                  <div className="flex justify-center my-3">
                    <span className="px-3 py-1 rounded-full bg-white border border-[#3E2723]/20 text-[11px] font-medium text-[#3E2723]">
                      {dateLabel}
                    </span>
                  </div>
                )}
                <MessageItem
                  message={msg}
                  isOwn={msg.senderId === currentUser.uid}
                  searchQuery={searchQuery}
                  onStartEdit={(m) => setEditingMessage(m)}
                  onDelete={onDeleteMessage}
                />
              </React.Fragment>
            );
          })
        )}

        {isTyping && <TypingIndicator userName={selectedUser.displayName} />}
        <div ref={bottomRef} />
      </div>

      {/* Message Composer */}
      <MessageInput
        key={selectedUid}
        onSend={onSendMessage}
        onTyping={handleTypingForActiveUser}
        editingMessage={editingMessage}
        onCancelEdit={() => setEditingMessage(null)}
        onSaveEdit={(msg, newText) => {
          onEditMessage(msg, newText);
          setEditingMessage(null);
        }}
      />
    </div>
  );
}
