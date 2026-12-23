import React, { useEffect, useState } from 'react';
import { Users, Megaphone } from 'lucide-react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isGroup?: boolean;
  isCommunity?: boolean;
  isOnline?: boolean;
  statusRing?: 'unseen' | 'seen' | 'none';
}

const SIZE_MAP = {
  xs: 'w-8 h-8 text-xs',
  sm: 'w-10 h-10 text-sm',
  md: 'w-12 h-12 text-base',
  lg: 'w-16 h-16 text-xl',
  xl: 'w-24 h-24 text-2xl',
};

const PALETTES = [
  'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB]',
  'bg-sky-500/15 text-sky-700 dark:text-sky-300',
  'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
  'bg-rose-500/15 text-rose-700 dark:text-rose-300',
];

export const Avatar: React.FC<AvatarProps> = ({
  src,
  name,
  size = 'md',
  isGroup = false,
  isCommunity = false,
  isOnline = false,
  statusRing = 'none',
}) => {
  const cleanSrc = (src || '').trim();
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [cleanSrc]);

  const initials = (name || 'U')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const colorIdx =
    (name || 'U').split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0) %
    PALETTES.length;

  const ringClass =
    statusRing === 'unseen'
      ? 'ring-2 ring-[#2AABEE] ring-offset-2 ring-offset-white dark:ring-offset-[#0B1220]'
      : statusRing === 'seen'
        ? 'ring-2 ring-[#7C92AD]/50 ring-offset-2 ring-offset-white dark:ring-offset-[#0B1220]'
        : '';

  return (
    <div className={`relative inline-flex shrink-0 ${SIZE_MAP[size]} rounded-full ${ringClass}`}>
      {cleanSrc && !imgFailed ? (
        <img
          src={cleanSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full rounded-full object-cover bg-[#DFE5E7] dark:bg-[#233245]"
        />
      ) : isCommunity ? (
        <div className="w-full h-full rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] flex items-center justify-center">
          <Megaphone className="w-1/2 h-1/2" />
        </div>
      ) : isGroup ? (
        <div className="w-full h-full rounded-full bg-[#DFE5E7] dark:bg-[#374248] text-[#4D627B] dark:text-[#9DB2CB] flex items-center justify-center">
          <Users className="w-1/2 h-1/2" />
        </div>
      ) : (
        <div
          className={`w-full h-full rounded-full flex items-center justify-center font-semibold select-none ${PALETTES[colorIdx]}`}
        >
          {initials}
        </div>
      )}

      {isOnline && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-[#2AABEE] border-2 border-white dark:border-[#0B1220]"
        />
      )}
    </div>
  );
};
