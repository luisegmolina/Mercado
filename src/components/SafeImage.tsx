import React, { memo, useState } from 'react';
import { Package } from 'lucide-react';
import { isSafeImageUrl, optimizeCloudinaryUrl } from '../utils/format';

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
  width?: number;
  priority?: boolean;
}

export const SafeImage: React.FC<SafeImageProps> = memo(
  ({ src, alt, className = '', fallbackLabel, width = 640, priority = false }) => {
    const [failed, setFailed] = useState(false);

    const safe = src && isSafeImageUrl(src) ? src : '';
    const optimized = safe ? optimizeCloudinaryUrl(safe, width) : '';
    const isCloudinary = safe.includes('res.cloudinary.com') && safe.includes('/image/upload/');
    const srcSet = isCloudinary
      ? `${optimizeCloudinaryUrl(safe, 360)} 360w, ${optimizeCloudinaryUrl(safe, 640)} 640w, ${optimizeCloudinaryUrl(safe, 960)} 960w`
      : undefined;

    if (!optimized || failed) {
      return (
        <div
          role="img"
          aria-label={alt}
          className={`flex flex-col items-center justify-center gap-2 bg-slate-100 text-slate-400 select-none ${className}`}
        >
          <Package size={28} strokeWidth={1.5} aria-hidden="true" />
          {fallbackLabel && (
            <span className="text-xs font-medium text-slate-500 px-3 text-center line-clamp-1">
              {fallbackLabel}
            </span>
          )}
        </div>
      );
    }

    return (
      <img
        src={optimized}
        srcSet={srcSet}
        sizes={srcSet ? '(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw' : undefined}
        alt={alt}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={className}
      />
    );
  },
);

SafeImage.displayName = 'SafeImage';
