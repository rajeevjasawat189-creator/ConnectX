import { BadgeCheck } from 'lucide-react';
import { useState } from 'react';
import type { PublicUser } from '../types';

interface AvatarProps {
  user?: Pick<PublicUser, 'displayName' | 'username' | 'avatarUrl' | 'avatarColor' | 'online'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  ring?: 'none' | 'unseen' | 'seen' | 'live';
  showOnline?: boolean;
  onClick?: () => void;
  className?: string;
}

const SIZE_MAP = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
  '2xl': 'w-24 h-24 text-2xl',
};

export function Avatar({
  user,
  size = 'md',
  ring = 'none',
  showOnline = false,
  onClick,
  className = '',
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const name = user?.displayName || user?.username || 'C';
  const initials = name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const ringClass =
    ring === 'unseen'
      ? 'p-[2px] bg-gradient-to-tr from-blue-600 via-sky-500 to-indigo-500'
      : ring === 'live'
        ? 'p-[2px] bg-rose-600'
        : ring === 'seen'
          ? 'p-[2px] bg-slate-300 dark:bg-slate-700'
          : '';

  const inner = (
    <div
      className={`relative rounded-full overflow-hidden flex items-center justify-center font-display font-semibold text-white select-none ${SIZE_MAP[size]} ${ring !== 'none' ? 'border-2 border-white dark:border-[#090B10]' : ''}`}
      style={{ backgroundColor: user?.avatarColor || '#2563EB' }}
    >
      {user?.avatarUrl && !imgFailed ? (
        <img
          src={user.avatarUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );

  const wrapped = (
    <div className={`relative inline-flex shrink-0 ${ring !== 'none' ? `rounded-full ${ringClass}` : ''} ${className}`}>
      {inner}
      {showOnline && user?.online && (
        <span
          aria-label="Online"
          className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#090B10]"
        />
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="inline-flex shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 active:scale-95 transition-transform cursor-pointer"
        aria-label={`View ${name}'s profile picture`}
      >
        {wrapped}
      </button>
    );
  }
  return wrapped;
}

export function VerifiedBadge({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <BadgeCheck
      className={`inline-block shrink-0 text-blue-500 fill-blue-500/15 ${className}`}
      aria-label="Verified account"
    />
  );
}
