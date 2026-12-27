import { Smartphone } from 'lucide-react';
import { useState } from 'react';

interface PhoneImageProps {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
}

function toWebpSibling(src: string): string | null {
  if (!src.startsWith('/src/assets/images/')) return null;
  if (!/\.(jpe?g)$/i.test(src)) return null;
  return src.replace(/\.(jpe?g)$/i, '.webp');
}

/**
 * Product phone image studio pedestal.
 * Completely static markup with WebP source, explicit dimensions, lazy loading, and async decoding.
 */
export function PhoneImage({ src, alt, title, className = '' }: PhoneImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`aspect-[4/3] w-full bg-[#0F141A] flex flex-col items-center justify-center gap-2 text-[#64748B] ${className}`}
      >
        <Smartphone className="h-8 w-8" aria-hidden="true" />
        {title && <span className="text-xs font-medium text-[#94A3B8] px-3 text-center">{title}</span>}
      </div>
    );
  }

  const webpSrc = toWebpSibling(src);

  return (
    <div className={`aspect-[4/3] w-full bg-[#0F141A] overflow-hidden ${className}`}>
      <picture className="block w-full h-full">
        {webpSrc && <source srcSet={webpSrc} type="image/webp" />}
        <img
          src={src}
          alt={alt}
          width={800}
          height={600}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full object-cover object-center"
        />
      </picture>
    </div>
  );
}
