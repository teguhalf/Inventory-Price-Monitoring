import { useEffect, useState } from 'react';
import { getInitials } from '../../utils/formatters';
import { getAvatarColorClass, getGravatarUrl } from '../../utils/gravatar';

interface UserAvatarProps {
  email?: string | null;
  name?: string | null;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'h-8 w-8 text-xs rounded-full',
  md: 'h-11 w-11 text-sm rounded-xl',
  lg: 'h-20 w-20 text-2xl rounded-2xl',
};

export function UserAvatar({ email, name, size = 'md', className = '' }: UserAvatarProps) {
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    let active = true;
    setImgError(false);
    getGravatarUrl(email, size === 'lg' ? 200 : 120).then((url) => {
      if (active) setAvatarUrl(url);
    });
    return () => {
      active = false;
    };
  }, [email, size]);

  const initials = getInitials(name, email);
  const colorClass = getAvatarColorClass(email);

  return (
    <div
      className={`relative shrink-0 overflow-hidden flex items-center justify-center font-bold text-white shadow-sm ${SIZE_CLASSES[size]} ${
        !avatarUrl || imgError ? colorClass : 'bg-slate-200 dark:bg-slate-800'
      } ${className}`}
    >
      {avatarUrl && !imgError ? (
        <img
          src={avatarUrl}
          alt={name || email || 'Foto profil'}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{initials}</span>
      )}
    </div>
  );
}
