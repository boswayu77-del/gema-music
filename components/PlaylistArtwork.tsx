'use client';

import React from 'react';
import { ListMusic } from 'lucide-react';
import type { Track } from '@/lib/types';
import { getPlaylistCoverArtworks } from '@/lib/playlist-utils';
import { getDeterministicArtworkGradient } from '@/lib/player-utils';
import ArtworkImage from './ArtworkImage';

interface PlaylistArtworkProps {
  tracks: Track[];
  name: string;
  seed: string;
  className?: string;
  roundedClassName?: string;
  sizes?: string;
  priority?: boolean;
}

export default function PlaylistArtwork({
  tracks,
  name,
  seed,
  className = 'w-full aspect-square',
  roundedClassName = 'rounded-2xl',
  sizes = '240px',
  priority = false,
}: PlaylistArtworkProps) {
  const covers = getPlaylistCoverArtworks(tracks);

  if (covers.length >= 4) {
    return (
      <div
        className={`relative overflow-hidden grid grid-cols-2 grid-rows-2 bg-[#16161C] border border-white/[0.08] ${roundedClassName} ${className}`}
      >
        {covers.slice(0, 4).map((src, idx) => (
          <ArtworkImage
            key={`${seed}-${idx}`}
            src={src}
            alt={`${name} sampul ${idx + 1}`}
            seed={`${seed}-${idx}`}
            sizes={sizes}
            priority={priority && idx === 0}
            className="w-full h-full"
            roundedClassName="rounded-none"
          />
        ))}
      </div>
    );
  }

  if (covers.length >= 1) {
    return (
      <ArtworkImage
        src={covers[0]}
        alt={name}
        seed={seed}
        sizes={sizes}
        priority={priority}
        className={className}
        roundedClassName={roundedClassName}
      />
    );
  }

  const gradient = getDeterministicArtworkGradient(seed || name);
  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center bg-gradient-to-br ${gradient} border border-white/[0.09] ${roundedClassName} ${className}`}
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.14),transparent_60%)]" />
      <ListMusic
        className="relative w-1/3 h-1/3 max-w-12 max-h-12 text-white/55"
        strokeWidth={1.7}
        aria-hidden="true"
      />
    </div>
  );
}
