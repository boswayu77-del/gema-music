import React from 'react';
import { getHomeFeed, getTrackDetail } from '@/lib/ytmusic';
import { isValidVideoId } from '@/lib/ytmusic-validators';
import { decodeSharedPlaylist } from '@/lib/library-transfer';
import type { SharedPlaylistPayload, Track } from '@/lib/types';
import GemaMusicApp from '@/components/GemaMusicApp';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams?: Promise<{ play?: string; pl?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const params = searchParams ? await searchParams : undefined;
  const playId =
    typeof params?.play === 'string' && isValidVideoId(params.play)
      ? params.play
      : null;

  const initialSharedPlaylist: SharedPlaylistPayload | null =
    typeof params?.pl === 'string' && params.pl.trim()
      ? decodeSharedPlaylist(params.pl.trim())
      : null;

  const [initialHome, sharedDetail] = await Promise.all([
    getHomeFeed().catch(() => null),
    playId ? getTrackDetail(playId).catch(() => null) : Promise.resolve(null),
  ]);

  const initialSharedTrack: Track | null = sharedDetail
    ? {
        videoId: sharedDetail.videoId,
        title: sharedDetail.title,
        artist: sharedDetail.artist,
        duration: sharedDetail.duration,
        durationSeconds: sharedDetail.durationSeconds,
        thumbnail: sharedDetail.thumbnail,
      }
    : null;

  return (
    <GemaMusicApp
      initialHome={initialHome}
      initialSharedTrack={initialSharedTrack}
      initialSharedPlaylist={initialSharedPlaylist}
    />
  );
}
