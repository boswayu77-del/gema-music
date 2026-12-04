'use client';

import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  Heart,
  MoreHorizontal,
  Pause,
  Play,
  Trash2,
} from 'lucide-react';
import type { Track } from '@/lib/types';
import { usePlayer } from './PlayerContext';
import ArtworkImage from './ArtworkImage';

interface TrackRowProps {
  track: Track;
  index?: number;
  queueContext: Track[];
  showIndex?: boolean;
  compact?: boolean;
  onArtistClick?: (artistId: string, artistName: string) => void;
  onRemoveFromPlaylist?: () => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}

function TrackRow({
  track,
  index,
  queueContext,
  showIndex = false,
  compact = false,
  onRemoveFromPlaylist,
  onMoveUp,
  onMoveDown,
}: TrackRowProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    togglePlayPause,
    toggleFavorite,
    isFavorite,
    openTrackMenu,
  } = usePlayer();

  const isCurrent = currentTrack?.videoId === track.videoId;
  const liked = isFavorite(track.videoId);

  const handlePlay = () => {
    if (isCurrent) {
      togglePlayPause();
    } else {
      playTrack(track, queueContext, index);
    }
  };

  return (
    <div
      className={`group flex items-center gap-2.5 sm:gap-3.5 px-2 sm:px-3 py-2 sm:py-2.5 rounded-xl transition-colors ${
        isCurrent ? 'bg-white/[0.11]' : 'hover:bg-white/[0.06]'
      }`}
    >
      {showIndex && typeof index === 'number' && (
        <span
          className={`w-5 sm:w-6 text-center text-xs font-mono tabular-nums shrink-0 ${
            isCurrent ? 'text-[#FA243C] font-semibold' : 'text-white/40'
          }`}
        >
          {index + 1}
        </span>
      )}

      {/* Primary Play Trigger (Artwork + Track Title) */}
      <button
        type="button"
        onClick={handlePlay}
        aria-label={`${isCurrent && isPlaying ? 'Jeda' : 'Putar'} ${track.title} oleh ${track.artist}`}
        className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-lg"
      >
        <div className="relative w-11 h-11 shrink-0">
          <ArtworkImage
            src={track.thumbnail}
            alt={track.title}
            seed={track.videoId}
            sizes="48px"
            className="w-11 h-11"
            roundedClassName="rounded-lg"
          />
          <div
            className={`absolute inset-0 rounded-lg bg-black/50 flex items-center justify-center transition-opacity ${
              isCurrent
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
            }`}
          >
            {isCurrent && isPlaying ? (
              <Pause className="w-4 h-4 text-white fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="w-4 h-4 text-white fill-current translate-x-[1px]"
                aria-hidden="true"
              />
            )}
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <p
            className={`text-sm font-semibold truncate ${
              isCurrent ? 'text-[#FA243C]' : 'text-white'
            }`}
          >
            {track.title}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-white/55 truncate">
            <span className="truncate">{track.artist}</span>
            {!compact && track.album?.name && (
              <>
                <span aria-hidden="true">·</span>
                <span className="hidden sm:inline truncate">{track.album.name}</span>
              </>
            )}
          </div>
        </div>
      </button>

      {/* Apple Music utility actions */}
      <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
        {(onMoveUp || onMoveDown) && (
          <div className="hidden sm:flex items-center">
            {onMoveUp && (
              <button
                type="button"
                onClick={onMoveUp}
                aria-label={`Pindahkan ${track.title} ke atas`}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-white/45 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <ChevronUp className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            {onMoveDown && (
              <button
                type="button"
                onClick={onMoveDown}
                aria-label={`Pindahkan ${track.title} ke bawah`}
                className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-white/45 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => toggleFavorite(track)}
          aria-label={
            liked
              ? `Hapus ${track.title} dari favorit`
              : `Simpan ${track.title} ke favorit`
          }
          className={`min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
            liked
              ? 'text-[#FA243C]'
              : 'text-white/45 hover:text-white hover:bg-white/[0.08]'
          }`}
        >
          <Heart
            className={`w-4 h-4 ${liked ? 'fill-current' : ''}`}
            aria-hidden="true"
          />
        </button>

        {onRemoveFromPlaylist && (
          <button
            type="button"
            onClick={onRemoveFromPlaylist}
            aria-label={`Hapus ${track.title} dari playlist`}
            className="min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-full text-white/45 hover:text-rose-300 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={(e) => openTrackMenu(track, e.currentTarget)}
          aria-label={`Opsi lainnya untuk ${track.title}`}
          className="min-h-[36px] min-w-[36px] sm:min-h-[38px] sm:min-w-[38px] flex items-center justify-center rounded-full text-white/50 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
        >
          <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
        </button>

        {track.duration && (
          <span className="hidden sm:inline w-11 text-right text-xs font-mono tabular-nums text-white/45">
            {track.duration}
          </span>
        )}
      </div>
    </div>
  );
}

export default React.memo(TrackRow);
