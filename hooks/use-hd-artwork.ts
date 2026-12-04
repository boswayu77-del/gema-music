'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Track } from '@/lib/types';
import { toHdArtworkUrl } from '@/lib/artwork';
import { musicClientCache } from '@/lib/client-cache';

const ARTWORK_TTL_MS = 6 * 60 * 60 * 1000;

type ArtworkTrack = Pick<Track, 'videoId' | 'title' | 'artist' | 'thumbnail'>;

/**
 * Returns an HD square cover URL for a track — never a YouTube video frame.
 *
 * - If the track already has real cover art, it is returned synchronously (zero network).
 * - If it only had a video frame (older saved favorites, radio items), ONE small lookup
 *   (`/api/music/artwork/:id`) resolves the true album cover; the answer is cached.
 * - While unresolved (or when nothing exists) it returns null and callers show the
 *   gradient placeholder.
 */
export function useHdArtwork(
  track: ArtworkTrack | null | undefined,
  size: number = 1000
): string | null {
  const thumbnail = track?.thumbnail ?? null;
  const videoId = track?.videoId ?? null;
  const title = track?.title ?? '';
  const artist = track?.artist ?? '';

  const direct = useMemo(() => toHdArtworkUrl(thumbnail, size), [thumbnail, size]);
  const [resolved, setResolved] = useState<{ id: string; url: string | null } | null>(
    null
  );

  useEffect(() => {
    if (direct || !videoId) return;

    let active = true;
    const apply = (url: string | null) => {
      Promise.resolve().then(() => {
        if (active) setResolved({ id: videoId, url });
      });
    };

    const cacheKey = `artwork:${videoId}`;
    const cached = musicClientCache.get<{ url: string | null }>(cacheKey);
    if (cached) {
      apply(cached.url);
      return () => {
        active = false;
      };
    }

    const qs = new URLSearchParams({ title, artist }).toString();
    fetch(`/api/music/artwork/${encodeURIComponent(videoId)}?${qs}`)
      .then((res) => (res.ok ? (res.json() as Promise<{ thumbnail?: string | null }>) : null))
      .then((data) => {
        const url = toHdArtworkUrl(data?.thumbnail ?? null, size);
        musicClientCache.set(cacheKey, { url }, ARTWORK_TTL_MS);
        apply(url);
      })
      .catch(() => apply(null));

    return () => {
      active = false;
    };
  }, [direct, videoId, title, artist, size]);

  if (direct) return direct;
  return resolved && resolved.id === videoId ? resolved.url : null;
}
