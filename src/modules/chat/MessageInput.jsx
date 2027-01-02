import React, { useEffect, useRef, useState } from 'react';
import { Send, X, Pencil } from 'lucide-react';

export default function MessageInput({
  onSend,
  onTyping,
  editingMessage,
  onCancelEdit,
  onSaveEdit,
  disabled,
}) {
  const [text, setText] = useState('');
  const typingTimeoutRef = useRef(null);
  const isTypingRef = useRef(false);
  const onTypingRef = useRef(onTyping);
  const inputRef = useRef(null);

  useEffect(() => {
    onTypingRef.current = onTyping;
  }, [onTyping]);

  useEffect(() => {
    if (editingMessage) {
      setText(editingMessage.text);
      inputRef.current?.focus();
    } else {
      setText('');
    }
  }, [editingMessage]);

  // Clear typing timer and remote typing flag on unmount or chat switch
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = null;
      }
      if (isTypingRef.current) {
        isTypingRef.current = false;
        onTypingRef.current(false);
      }
    };
  }, []);

  const stopTyping = () => {
    if (isTypingRef.current) {
      isTypingRef.current = false;
      onTypingRef.current(false);
    }
    if (typingTimeoutRef.current) {
      clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = null;
    }
  };

  const handleChange = (e) => {
    const val = e.target.value;
    setText(val);

    if (!editingMessage) {
      if (val.trim()) {
        if (!isTypingRef.current) {
          isTypingRef.current = true;
          onTypingRef.current(true);
        }
        if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
        typingTimeoutRef.current = setTimeout(() => {
          stopTyping();
        }, 1500);
      } else {
        stopTyping();
      }
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || disabled) return;

    if (editingMessage) {
      onSaveEdit(editingMessage, trimmed);
      setText('');
      return;
    }

    stopTyping();
    onSend(trimmed);
    setText('');
  };

  return (
    <div className="border-t border-[#3E2723]/15 bg-white">
      {editingMessage && (
        <div className="flex items-center justify-between px-4 py-2 bg-[#DCFCE7] border-b border-[#81C784] text-xs">
          <div className="flex items-center gap-2 text-black truncate">
            <Pencil className="w-3.5 h-3.5 shrink-0 text-[#3E2723]" />
            <span className="font-semibold">Editing message:</span>
            <span className="text-[#4E342E] truncate">{editingMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onCancelEdit();
              setText('');
            }}
            className="p-1 text-[#4E342E] hover:text-black cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-center gap-2 p-3 sm:p-4">
        <input
          ref={inputRef}
          type="text"
          disabled={disabled}
          value={text}
          onChange={handleChange}
          placeholder={editingMessage ? 'Update your message...' : 'Type a message...'}
          className="flex-1 bg-[#FAF9F6] border border-[#3E2723]/25 rounded-xl px-4 py-2.5 text-sm text-black placeholder-[#4E342E]/55 focus:outline-none focus:border-[#3E2723] focus:ring-1 focus:ring-[#3E2723] transition"
        />
        <button
          type="submit"
          disabled={!text.trim() || disabled}
          className="p-2.5 rounded-xl bg-[#3E2723] hover:bg-[#5D4037] disabled:opacity-40 disabled:hover:bg-[#3E2723] text-[#C8E6C9] shadow-md transition cursor-pointer"
        >
          <Send className="w-5 h-5" />
        </button>
      </form>
    </div>
  );
}
