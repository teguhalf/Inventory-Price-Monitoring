import { useEffect, useState } from 'react';
import { Package } from 'lucide-react';
import { getSignedItemImageUrl } from '../../services/inventoryService';

interface ItemThumbnailProps {
  photoPath: string | null;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ItemThumbnail({ photoPath, alt, size = 'sm' }: ItemThumbnailProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [errored, setErrored] = useState(false);

  useEffect(() => {
    let active = true;
    setErrored(false);

    if (!photoPath) {
      setUrl(null);
      return;
    }

    getSignedItemImageUrl(photoPath).then((signed) => {
      if (active) setUrl(signed);
    });

    return () => {
      active = false;
    };
  }, [photoPath]);

  const sizeClass =
    size === 'lg'
      ? 'h-48 w-48 sm:h-56 sm:w-56 rounded-2xl'
      : size === 'md'
        ? 'h-16 w-16 rounded-xl'
        : 'h-11 w-11 rounded-xl';

  const iconClass = size === 'lg' ? 'h-12 w-12' : size === 'md' ? 'h-6 w-6' : 'h-5 w-5';

  if (!url || errored) {
    return (
      <div
        className={`${sizeClass} shrink-0 flex items-center justify-center border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500`}
        aria-label={`Tidak ada foto untuk ${alt}`}
      >
        <Package className={iconClass} />
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={alt}
      onError={() => setErrored(true)}
      className={`${sizeClass} shrink-0 object-cover border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800`}
      loading="lazy"
    />
  );
}
