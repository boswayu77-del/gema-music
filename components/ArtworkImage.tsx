'use client';

import React, { useState } from 'react';
import Image from 'next/image';
import { Disc3 } from 'lucide-react';
import { getDeterministicArtworkGradient } from '@/lib/player-utils';
import { isVideoFrameUrl } from '@/lib/artwork';

interface ArtworkImageProps {
  src: string | null | undefined;
  alt: string;
  seed?: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
  roundedClassName?: string;
}

function ArtworkImage({
  src,
  alt,
  seed,
  sizes = '(max-width: 768px) 160px, 240px',
  priority = false,
  className = '',
  roundedClassName = 'rounded-xl',
}: ArtworkImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  // Photos-only policy: a YouTube video frame is never rendered as a cover.
  const usableSrc = src && !isVideoFrameUrl(src) ? src : null;
  const failed = Boolean(usableSrc && failedSrc === usableSrc);

  const fallbackGradient = getDeterministicArtworkGradient(seed || alt || 'gema');

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${fallbackGradient} ring-1 ring-white/[0.08] select-none ${roundedClassName} ${className}`}
    >
      {usableSrc && !failed ? (
        <Image
          src={usableSrc}
          alt={alt}
          fill
          sizes={sizes}
          priority={priority}
          decoding="async"
          referrerPolicy="no-referrer"
          className="object-cover"
          onError={() => setFailedSrc(usableSrc)}
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <Disc3
            className="w-1/3 h-1/3 text-white/35"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </div>
      )}
    </div>
  );
}

export default React.memo(ArtworkImage);
