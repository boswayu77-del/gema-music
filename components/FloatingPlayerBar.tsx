'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  Heart,
  ListMusic,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useHdArtwork } from '@/hooks/use-hd-artwork';
import { usePlayer, usePlayerTime } from './PlayerContext';
import ArtworkImage from './ArtworkImage';
import { formatTime } from '@/lib/lyrics-parser';
import { formatSleepTimerRemaining } from '@/lib/player-utils';

const MiniProgressBar = React.memo(function MiniProgressBar({
  fallbackDuration,
  onSeek,
}: {
  fallbackDuration: number;
  onSeek: (seconds: number) => void;
}) {
  const { currentTime, duration } = usePlayerTime();
  const safeDuration = duration > 0 ? duration : fallbackDuration;
  const progressPct =
    safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <div className="relative h-1 w-full bg-white/[0.08] group cursor-pointer">
      <div
        className="h-full bg-[#FA243C] origin-left transition-transform duration-150 will-change-transform"
        style={{ transform: `scaleX(${progressPct / 100})` }}
      />
      <input
        type="range"
        min={0}
        max={safeDuration || 100}
        step={0.5}
        value={Math.min(currentTime, safeDuration || 100)}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label="Geser posisi lagu"
        className="absolute -inset-y-2 inset-x-0 w-full opacity-0 cursor-pointer"
      />
    </div>
  );
});

const MiniTimeDisplay = React.memo(function MiniTimeDisplay({
  fallbackDuration,
}: {
  fallbackDuration: number;
}) {
  const { currentTime, duration } = usePlayerTime();
  const safeDuration = duration > 0 ? duration : fallbackDuration;

  return (
    <span className="hidden xl:inline-block ml-3 text-xs font-mono tabular-nums text-white/45">
      {formatTime(currentTime)} / {formatTime(safeDuration)}
    </span>
  );
});

function FloatingPlayerBar() {
  const {
    currentTrack,
    isPlaying,
    isBuffering,
    volume,
    isMuted,
    sleepTimerMode,
    sleepTimerRemainingMs,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleFavorite,
    isFavorite,
    openFullScreen,
    openTrackMenu,
  } = usePlayer();

  // Hook must run before the early return. Real HD cover only — never a video frame.
  const artUrl = useHdArtwork(currentTrack, 256);

  if (!currentTrack) return null;

  const liked = isFavorite(currentTrack.videoId);
  const fallbackDuration = currentTrack.durationSeconds || 0;

  return (
    <motion.aside
      aria-label="Pemutar musik mini"
      data-testid="floating-player-bar"
      initial={{ y: 24, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="fixed bottom-[78px] lg:bottom-4 left-3 right-3 sm:left-4 sm:right-4 md:left-6 md:right-6 lg:left-[264px] lg:right-6 xl:right-8 z-40 rounded-[22px] glass-chrome transform-gpu overflow-hidden"
    >
      {/* Slim interactive progress hairline across top edge */}
      <MiniProgressBar fallbackDuration={fallbackDuration} onSeek={seekTo} />

      <div className="px-2.5 sm:px-4 py-2 sm:py-2.5 flex items-center justify-between gap-2 sm:gap-3">
        {/* Track Info — re-opens Full-Screen Player in user's last active view (e.g. stays in Lyrics like Apple Music) */}
        <button
          type="button"
          onClick={() => openFullScreen()}
          aria-label={`Buka pemutar layar penuh untuk ${currentTrack.title}`}
          className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1 lg:max-w-[290px] xl:max-w-[320px] text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-xl"
        >
          <ArtworkImage
            src={artUrl}
            alt={currentTrack.title}
            seed={currentTrack.videoId}
            sizes="48px"
            className="w-10 h-10 sm:w-11 sm:h-11 shrink-0 transition-transform duration-200 group-hover:scale-[1.03]"
            roundedClassName="rounded-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[13px] sm:text-sm font-semibold text-white truncate">
              {currentTrack.title}
            </p>
            <p className="text-[11px] sm:text-xs text-white/60 truncate">
              {currentTrack.artist}
            </p>
          </div>
        </button>

        {/* Center Transport Controls */}
        <div className="flex items-center gap-0.5 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => openFullScreen('lyrics')}
            aria-label="Tampilkan lirik tersinkronisasi"
            className="md:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <MessageSquareQuote className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={prevTrack}
            aria-label="Lagu sebelumnya"
            className="hidden sm:flex min-h-[38px] min-w-[38px] lg:min-h-[40px] lg:min-w-[40px] items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4 fill-current" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={togglePlayPause}
            aria-label={isPlaying ? 'Jeda' : 'Putar'}
            className="min-h-[40px] min-w-[40px] sm:min-h-[42px] sm:min-w-[42px] flex items-center justify-center rounded-full bg-white text-[#0B0B0E] hover:scale-[1.04] active:scale-[0.96] transition-transform cursor-pointer"
          >
            {isBuffering ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play
                className="w-4 h-4 fill-current translate-x-[1px]"
                aria-hidden="true"
              />
            )}
          </button>

          <button
            type="button"
            onClick={nextTrack}
            aria-label="Lagu berikutnya"
            className="min-h-[38px] min-w-[38px] lg:min-h-[40px] lg:min-w-[40px] flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4 fill-current" aria-hidden="true" />
          </button>

          <MiniTimeDisplay fallbackDuration={fallbackDuration} />
        </div>

        {/* Right Utility Actions */}
        <div className="hidden md:flex items-center justify-end gap-0.5 lg:gap-1 shrink-0 lg:flex-1 lg:max-w-[330px]">
          {sleepTimerMode !== 'off' && (
            <button
              type="button"
              onClick={() => openFullScreen('cover')}
              aria-label="Pengatur waktu tidur aktif"
              className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FA243C]/15 text-[11px] font-semibold font-mono tabular-nums text-[#FA243C] cursor-pointer"
            >
              <Moon className="w-3 h-3" aria-hidden="true" />
              <span>
                {sleepTimerMode === 'end_of_track'
                  ? 'Akhir'
                  : formatSleepTimerRemaining(sleepTimerRemainingMs)}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => toggleFavorite(currentTrack)}
            aria-label={liked ? 'Hapus dari favorit' : 'Tambah ke favorit'}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
              liked
                ? 'text-[#FA243C]'
                : 'text-white/65 hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            <Heart
              className={`w-4 h-4 ${liked ? 'fill-current' : ''}`}
              aria-hidden="true"
            />
          </button>

          <button
            type="button"
            onClick={() => openFullScreen('lyrics')}
            aria-label="Tampilkan lirik tersinkronisasi"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <MessageSquareQuote className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => openFullScreen('queue')}
            aria-label="Tampilkan antrean lagu"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/75 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <ListMusic className="w-4 h-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={(e) => openTrackMenu(currentTrack, e.currentTarget)}
            aria-label={`Opsi lainnya untuk ${currentTrack.title}`}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/70 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
          </button>

          <div className="hidden lg:flex items-center gap-2 ml-1 w-24">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? 'Aktifkan suara' : 'Bisukan suara'}
              className="text-white/65 hover:text-white transition-colors cursor-pointer"
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="w-4 h-4" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4" aria-hidden="true" />
              )}
            </button>
            <div className="relative flex-1 h-4 flex items-center">
              <div className="w-full h-1 rounded-full bg-white/20 overflow-hidden">
                <div
                  className="h-full bg-white/85 rounded-full"
                  style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={isMuted ? 0 : volume}
                onChange={(e) => setVolume(Number(e.target.value))}
                aria-label="Kontrol volume"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => openFullScreen('lyrics')}
            aria-label="Perbesar pemutar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/65 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </motion.aside>
  );
}

export default React.memo(FloatingPlayerBar);
