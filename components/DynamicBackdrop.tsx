'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { getDeterministicArtworkGradient } from '@/lib/player-utils';
import { isVideoFrameUrl } from '@/lib/artwork';

interface DynamicBackdropProps {
  artworkUrl: string | null | undefined;
  seed?: string;
  mode?: 'ambient' | 'immersive';
}

function toLightweightBackdropUrl(url: string | null | undefined): string | null {
  if (!url || isVideoFrameUrl(url)) return null;
  if (url.includes('googleusercontent.com') || url.includes('ggpht.com')) {
    return url
      .replace(/=w\d+-h\d+[^&]*/, '=w64-h64-l75-rj')
      .replace(/=s\d+[^&]*/, '=s64-c');
  }
  return url;
}

/**
 * Lush yet ultra-lightweight Apple Music dynamic blurred color-mesh backdrop:
 * - Fetches a tiny 64px texture instead of full-res artwork (near-zero memory)
 * - Layers a subtle cross-rotated secondary wash in immersive mode for authentic
 *   Apple Music multi-tone fluid gradient depth without GPU bloat
 */
function DynamicBackdrop({
  artworkUrl,
  seed = 'gemamusic',
  mode = 'ambient',
}: DynamicBackdropProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  const lightweightUrl = useMemo(
    () => toLightweightBackdropUrl(artworkUrl),
    [artworkUrl]
  );

  const validUrl =
    lightweightUrl && lightweightUrl !== failedUrl ? lightweightUrl : null;
  const fallbackGradient = getDeterministicArtworkGradient(seed);
  const isImmersive = mode === 'immersive';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none contain-strict"
    >
      {/* Deep obsidian base */}
      <div className="absolute inset-0 bg-[#0B0B0E]" />

      {/* Lush GPU-composited Apple Music dynamic color mesh */}
      <div
        className={`absolute inset-0 transition-opacity duration-500 ${
          isImmersive ? 'opacity-[0.94]' : 'opacity-[0.42]'
        }`}
      >
        {validUrl ? (
          <>
            <div
              className={`absolute -inset-16 transform-gpu scale-125 ${
                isImmersive ? 'animate-ambient-a' : ''
              }`}
            >
              <Image
                src={validUrl}
                alt=""
                fill
                sizes="64px"
                loading={isImmersive ? 'eager' : 'lazy'}
                decoding="async"
                referrerPolicy="no-referrer"
                className={`object-cover ${
                  isImmersive
                    ? 'blur-3xl saturate-[2.05] brightness-[0.86]'
                    : 'blur-2xl saturate-[1.5] brightness-[0.68]'
                }`}
                onError={() => setFailedUrl(validUrl)}
              />
            </div>

            {/* Secondary counter-rotated color wash for living Apple Music depth */}
            {isImmersive && (
              <div className="absolute -inset-24 transform-gpu rotate-180 scale-110 opacity-45 mix-blend-screen">
                <Image
                  src={validUrl}
                  alt=""
                  fill
                  sizes="64px"
                  loading="eager"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="object-cover blur-3xl saturate-[1.9] brightness-[0.65]"
                />
              </div>
            )}
          </>
        ) : (
          <div
            className={`absolute -inset-8 bg-gradient-to-br ${fallbackGradient} blur-2xl`}
          />
        )}
      </div>

      {/* Measured optical contrast scrim for crisp AA legibility */}
      {isImmersive ? (
        <div className="absolute inset-0 bg-gradient-to-b from-black/38 via-black/28 to-black/74" />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-[#0B0B0E]/38 via-[#0B0B0E]/74 to-[#0B0B0E]/95" />
      )}
    </div>
  );
}

export default React.memo(DynamicBackdrop);
