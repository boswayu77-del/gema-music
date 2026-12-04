'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  Gauge,
  Heart,
  History,
  Infinity as InfinityIcon,
  ListMusic,
  ListPlus,
  Loader2,
  Maximize2,
  MessageSquareQuote,
  Minimize2,
  Moon,
  MoreHorizontal,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { PlaybackRate, SleepTimerMode, Track } from '@/lib/types';
import { formatSleepTimerRemaining } from '@/lib/player-utils';
import { resolvePlayerLayout } from '@/lib/player-layout';
import { isEqActive } from '@/lib/audio-eq';
import { musicClientCache } from '@/lib/client-cache';
import { useHdArtwork } from '@/hooks/use-hd-artwork';
import { usePlayer, usePlayerTime } from './PlayerContext';
import DynamicBackdrop from './DynamicBackdrop';
import ArtworkImage from './ArtworkImage';
import LyricsView from './LyricsView';
import { formatRemainingTime, formatTime } from '@/lib/lyrics-parser';

const SPEED_OPTIONS: PlaybackRate[] = [0.75, 1, 1.25, 1.5];
const TIMER_OPTIONS: Array<{ mode: SleepTimerMode; label: string }> = [
  { mode: 'off', label: 'Mati' },
  { mode: '15', label: '15 mnt' },
  { mode: '30', label: '30 mnt' },
  { mode: '45', label: '45 mnt' },
  { mode: '60', label: '60 mnt' },
  { mode: 'end_of_track', label: 'Akhir Lagu' },
];

const FullScreenProgress = React.memo(function FullScreenProgress({
  fallbackDuration,
  centerLabel,
  compact = false,
  ultraCompact = false,
  onSeek,
}: {
  fallbackDuration: number;
  centerLabel?: string;
  compact?: boolean;
  ultraCompact?: boolean;
  onSeek: (seconds: number) => void;
}) {
  const { currentTime, duration } = usePlayerTime();
  const safeDuration = duration > 0 ? duration : fallbackDuration;
  const progressPct =
    safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <div className={ultraCompact ? 'mt-1.5' : compact ? 'mt-2.5' : 'mt-4 sm:mt-5'}>
      <div className={`relative flex items-center group ${ultraCompact ? 'h-4' : 'h-5'}`}>
        <div className="w-full h-[5px] group-hover:h-[7px] transition-all rounded-full bg-white/22 overflow-hidden">
          <div
            className="h-full bg-white/95 rounded-full origin-left will-change-transform"
            style={{ transform: `scaleX(${progressPct / 100})` }}
          />
        </div>
        <input
          type="range"
          min={0}
          max={safeDuration || 100}
          step={0.5}
          value={Math.min(currentTime, safeDuration || 100)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Posisi pemutaran lagu"
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
        />
      </div>
      <div className="mt-0.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-white/55">
        <span>{formatTime(currentTime)}</span>
        {centerLabel && !compact && !ultraCompact && (
          <span className="font-sans text-[11px] font-medium tracking-wide text-white/45">
            {centerLabel}
          </span>
        )}
        <span>{formatRemainingTime(currentTime, safeDuration)}</span>
      </div>
    </div>
  );
});

export default function FullScreenPlayer() {
  const {
    currentTrack,
    queue,
    currentIndex,
    recentlyPlayed,
    isPlaying,
    isBuffering,
    audioError,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    autoplayEnabled,
    isAutoplayLoading,
    playbackRate,
    sleepTimerMode,
    sleepTimerRemainingMs,
    eqSettings,
    crossfadeSeconds,
    audioSettingsOpen,
    lyrics,
    lyricsLoading,
    isFullScreenOpen,
    fullScreenPanel,
    playlistPickerTrack,
    trackMenuState,
    songInfoTrack,
    lyricsShareOpen,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTo,
    setVolume,
    toggleMute,
    toggleShuffle,
    cycleRepeat,
    toggleAutoplay,
    setPlaybackRate,
    setSleepTimer,
    openAudioSettings,
    toggleFavorite,
    isFavorite,
    openTrackMenu,
    closeFullScreen,
    setFullScreenPanel,
    playTrack,
    playNext,
    removeFromQueue,
    reorderQueue,
    clearUpcoming,
  } = usePlayer();

  const [queueTab, setQueueTab] = useState<'upnext' | 'history'>('upnext');
  const [timerMenuOpen, setTimerMenuOpen] = useState(false);
  const [mobileToolsOpen, setMobileToolsOpen] = useState(false);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);

  // Live viewport dimensions for zero-clipping responsive layout across PC, laptop, tablet, & mobile
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 800,
  });

  useEffect(() => {
    const syncViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };
    syncViewport();
    window.addEventListener('resize', syncViewport, { passive: true });
    window.addEventListener('orientationchange', syncViewport, { passive: true });
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  // Lock background page scroll while FullScreenPlayer is open so nothing peeks or scrolls underneath
  useEffect(() => {
    if (!isFullScreenOpen || typeof document === 'undefined') return;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverflow = document.body.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    return () => {
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overflow = prevBodyOverflow;
    };
  }, [isFullScreenOpen]);

  // Sync browser native Fullscreen state
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onFullscreenChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, []);

  const canNativeFullscreen =
    typeof document !== 'undefined' && Boolean(document.fullscreenEnabled);

  const toggleNativeFullscreen = useCallback(() => {
    if (typeof document === 'undefined') return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const layout = useMemo(
    () => resolvePlayerLayout(viewport.width, viewport.height),
    [viewport.width, viewport.height]
  );
  const isSplit = layout.isSplit;
  const isCompact = layout.density === 'compact';
  const isUltraCompact = layout.density === 'ultra-compact';

  // Related / Serupa tracks state (cached in musicClientCache)
  const [relatedState, setRelatedState] = useState<{
    forTrackId: string | null;
    loading: boolean;
    tracks: Track[];
  }>({
    forTrackId: null,
    loading: false,
    tracks: [],
  });

  const activeTrackId = currentTrack?.videoId || null;

  // Photos-only: real square HD album cover (never a YouTube video frame).
  // Resolves the true cover with one cached lookup when a saved track only had a video frame.
  const artUrl = useHdArtwork(currentTrack, 1000);

  const hasTopOverlay = Boolean(
    audioSettingsOpen ||
      lyricsShareOpen ||
      trackMenuState ||
      songInfoTrack ||
      playlistPickerTrack
  );

  // Close with Escape key (only when no child modal/menu is stacked on top)
  useEffect(() => {
    if (!isFullScreenOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (hasTopOverlay) return;
        if (timerMenuOpen) {
          setTimerMenuOpen(false);
        } else if (mobileToolsOpen) {
          setMobileToolsOpen(false);
        } else {
          closeFullScreen();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullScreenOpen, closeFullScreen, timerMenuOpen, mobileToolsOpen, hasTopOverlay]);

  // Fetch Related / Serupa tracks on demand when Related tab is selected
  useEffect(() => {
    if (!isFullScreenOpen || fullScreenPanel !== 'related' || !activeTrackId) {
      return;
    }
    const cacheKey = `related:${activeTrackId}`;
    const cached = musicClientCache.get<Track[]>(cacheKey);

    let active = true;
    if (cached) {
      Promise.resolve().then(() => {
        if (!active) return;
        setRelatedState({
          forTrackId: activeTrackId,
          loading: false,
          tracks: cached,
        });
      });
      return () => {
        active = false;
      };
    }

    Promise.resolve().then(() => {
      if (!active) return;
      setRelatedState({
        forTrackId: activeTrackId,
        loading: true,
        tracks: [],
      });
    });

    fetch(`/api/music/station/${encodeURIComponent(activeTrackId)}`)
      .then((res) => (res.ok ? res.json() : { tracks: [] }))
      .then((data: { tracks?: Track[] }) => {
        if (!active) return;
        const list = (data.tracks || []).filter(
          (t) => t?.videoId && t.videoId !== activeTrackId
        );
        musicClientCache.set(cacheKey, list, 10 * 60 * 1000);
        setRelatedState({
          forTrackId: activeTrackId,
          loading: false,
          tracks: list,
        });
      })
      .catch(() => {
        if (!active) return;
        setRelatedState({
          forTrackId: activeTrackId,
          loading: false,
          tracks: [],
        });
      });

    return () => {
      active = false;
    };
  }, [isFullScreenOpen, fullScreenPanel, activeTrackId]);

  const liked = currentTrack ? isFavorite(currentTrack.videoId) : false;
  const fallbackDuration = currentTrack?.durationSeconds || 0;
  const hasUpcoming = currentIndex >= 0 && currentIndex < queue.length - 1;
  const audioModActive = isEqActive(eqSettings) || crossfadeSeconds > 0;
  const relatedTracks =
    relatedState.forTrackId === activeTrackId ? relatedState.tracks : [];
  const relatedLoading =
    fullScreenPanel === 'related' &&
    (relatedState.forTrackId !== activeTrackId || relatedState.loading);

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  // Subtle unboxed Apple Music-style center audio quality / state caption
  const audioMetaCaption = [
    'Audio Jernih',
    audioModActive ? 'EQ' : null,
    playbackRate !== 1 ? `${playbackRate}x` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  // Accurate visibility for LyricsView across mobile single-column & desktop/landscape split view
  const isLyricsVisible =
    isFullScreenOpen &&
    (isSplit
      ? fullScreenPanel === 'lyrics' || fullScreenPanel === 'cover'
      : fullScreenPanel === 'lyrics');

  const toggleMobilePanel = (target: 'lyrics' | 'queue' | 'related') => {
    setMobileToolsOpen(false);
    setTimerMenuOpen(false);
    setFullScreenPanel(fullScreenPanel === target ? 'cover' : target);
  };

  const overlayContent = (
    <AnimatePresence>
      {isFullScreenOpen && currentTrack && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Pemutar Layar Penuh dan Lirik"
          data-testid="fullscreen-player"
          data-panel={fullScreenPanel}
          data-layout={isSplit ? 'split' : 'sheet'}
          data-density={layout.density}
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 w-full h-full z-[60] flex flex-col overflow-hidden bg-[#0B0B0E]"
        >
          {/* Full-bleed Apple Music living blurred album backdrop */}
          <DynamicBackdrop
            artworkUrl={artUrl}
            seed={currentTrack.title}
            mode="immersive"
          />

          {/* Top Bar: Apple Music centered drag grabber on portrait sheet + clean desktop/landscape header */}
          <div
            className={`relative z-10 flex items-center justify-between px-4 sm:px-6 lg:px-10 xl:px-14 shrink-0 ${
              isUltraCompact
                ? 'pt-2 pb-0.5'
                : isCompact
                  ? 'pt-2.5 pb-1'
                  : 'pt-3 sm:pt-4 pb-1 sm:pb-2'
            }`}
          >
            {/* Corner dismiss button */}
            <button
              type="button"
              onClick={closeFullScreen}
              aria-label="Tutup pemutar layar penuh"
              data-testid="close-fullscreen-btn"
              className={`${
                isUltraCompact ? 'min-h-[34px] min-w-[34px]' : 'min-h-[40px] min-w-[40px]'
              } flex items-center justify-center rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-white/85 transition-colors cursor-pointer shrink-0`}
            >
              <ChevronDown className="w-5 h-5" aria-hidden="true" />
            </button>

            {/* Portrait Mobile/Tablet Apple Music iconic top grabber handle */}
            {!isSplit && (
              <>
                <button
                  type="button"
                  onClick={closeFullScreen}
                  aria-label="Tarik turun untuk menutup pemutar"
                  className="flex items-center justify-center min-h-[36px] px-8 cursor-pointer"
                >
                  <span className="w-10 h-[5px] rounded-full bg-white/32" />
                </button>
                <div className="w-[40px] shrink-0" aria-hidden="true" />
              </>
            )}

            {/* Desktop / Laptop / Tablet Landscape frosted right-panel switcher + optional browser fullscreen */}
            {isSplit && (
              <div className="flex items-center gap-2 shrink-0">
                {!layout.showInlineUtilityStrip && (
                  <button
                    type="button"
                    onClick={openAudioSettings}
                    aria-label="Equalizer dan pengaturan audio"
                    className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                      audioModActive
                        ? 'bg-white text-[#0B0B0E]'
                        : 'bg-white/[0.1] hover:bg-white/[0.18] text-white/85'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}

                <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.1] backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setFullScreenPanel('lyrics')}
                    className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      fullScreenPanel === 'lyrics' || fullScreenPanel === 'cover'
                        ? 'bg-white text-[#0B0B0E] shadow-sm'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    <MessageSquareQuote className="w-3.5 h-3.5" aria-hidden="true" />
                    Lirik
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullScreenPanel('queue')}
                    className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      fullScreenPanel === 'queue'
                        ? 'bg-white text-[#0B0B0E] shadow-sm'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                    Antrean ({queue.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFullScreenPanel('related')}
                    data-testid="tab-related-btn"
                    className={`flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      fullScreenPanel === 'related'
                        ? 'bg-white text-[#0B0B0E] shadow-sm'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    Serupa
                  </button>
                </div>

                {canNativeFullscreen && (
                  <button
                    type="button"
                    onClick={toggleNativeFullscreen}
                    aria-label={
                      isNativeFullscreen
                        ? 'Keluar dari layar penuh browser'
                        : 'Masuk layar penuh browser'
                    }
                    title={
                      isNativeFullscreen ? 'Keluar layar penuh' : 'Layar penuh'
                    }
                    data-testid="native-fullscreen-btn"
                    className={`${
                      isUltraCompact ? 'min-h-[34px] min-w-[34px]' : 'min-h-[38px] min-w-[38px]'
                    } flex items-center justify-center rounded-full bg-white/[0.1] hover:bg-white/[0.18] text-white/85 transition-colors cursor-pointer`}
                  >
                    {isNativeFullscreen ? (
                      <Minimize2 className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Maximize2 className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Main Apple Music Stage: Full-Width Desktop/Landscape 2-Column Split or Portrait Sheet */}
          <div
            className={`relative z-10 flex-1 min-h-0 w-full max-w-[1640px] mx-auto grid items-stretch ${
              isSplit
                ? `grid-cols-[minmax(260px,42%)_minmax(0,58%)] xl:grid-cols-[minmax(360px,41%)_minmax(0,59%)] gap-5 sm:gap-8 lg:gap-12 xl:gap-16 px-5 sm:px-8 lg:px-12 xl:px-16 2xl:px-20 ${
                    isUltraCompact ? 'pb-2 pt-0.5' : 'pb-4 sm:pb-6 pt-1'
                  }`
                : 'grid-cols-1 px-5 sm:px-8 pb-2 pt-1'
            }`}
          >
            {/* LEFT COLUMN: Apple Music Album Art & Tactile Transport Controls */}
            <div
              data-testid="player-controls-column"
              className={`flex-col justify-start w-full mx-auto min-h-0 overflow-y-auto no-scrollbar ${
                isSplit
                  ? 'max-w-[440px] flex py-1'
                  : fullScreenPanel !== 'cover'
                    ? 'hidden'
                    : 'max-w-[440px] md:max-w-[480px] flex py-1'
              }`}
            >
              <div className="my-auto w-full">
                {/* Fluidly sized Square Album Art (guaranteed never to clip top or bottom on any viewport) */}
                <motion.div
                  data-testid="fullscreen-artwork"
                  animate={{
                    scale: isPlaying ? 1 : 0.89,
                  }}
                  transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    width: layout.artworkSizePx,
                    height: layout.artworkSizePx,
                  }}
                  className="relative mx-auto rounded-[20px] sm:rounded-[24px] shrink-0 shadow-[0_0_0_1px_rgba(255,255,255,0.12),0_30px_80px_rgba(0,0,0,0.62),0_0_72px_-14px_rgba(255,255,255,0.16)]"
                >
                  <ArtworkImage
                    src={artUrl}
                    alt={currentTrack.title}
                    seed={currentTrack.videoId}
                    sizes="(max-width: 640px) 300px, 420px"
                    priority
                    className="w-full h-full"
                    roundedClassName="rounded-[20px] sm:rounded-[24px]"
                  />
                  {/* Gema signature: soft top sheen over the HD photo (static gradient, no filters) */}
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 rounded-[20px] sm:rounded-[24px] bg-gradient-to-b from-white/[0.12] via-transparent to-black/[0.10]"
                  />
                </motion.div>

                {/* Title, Artist, Favorite & More (Apple Music Left-Aligned Lockup) */}
                <div
                  className={`flex items-center justify-between gap-3 ${
                    isUltraCompact
                      ? 'mt-2.5'
                      : isCompact
                        ? 'mt-3.5'
                        : 'mt-5 sm:mt-6'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <h2
                      className={`font-bold text-white tracking-[-0.02em] truncate ${
                        isUltraCompact
                          ? 'text-base sm:text-lg'
                          : isCompact
                            ? 'text-lg sm:text-xl'
                            : 'text-[20px] sm:text-2xl'
                      }`}
                    >
                      {currentTrack.title}
                    </h2>
                    <p
                      className={`mt-0.5 font-medium text-white/68 truncate ${
                        isUltraCompact ? 'text-xs sm:text-sm' : 'text-[14px] sm:text-base'
                      }`}
                    >
                      {currentTrack.artist}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavorite(currentTrack)}
                      aria-label={
                        liked
                          ? `Hapus ${currentTrack.title} dari favorit`
                          : `Simpan ${currentTrack.title} ke favorit`
                      }
                      className={`${
                        isUltraCompact ? 'min-h-[34px] min-w-[34px]' : 'min-h-[38px] min-w-[38px]'
                      } flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                        liked
                          ? 'bg-[#FA243C]/22 text-[#FA243C]'
                          : 'bg-white/[0.12] text-white/85 hover:text-white hover:bg-white/[0.2]'
                      }`}
                    >
                      <Heart
                        className={`w-4 h-4 ${liked ? 'fill-current' : ''}`}
                        aria-hidden="true"
                      />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => openTrackMenu(currentTrack, e.currentTarget)}
                      aria-label={`Opsi lainnya untuk ${currentTrack.title}`}
                      className={`${
                        isUltraCompact ? 'min-h-[34px] min-w-[34px]' : 'min-h-[38px] min-w-[38px]'
                      } flex items-center justify-center rounded-full bg-white/[0.12] text-white/85 hover:text-white hover:bg-white/[0.2] transition-colors cursor-pointer`}
                    >
                      <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {audioError && (
                  <p
                    role="alert"
                    className="mt-2 text-xs text-rose-200 bg-rose-500/20 border border-rose-400/25 rounded-xl px-3.5 py-2"
                  >
                    {audioError}
                  </p>
                )}

                {/* Apple Music Scrubber with Subtle Signature Audio Meta Caption */}
                <FullScreenProgress
                  fallbackDuration={fallbackDuration}
                  centerLabel={audioMetaCaption}
                  compact={isCompact}
                  ultraCompact={isUltraCompact}
                  onSeek={seekTo}
                />

                {/* Apple Music Primary Transport Controls */}
                <div
                  data-testid="fullscreen-transport"
                  className={`flex items-center justify-between ${
                    isUltraCompact
                      ? 'mt-1.5'
                      : isCompact
                        ? 'mt-2.5'
                        : 'mt-4 sm:mt-5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={toggleShuffle}
                    aria-label="Mode acak"
                    aria-pressed={shuffle}
                    className={`${
                      isUltraCompact ? 'min-h-[36px] min-w-[36px]' : 'min-h-[42px] min-w-[42px]'
                    } flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                      shuffle
                        ? 'text-[#FA243C] bg-[#FA243C]/16'
                        : 'text-white/58 hover:text-white'
                    }`}
                  >
                    <Shuffle className="w-[18px] h-[18px]" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={prevTrack}
                    aria-label="Lagu sebelumnya"
                    className={`${
                      isUltraCompact ? 'min-h-[40px] min-w-[40px]' : 'min-h-[46px] min-w-[46px]'
                    } flex items-center justify-center rounded-full text-white hover:bg-white/[0.1] active:scale-95 transition-all cursor-pointer`}
                  >
                    <SkipBack
                      className={`${
                        isUltraCompact ? 'w-6 h-6' : isCompact ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
                      } fill-current`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Jeda lagu' : 'Putar lagu'}
                    data-testid="fullscreen-play-pause"
                    className={`${
                      isUltraCompact
                        ? 'w-[48px] h-[48px]'
                        : isCompact
                          ? 'w-[56px] h-[56px]'
                          : 'w-[62px] h-[62px] sm:w-[68px] sm:h-[68px]'
                    } flex items-center justify-center rounded-full bg-white/[0.16] hover:bg-white/[0.24] backdrop-blur-md text-white hover:scale-[1.04] active:scale-[0.95] transition-all shadow-[0_10px_30px_rgba(0,0,0,0.3)] cursor-pointer`}
                  >
                    {isBuffering ? (
                      <Loader2
                        className={`${isUltraCompact ? 'w-5 h-5' : 'w-7 h-7'} animate-spin`}
                        aria-hidden="true"
                      />
                    ) : isPlaying ? (
                      <Pause
                        className={`${isUltraCompact ? 'w-5 h-5' : 'w-7 h-7'} fill-current`}
                        aria-hidden="true"
                      />
                    ) : (
                      <Play
                        className={`${isUltraCompact ? 'w-5 h-5' : 'w-7 h-7'} fill-current translate-x-[2px]`}
                        aria-hidden="true"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={nextTrack}
                    aria-label="Lagu berikutnya"
                    className={`${
                      isUltraCompact ? 'min-h-[40px] min-w-[40px]' : 'min-h-[46px] min-w-[46px]'
                    } flex items-center justify-center rounded-full text-white hover:bg-white/[0.1] active:scale-95 transition-all cursor-pointer`}
                  >
                    <SkipForward
                      className={`${
                        isUltraCompact ? 'w-6 h-6' : isCompact ? 'w-6 h-6 sm:w-7 sm:h-7' : 'w-7 h-7 sm:w-8 sm:h-8'
                      } fill-current`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={cycleRepeat}
                    aria-label="Mode ulangi"
                    className={`${
                      isUltraCompact ? 'min-h-[36px] min-w-[36px]' : 'min-h-[42px] min-w-[42px]'
                    } flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                      repeatMode !== 'off'
                        ? 'text-[#FA243C] bg-[#FA243C]/16'
                        : 'text-white/58 hover:text-white'
                    }`}
                  >
                    {repeatMode === 'one' ? (
                      <Repeat1 className="w-[18px] h-[18px]" aria-hidden="true" />
                    ) : (
                      <Repeat className="w-[18px] h-[18px]" aria-hidden="true" />
                    )}
                  </button>
                </div>

                {/* Apple Music Dual-Speaker Volume Slider */}
                {layout.showVolumeSlider && (
                  <div
                    className={`flex items-center gap-3 ${
                      isUltraCompact
                        ? 'mt-1.5'
                        : isCompact
                          ? 'mt-2.5'
                          : 'mt-4 sm:mt-5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={toggleMute}
                      aria-label={isMuted ? 'Aktifkan suara' : 'Bisukan suara'}
                      className="min-h-[32px] min-w-[32px] flex items-center justify-center text-white/55 hover:text-white transition-colors cursor-pointer"
                    >
                      {isMuted || volume === 0 ? (
                        <VolumeX className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Volume1 className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                    <div className="relative flex-1 h-5 flex items-center group">
                      <div className="w-full h-[5px] group-hover:h-[7px] transition-all rounded-full bg-white/22 overflow-hidden">
                        <div
                          className="h-full bg-white/88 rounded-full"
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
                        aria-label="Volume suara"
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                      />
                    </div>
                    <Volume2 className="w-4 h-4 text-white/55 shrink-0" aria-hidden="true" />
                  </div>
                )}

                {/* Desktop / Split Quiet Audio Utility Strip (EQ, Sleep Timer, Speed, Autoplay) */}
                {isSplit && layout.showInlineUtilityStrip && (
                  <div
                    data-testid="desktop-audio-utility"
                    className={`relative grid grid-cols-4 gap-2 ${
                      isCompact ? 'mt-3' : 'mt-4 sm:mt-5'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={openAudioSettings}
                      aria-label="Equalizer dan Crossfade"
                      data-testid="open-eq-btn"
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        audioModActive
                          ? 'bg-white text-[#0B0B0E]'
                          : 'bg-white/[0.1] text-white/80 hover:text-white hover:bg-white/[0.16]'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">EQ</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTimerMenuOpen((prev) => !prev)}
                      aria-expanded={timerMenuOpen}
                      aria-label="Pengatur waktu tidur"
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        sleepTimerMode !== 'off'
                          ? 'bg-white text-[#0B0B0E]'
                          : 'bg-white/[0.1] text-white/80 hover:text-white hover:bg-white/[0.16]'
                      }`}
                    >
                      <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="tabular-nums truncate">
                        {sleepTimerMode === 'off'
                          ? 'Timer'
                          : sleepTimerMode === 'end_of_track'
                            ? 'Akhir'
                            : formatSleepTimerRemaining(sleepTimerRemainingMs)}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={cycleSpeed}
                      aria-label="Ubah kecepatan pemutaran"
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-full text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                        playbackRate !== 1
                          ? 'bg-white text-[#0B0B0E]'
                          : 'bg-white/[0.1] text-white/80 hover:text-white hover:bg-white/[0.16]'
                      }`}
                    >
                      <Gauge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{playbackRate}x</span>
                    </button>

                    <button
                      type="button"
                      onClick={toggleAutoplay}
                      aria-pressed={autoplayEnabled}
                      aria-label="Putar Otomatis lagu serupa"
                      className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                        autoplayEnabled
                          ? 'bg-[#FA243C]/22 text-white border border-[#FA243C]/40'
                          : 'bg-white/[0.1] text-white/80 hover:text-white hover:bg-white/[0.16]'
                      }`}
                    >
                      <InfinityIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">Auto</span>
                    </button>

                    {timerMenuOpen && (
                      <div
                        role="menu"
                        aria-label="Pilih durasi pengatur waktu tidur"
                        data-testid="sleep-timer-menu"
                        className="absolute left-0 bottom-[calc(100%+10px)] z-30 w-60 max-w-full rounded-2xl bg-[#181820]/96 backdrop-blur-xl border border-white/[0.14] shadow-[0_20px_54px_rgba(0,0,0,0.75)] p-2 grid grid-cols-2 gap-1.5"
                      >
                        {TIMER_OPTIONS.map((opt) => {
                          const active = sleepTimerMode === opt.mode;
                          return (
                            <button
                              key={opt.mode}
                              type="button"
                              role="menuitemradio"
                              aria-checked={active}
                              onClick={() => {
                                setSleepTimer(opt.mode);
                                setTimerMenuOpen(false);
                              }}
                              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#FA243C] text-white'
                                  : 'bg-white/[0.06] text-white/80 hover:bg-white/[0.14] hover:text-white'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Synced Apple Music Lyrics, Queue, or Related Tracks */}
            <div
              className={`h-full min-h-0 flex-col w-full ${
                isSplit
                  ? 'flex'
                  : fullScreenPanel === 'cover'
                    ? 'hidden'
                    : 'flex max-w-[680px] mx-auto'
              }`}
            >
              {/* Mobile / Portrait Tablet Compact Top Track Header (when viewing Lyrics / Queue / Related) */}
              {!isSplit && (
                <div className="flex items-center justify-between gap-3 px-0.5 pb-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setFullScreenPanel('cover')}
                  aria-label="Kembali ke tampilan sampul album"
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group"
                >
                  <ArtworkImage
                    src={artUrl}
                    alt={currentTrack.title}
                    seed={currentTrack.videoId}
                    sizes="48px"
                    className="w-11 h-11 shrink-0 shadow-lg group-active:scale-95 transition-transform"
                    roundedClassName="rounded-[10px]"
                  />
                  <div className="min-w-0">
                    <p className="text-[15px] font-bold text-white truncate leading-tight">
                      {currentTrack.title}
                    </p>
                    <p className="text-xs font-medium text-white/65 truncate mt-0.5">
                      {currentTrack.artist}
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(currentTrack)}
                    aria-label={liked ? 'Hapus dari favorit' : 'Simpan ke favorit'}
                    className={`min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                      liked
                        ? 'bg-[#FA243C]/22 text-[#FA243C]'
                        : 'bg-white/[0.12] text-white/80'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => openTrackMenu(currentTrack, e.currentTarget)}
                    aria-label={`Opsi lainnya untuk ${currentTrack.title}`}
                    className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-white/[0.12] text-white/80 cursor-pointer"
                  >
                    <MoreHorizontal className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              )}

              {fullScreenPanel === 'related' ? (
                <div
                  className="flex-1 min-h-0 flex flex-col px-0.5 sm:px-4 py-2"
                  data-testid="related-tracks-panel"
                >
                  <div className="flex items-center justify-between gap-3 px-2 pb-3 border-b border-white/[0.08] shrink-0">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-white">
                        Lagu Serupa
                      </h3>
                      <p className="text-xs text-white/55 truncate">
                        Rekomendasi berdasarkan {currentTrack.title}
                      </p>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto pt-3 space-y-1">
                    {relatedLoading ? (
                      <div className="space-y-2.5 p-2">
                        {Array.from({ length: 6 }).map((_, i) => (
                          <div
                            key={i}
                            className="h-14 rounded-xl bg-white/[0.06] animate-pulse"
                          />
                        ))}
                      </div>
                    ) : relatedTracks.length === 0 ? (
                      <div className="py-16 text-center text-sm text-white/50">
                        <Sparkles
                          className="w-6 h-6 mx-auto mb-2 text-white/35"
                          aria-hidden="true"
                        />
                        Belum ada rekomendasi lagu serupa untuk lagu ini.
                      </div>
                    ) : (
                      relatedTracks.map((item, idx) => (
                        <div
                          key={`rel-${item.videoId}`}
                          className="group flex items-center gap-2.5 px-2.5 sm:px-3 py-2 rounded-xl hover:bg-white/[0.08] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => playTrack(item, relatedTracks, idx)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <ArtworkImage
                              src={item.thumbnail}
                              alt={item.title}
                              seed={item.videoId}
                              sizes="44px"
                              className="w-10 h-10 shrink-0"
                              roundedClassName="rounded-lg"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-white truncate">
                                {item.title}
                              </p>
                              <p className="text-xs text-white/55 truncate">
                                {item.artist}
                              </p>
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => playNext(item)}
                            aria-label={`Putar ${item.title} berikutnya`}
                            title="Putar Berikutnya"
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/[0.12] transition-colors cursor-pointer"
                          >
                            <ListPlus className="w-4 h-4" aria-hidden="true" />
                          </button>

                          <button
                            type="button"
                            onClick={(e) => openTrackMenu(item, e.currentTarget)}
                            aria-label={`Opsi lainnya untuk ${item.title}`}
                            className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full text-white/55 hover:text-white hover:bg-white/[0.12] transition-colors cursor-pointer"
                          >
                            <MoreHorizontal
                              className="w-4 h-4"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              ) : fullScreenPanel === 'queue' ? (
                <div className="flex-1 min-h-0 flex flex-col px-0.5 sm:px-4 py-2">
                  {/* Queue / History Header & Autoplay Toggle */}
                  <div className="flex flex-wrap items-center justify-between gap-2 px-1 sm:px-2 pb-3 border-b border-white/[0.08] shrink-0">
                    <div className="flex items-center gap-1 p-1 rounded-full bg-white/[0.1]">
                      <button
                        type="button"
                        onClick={() => setQueueTab('upnext')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          queueTab === 'upnext'
                            ? 'bg-white text-[#0B0B0E]'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                        Antrean ({queue.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setQueueTab('history')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                          queueTab === 'history'
                            ? 'bg-white text-[#0B0B0E]'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        <History className="w-3.5 h-3.5" aria-hidden="true" />
                        Riwayat ({recentlyPlayed.length})
                      </button>
                    </div>

                    {queueTab === 'upnext' && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={toggleAutoplay}
                          aria-pressed={autoplayEnabled}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                            autoplayEnabled
                              ? 'bg-[#FA243C]/22 text-white'
                              : 'bg-white/[0.1] text-white/65 hover:text-white'
                          }`}
                        >
                          <InfinityIcon className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Otomatis</span>
                        </button>
                        {hasUpcoming && (
                          <button
                            type="button"
                            onClick={clearUpcoming}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-semibold text-white/65 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Bersihkan
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Queue / History Scrollable List */}
                  <div className="flex-1 min-h-0 overflow-y-auto pt-3 space-y-1">
                    {queueTab === 'history' ? (
                      recentlyPlayed.length === 0 ? (
                        <div className="py-16 text-center text-sm text-white/50">
                          <Clock className="w-6 h-6 mx-auto mb-2 text-white/35" aria-hidden="true" />
                          Belum ada riwayat lagu yang diputar.
                        </div>
                      ) : (
                        recentlyPlayed.map((item, idx) => {
                          const isNow = currentTrack.videoId === item.videoId;
                          return (
                            <button
                              key={`hist-${item.videoId}-${idx}`}
                              type="button"
                              onClick={() => playTrack(item, recentlyPlayed, idx)}
                              className={`w-full flex items-center gap-3 px-2.5 sm:px-3 py-2.5 rounded-xl transition-colors text-left cursor-pointer ${
                                isNow
                                  ? 'bg-white/[0.14] text-white'
                                  : 'hover:bg-white/[0.08] text-white/85'
                              }`}
                            >
                              <ArtworkImage
                                src={item.thumbnail}
                                alt={item.title}
                                seed={item.videoId}
                                sizes="44px"
                                className="w-10 h-10 shrink-0"
                                roundedClassName="rounded-lg"
                              />
                              <div className="min-w-0 flex-1">
                                <p
                                  className={`text-sm font-semibold truncate ${
                                    isNow ? 'text-[#FA243C]' : 'text-white'
                                  }`}
                                >
                                  {item.title}
                                </p>
                                <p className="text-xs text-white/55 truncate">
                                  {item.artist}
                                </p>
                              </div>
                              {item.duration && (
                                <span className="text-xs font-mono tabular-nums text-white/45 shrink-0">
                                  {item.duration}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )
                    ) : (
                      <>
                        {queue.map((item, idx) => {
                          const active = idx === currentIndex;
                          const isUpcoming = idx > currentIndex;
                          return (
                            <div
                              key={`${item.videoId}-${idx}`}
                              className={`group flex items-center gap-2 px-2.5 sm:px-3 py-2 rounded-xl transition-colors ${
                                active
                                  ? 'bg-white/[0.14] text-white'
                                  : 'hover:bg-white/[0.08] text-white/85'
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => playTrack(item, queue, idx)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <ArtworkImage
                                  src={item.thumbnail}
                                  alt={item.title}
                                  seed={item.videoId}
                                  sizes="44px"
                                  className="w-10 h-10 shrink-0"
                                  roundedClassName="rounded-lg"
                                />
                                <div className="min-w-0 flex-1">
                                  <p
                                    className={`text-sm font-semibold truncate ${
                                      active ? 'text-[#FA243C]' : 'text-white'
                                    }`}
                                  >
                                    {item.title}
                                  </p>
                                  <p className="text-xs text-white/55 truncate">
                                    {item.artist}
                                  </p>
                                </div>
                              </button>

                              {isUpcoming && (
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {idx > currentIndex + 1 && (
                                    <button
                                      type="button"
                                      onClick={() => reorderQueue(idx, idx - 1)}
                                      aria-label={`Naikkan ${item.title} di antrean`}
                                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-white/45 hover:text-white hover:bg-white/[0.12] cursor-pointer"
                                    >
                                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                                    </button>
                                  )}
                                  {idx < queue.length - 1 && (
                                    <button
                                      type="button"
                                      onClick={() => reorderQueue(idx, idx + 1)}
                                      aria-label={`Turunkan ${item.title} di antrean`}
                                      className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-white/45 hover:text-white hover:bg-white/[0.12] cursor-pointer"
                                    >
                                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => removeFromQueue(idx)}
                                    aria-label={`Hapus ${item.title} dari antrean`}
                                    className="min-h-[32px] min-w-[32px] flex items-center justify-center rounded-full text-white/45 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                                  >
                                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </div>
                              )}

                              {item.duration && (
                                <span className="hidden sm:inline text-xs font-mono tabular-nums text-white/45 shrink-0 w-10 text-right">
                                  {item.duration}
                                </span>
                              )}
                            </div>
                          );
                        })}

                        {autoplayEnabled && (
                          <div className="pt-4 pb-6 px-3 flex items-center gap-2 text-xs text-white/45">
                            {isAutoplayLoading ? (
                              <Loader2
                                className="w-3.5 h-3.5 animate-spin text-[#FA243C]"
                                aria-hidden="true"
                              />
                            ) : (
                              <InfinityIcon
                                className="w-3.5 h-3.5 text-[#FA243C]"
                                aria-hidden="true"
                              />
                            )}
                            <span>
                              Putar Otomatis aktif — lagu serupa akan dimuat otomatis saat antrean berakhir.
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              ) : (
                <LyricsView
                  lyrics={lyrics}
                  loading={lyricsLoading}
                  isPlaying={isPlaying}
                  isVisible={isLyricsVisible}
                  onSeek={seekTo}
                />
              )}
            </div>
          </div>

          {/* Portrait Mobile / Tablet Apple Music Bottom Dock (hidden in desktop/landscape split view) */}
          {!isSplit && (
          <div className="relative z-20 shrink-0 px-5 pt-1 pb-[max(0.85rem,env(safe-area-inset-bottom))]">
            {/* Compact Apple Music mini transport bar when viewing Lyrics / Queue / Related on mobile */}
            {fullScreenPanel !== 'cover' && (
              <div className="mb-2">
                <FullScreenProgress
                  fallbackDuration={fallbackDuration}
                  compact
                  onSeek={seekTo}
                />
                <div className="mt-1 flex items-center justify-center gap-8">
                  <button
                    type="button"
                    onClick={prevTrack}
                    aria-label="Lagu sebelumnya"
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center text-white/90 active:scale-90 transition-transform cursor-pointer"
                  >
                    <SkipBack className="w-6 h-6 fill-current" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={togglePlayPause}
                    aria-label={isPlaying ? 'Jeda lagu' : 'Putar lagu'}
                    className="min-h-[48px] min-w-[48px] flex items-center justify-center rounded-full bg-white/[0.16] text-white active:scale-95 transition-transform cursor-pointer"
                  >
                    {isBuffering ? (
                      <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
                    ) : isPlaying ? (
                      <Pause className="w-6 h-6 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="w-6 h-6 fill-current translate-x-[1.5px]" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={nextTrack}
                    aria-label="Lagu berikutnya"
                    className="min-h-[42px] min-w-[42px] flex items-center justify-center text-white/90 active:scale-90 transition-transform cursor-pointer"
                  >
                    <SkipForward className="w-6 h-6 fill-current" aria-hidden="true" />
                  </button>
                </div>
              </div>
            )}

            {/* Mobile expandable Audio Tools Drawer (EQ, Timer, Speed, Autoplay) */}
            {mobileToolsOpen && (
              <div
                data-testid="mobile-audio-tools"
                className="mb-3 rounded-2xl bg-[#181820]/94 backdrop-blur-xl border border-white/[0.14] p-3 shadow-[0_18px_48px_rgba(0,0,0,0.65)] space-y-2.5"
              >
                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileToolsOpen(false);
                      openAudioSettings();
                    }}
                    className={`inline-flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-semibold cursor-pointer ${
                      audioModActive
                        ? 'bg-white text-[#0B0B0E]'
                        : 'bg-white/[0.08] text-white/85'
                    }`}
                  >
                    <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                    <span>EQ</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTimerMenuOpen((prev) => !prev)}
                    className={`inline-flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-semibold cursor-pointer ${
                      sleepTimerMode !== 'off'
                        ? 'bg-white text-[#0B0B0E]'
                        : 'bg-white/[0.08] text-white/85'
                    }`}
                  >
                    <Moon className="w-4 h-4" aria-hidden="true" />
                    <span className="tabular-nums">
                      {sleepTimerMode === 'off'
                        ? 'Timer'
                        : sleepTimerMode === 'end_of_track'
                          ? 'Akhir'
                          : formatSleepTimerRemaining(sleepTimerRemainingMs)}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={cycleSpeed}
                    className={`inline-flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-semibold tabular-nums cursor-pointer ${
                      playbackRate !== 1
                        ? 'bg-white text-[#0B0B0E]'
                        : 'bg-white/[0.08] text-white/85'
                    }`}
                  >
                    <Gauge className="w-4 h-4" aria-hidden="true" />
                    <span>{playbackRate}x</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleAutoplay}
                    className={`inline-flex flex-col items-center justify-center gap-1 py-2 rounded-xl text-[11px] font-semibold cursor-pointer ${
                      autoplayEnabled
                        ? 'bg-[#FA243C]/25 text-white border border-[#FA243C]/45'
                        : 'bg-white/[0.08] text-white/85'
                    }`}
                  >
                    <InfinityIcon className="w-4 h-4" aria-hidden="true" />
                    <span>Auto</span>
                  </button>
                </div>

                {timerMenuOpen && (
                  <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/[0.08]">
                    {TIMER_OPTIONS.map((opt) => (
                      <button
                        key={opt.mode}
                        type="button"
                        onClick={() => {
                          setSleepTimer(opt.mode);
                          setTimerMenuOpen(false);
                        }}
                        className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          sleepTimerMode === opt.mode
                            ? 'bg-[#FA243C] text-white'
                            : 'bg-white/[0.06] text-white/80'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Iconic Apple Music 4-Icon Bottom Bar: Lyrics · Audio Tools · Related · Queue */}
            <div className="flex items-center justify-around max-w-sm mx-auto">
              <button
                type="button"
                onClick={() => toggleMobilePanel('lyrics')}
                aria-label="Lirik"
                aria-pressed={fullScreenPanel === 'lyrics'}
                data-testid="mobile-dock-lyrics"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  fullScreenPanel === 'lyrics'
                    ? 'bg-white text-[#0B0B0E] shadow-md'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <MessageSquareQuote className="w-5 h-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setMobileToolsOpen((prev) => !prev)}
                aria-label="Pengaturan audio, EQ, dan timer"
                aria-expanded={mobileToolsOpen}
                data-testid="mobile-dock-audio"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  mobileToolsOpen || audioModActive || sleepTimerMode !== 'off'
                    ? 'bg-white/[0.2] text-white'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <SlidersHorizontal className="w-5 h-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => toggleMobilePanel('related')}
                aria-label="Lagu serupa"
                aria-pressed={fullScreenPanel === 'related'}
                data-testid="mobile-dock-related"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  fullScreenPanel === 'related'
                    ? 'bg-white text-[#0B0B0E] shadow-md'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <Sparkles className="w-5 h-5" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => toggleMobilePanel('queue')}
                aria-label="Antrean lagu"
                aria-pressed={fullScreenPanel === 'queue'}
                data-testid="mobile-dock-queue"
                className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition-colors cursor-pointer ${
                  fullScreenPanel === 'queue'
                    ? 'bg-white text-[#0B0B0E] shadow-md'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                <ListMusic className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(overlayContent, document.body);
}
