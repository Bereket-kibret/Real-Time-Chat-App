import React from 'react';
import { Check, CheckCheck } from 'lucide-react';

export function MessageStatusTicks({ status }) {
  if (status === 'read') {
    return (
      <span title="Read" className="inline-flex items-center text-emerald-700">
        <CheckCheck className="w-3.5 h-3.5" />
      </span>
    );
  }
  if (status === 'delivered') {
    return (
      <span title="Delivered" className="inline-flex items-center text-[#3E2723]/75">
        <CheckCheck className="w-3.5 h-3.5" />
      </span>
    );
  }
  return (
    <span title="Sent" className="inline-flex items-center text-[#3E2723]/55">
      <Check className="w-3.5 h-3.5" />
    </span>
  );
}

export function TypingIndicator({ userName }) {
  return (
    <div className="flex items-center gap-2 px-4 py-1.5 text-xs text-black">
      <span className="inline-flex items-center gap-1 bg-[#DCFCE7] border border-[#81C784] px-2.5 py-1.5 rounded-2xl">
        <span className="w-1.5 h-1.5 bg-[#3E2723] rounded-full animate-bounce [animation-delay:-0.3s]" />
        <span className="w-1.5 h-1.5 bg-[#3E2723] rounded-full animate-bounce [animation-delay:-0.15s]" />
        <span className="w-1.5 h-1.5 bg-[#3E2723] rounded-full animate-bounce" />
      </span>
      <span className="px-2 py-0.5 rounded-full bg-white/90 text-black font-medium shadow-sm">
        {userName} is typing...
      </span>
    </div>
  );
}

export function OnlineBadge({ isOnline, lastSeen }) {
  if (isOnline) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-700 font-medium">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
        Online
      </span>
    );
  }

  let label = 'Offline';
  if (lastSeen) {
    const d = new Date(lastSeen);
    label = `Last seen ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
  }
  return <span className="text-xs text-[#4E342E]">{label}</span>;
}
