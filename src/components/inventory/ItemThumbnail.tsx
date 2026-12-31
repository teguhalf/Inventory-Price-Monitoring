import { useEffect, useState } from 'react';
import { Package, X, ZoomIn } from 'lucide-react';
import { getSignedItemImageUrl } from '../../services/inventoryService';

interface ItemThumbnailProps {
  photoPath: string | null;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  zoomable?: boolean;
}

export function ItemThumbnail({ photoPath, alt, size = 'sm', zoomable = false }: ItemThumbnailProps) {
  const [url, setUrl] = useState<string | null>(null);
  const [errored, setErrored] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  useEffect(() => {
    if (!previewOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreviewOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewOpen]);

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

  if (!zoomable) {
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

  return (
    <>
      <button
        type="button"
        onClick={() => setPreviewOpen(true)}
        className={`group relative block shrink-0 overflow-hidden ${sizeClass} cursor-zoom-in focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2`}
        aria-label={`Perbesar foto ${alt}`}
        title="Klik untuk memperbesar foto"
      >
        <img
          src={url}
          alt={alt}
          onError={() => setErrored(true)}
          className="h-full w-full object-cover border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 transition-transform duration-300 group-hover:scale-110"
          loading="lazy"
        />
        <span className="absolute inset-0 flex items-center justify-center bg-slate-950/0 text-white opacity-0 transition-all duration-200 group-hover:bg-slate-950/25 group-hover:opacity-100">
          <ZoomIn className="h-7 w-7 drop-shadow" />
        </span>
      </button>

      {previewOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`Foto barang ${alt}`}
          onClick={() => setPreviewOpen(false)}
        >
          <button
            type="button"
            onClick={() => setPreviewOpen(false)}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white transition-colors hover:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Tutup foto"
          >
            <X className="h-6 w-6" />
          </button>
          <img
            src={url}
            alt={alt}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[85vh] max-w-[92vw] rounded-xl object-contain shadow-2xl"
          />
          <p className="absolute bottom-4 left-4 right-4 text-center text-sm text-white/80">
            {alt}
          </p>
        </div>
      )}
    </>
  );
}
