import React from 'react';
import { Search, X } from 'lucide-react';

export default function MessageSearchBar({ query, onChange, matchCount, onClose }) {
  return (
    <div className="flex items-center gap-2 px-4 py-2.5 bg-white border-b border-[#3E2723]/15">
      <Search className="w-4 h-4 text-[#4E342E] shrink-0" />
      <input
        type="text"
        autoFocus
        value={query}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Search messages in this conversation..."
        className="flex-1 bg-transparent text-sm text-black placeholder-[#4E342E]/55 focus:outline-none"
      />
      {query && (
        <span className="text-xs text-[#4E342E] shrink-0">
          {matchCount} {matchCount === 1 ? 'match' : 'matches'}
        </span>
      )}
      <button
        onClick={onClose}
        title="Close search"
        className="p-1 rounded-lg text-[#4E342E] hover:text-black hover:bg-[#FAF9F6] transition cursor-pointer"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
}
