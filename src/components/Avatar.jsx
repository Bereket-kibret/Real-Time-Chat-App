import React, { useEffect, useState } from 'react';

const GRADIENTS = [
  'from-[#3E2723] to-[#5D4037] text-[#C8E6C9]',
  'from-[#4E342E] to-[#6D4C41] text-[#DCFCE7]',
  'from-[#A5D6A7] to-[#C8E6C9] text-black',
  'from-[#81C784] to-[#A5D6A7] text-black',
];

function getGradient(name = '') {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return GRADIENTS[sum % GRADIENTS.length];
}

function getInitials(name = '?') {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

export default function Avatar({ user, size = 'md', showOnline = false, isOnline = false }) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [user?.photoURL]);

  const sizeMap = {
    sm: 'w-8 h-8 text-xs',
    md: 'w-10 h-10 text-sm',
    lg: 'w-12 h-12 text-base',
    xl: 'w-20 h-20 text-2xl',
  };

  const dotSizeMap = {
    sm: 'w-2.5 h-2.5 border-2',
    md: 'w-3 h-3 border-2',
    lg: 'w-3.5 h-3.5 border-2',
    xl: 'w-4 h-4 border-2',
  };

  const name = user?.displayName || user?.email || 'User';
  const hasPhoto = Boolean(user?.photoURL) && !imgError;

  return (
    <div className="relative inline-flex shrink-0">
      {hasPhoto ? (
        <img
          src={user.photoURL}
          alt={name}
          onError={() => setImgError(true)}
          className={`${sizeMap[size]} rounded-full object-cover ring-1 ring-[#3E2723]/25`}
        />
      ) : (
        <div
          className={`${sizeMap[size]} rounded-full bg-gradient-to-br ${getGradient(
            name
          )} flex items-center justify-center font-semibold shadow-inner ring-1 ring-[#3E2723]/20`}
        >
          {getInitials(name)}
        </div>
      )}
      {showOnline && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute bottom-0 right-0 ${dotSizeMap[size]} rounded-full border-white ${
            isOnline ? 'bg-emerald-500 shadow-[0_0_6px_rgba(34,197,94,0.6)]' : 'bg-[#8D6E63]'
          }`}
        />
      )}
    </div>
  );
}
