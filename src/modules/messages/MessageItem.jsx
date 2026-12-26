import React from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { MessageStatusTicks } from '../status/StatusIndicator';

function highlightText(text, query) {
  if (!query?.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const parts = text.split(new RegExp(`(${escaped})`, 'gi'));
  return parts.map((part, idx) =>
    part.toLowerCase() === query.toLowerCase() ? (
      <mark key={idx} className="bg-[#3E2723] text-[#C8E6C9] rounded px-0.5">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

export default function MessageItem({
  message,
  isOwn,
  searchQuery,
  onStartEdit,
  onDelete,
}) {
  const timeLabel = new Date(message.timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className={`group flex items-end gap-2 ${isOwn ? 'justify-end' : 'justify-start'}`}>
      {isOwn && !message.deleted && (
        <div className="opacity-0 group-hover:opacity-100 flex items-center gap-1 transition-opacity">
          <button
            type="button"
            onClick={() => onStartEdit(message)}
            title="Edit message"
            className="p-1.5 rounded-lg text-[#4E342E] hover:text-black hover:bg-[#C8E6C9]/60 transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(message)}
            title="Delete message"
            className="p-1.5 rounded-lg text-[#4E342E] hover:text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div
        className={`max-w-[75%] sm:max-w-[65%] rounded-2xl px-4 py-2.5 shadow-sm ${
          isOwn
            ? 'bg-[#C8E6C9] border border-[#81C784] text-black rounded-br-sm'
            : 'bg-white border border-[#3E2723]/20 text-black rounded-bl-sm'
        } ${message.deleted ? 'opacity-65 italic' : ''}`}
      >
        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed text-black">
          {message.deleted ? 'This message was deleted' : highlightText(message.text, searchQuery)}
        </p>

        <div
          className={`flex items-center gap-1.5 mt-1 text-[10px] ${
            isOwn ? 'justify-end text-[#3E2723]/80' : 'justify-start text-[#4E342E]'
          }`}
        >
          {message.edited && !message.deleted && <span>(edited)</span>}
          <span>{timeLabel}</span>
          {isOwn && !message.deleted && <MessageStatusTicks status={message.status} />}
        </div>
      </div>
    </div>
  );
}
