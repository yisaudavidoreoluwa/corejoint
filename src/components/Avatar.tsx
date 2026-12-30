import { useEffect, useState } from 'react';
import { getInitials } from '../utils/platformLogic';
import type { UserRole } from '../types/platform';

interface AvatarProps {
  name: string;
  src?: string;
  role: UserRole;
  size?: 'sm' | 'md' | 'lg' | 'xl' | 'full';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-xs',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
  full: 'w-full h-full text-2xl sm:text-3xl',
};

const ROLE_BG: Record<UserRole, string> = {
  investor: 'bg-[#0B0B0B] text-white',
  founder: 'bg-[#B3001B] text-white',
  beginner: 'bg-[#F5F5F7] text-[#0B0B0B] shadow-rupal-xs',
};

export function Avatar({ name, src, role, size = 'md' }: AvatarProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={`${name} portrait`}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover object-top shrink-0 shadow-rupal-xs`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} ${ROLE_BG[role]} rounded-full inline-flex items-center justify-center font-display font-bold shrink-0 tracking-tight`}
    >
      {getInitials(name)}
    </span>
  );
}
