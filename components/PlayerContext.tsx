'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  CrossfadeSeconds,
  EqPresetId,
  EqSettings,
  FullScreenPanel,
  ListeningStats,
  LyricsPayload,
  PlaybackRate,
  RepeatMode,
  SharedPlaylistPayload,
  SleepTimerMode,
  Track,
  UserPlaylist,
} from '@/lib/types';
import {
  appendPlayLast,
  buildShareTrackUrl,
  clearUpcomingQueue,
  dedupeTracks,
  getNextTrackIndex,
  getPrevTrackIndex,
  insertPlayNext,
  pushRecentTrack,
  removeQueueItem,
  reorderQueueItem,
  toggleFavoriteTrack,
} from '@/lib/player-utils';
import {
  addTrackToUserPlaylist,
  createUserPlaylist,
  deleteUserPlaylist,
  removeTrackFromUserPlaylist,
  reorderUserPlaylistTracks,
  toggleTrackInUserPlaylist,
  updateUserPlaylistMeta,
} from '@/lib/playlist-utils';
import {
  applyEqPreset,
  computeCrossfadeGain,
  DEFAULT_EQ_SETTINGS,
  EQ_BANDS,
  isEqActive,
  sanitizeCrossfade,
  sanitizeEqSettings,
  updateEqBand,
} from '@/lib/audio-eq';
import {
  addListeningSeconds,
  buildSharePlaylistUrl,
  EMPTY_LISTENING_STATS,
  exportLibraryBackup,
  parseAndMergeLibraryBackup,
  recordTrackPlayStat,
  sanitizeListeningStats,
  type LibraryImportResult,
} from '@/lib/library-transfer';
import { toMediaSessionArtwork } from '@/lib/artwork';
import { clampLyricOffset } from '@/lib/lyrics-parser';
import { resolveReopenPanel } from '@/lib/lyrics-scroll';

const FAVORITES_KEY = 'gemamusic_favorites_v1';
const RECENT_KEY = 'gemamusic_recent_v1';
const SEARCHES_KEY = 'gemamusic_searches_v1';
const PLAYLISTS_KEY = 'gemamusic_playlists_v1';
const LYRIC_OFFSETS_KEY = 'gemamusic_lyric_offsets_v1';
const AUTOPLAY_KEY = 'gemamusic_autoplay_v1';
const EQ_KEY = 'gemamusic_audio_eq_v1';
const CROSSFADE_KEY = 'gemamusic_crossfade_v1';
const STATS_KEY = 'gemamusic_stats_v1';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  stopVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  setPlaybackRate?: (suggestedRate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

declare global {
  interface Window {
    YT?: {
      Player: new (
        element: HTMLElement | string,
        options: {
          height?: string | number;
          width?: string | number;
          videoId?: string;
          playerVars?: Record<string, string | number>;
          events?: {
            onReady?: () => void;
            onStateChange?: (event: { data: number }) => void;
            onError?: () => void;
          };
        }
      ) => YTPlayerInstance;
      PlayerState?: {
        ENDED: number;
        PLAYING: number;
        PAUSED: number;
        BUFFERING: number;
      };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve) => {
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    const existing = document.querySelector(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existing) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      document.head.appendChild(script);
    }
  });

  return ytApiPromise;
}

interface PlayerTimeContextValue {
  currentTime: number;
  duration: number;
}

export interface TrackMenuAnchor {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

export interface TrackMenuState {
  track: Track;
  anchorRect?: TrackMenuAnchor;
}

interface PlayerContextValue {
  currentTrack: Track | null;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  isBuffering: boolean;
  audioError: string | null;
  volume: number;
  isMuted: boolean;
  shuffle: boolean;
  repeatMode: RepeatMode;
  autoplayEnabled: boolean;
  isAutoplayLoading: boolean;
  playbackRate: PlaybackRate;
  sleepTimerMode: SleepTimerMode;
  sleepTimerEndsAt: number | null;
  sleepTimerRemainingMs: number;
  lyrics: LyricsPayload | null;
  lyricsLoading: boolean;
  lyricOffset: number;
  audioEngine: 'html5' | 'yt';
  eqSettings: EqSettings;
  crossfadeSeconds: CrossfadeSeconds;
  singMode: boolean;
  audioSettingsOpen: boolean;
  listeningStats: ListeningStats;
  isFullScreenOpen: boolean;
  fullScreenPanel: FullScreenPanel;
  favorites: Track[];
  recentlyPlayed: Track[];
  recentSearches: string[];
  playlists: UserPlaylist[];
  playlistPickerTrack: Track | null;
  trackMenuState: TrackMenuState | null;
  songInfoTrack: Track | null;
  lyricsShareOpen: boolean;
  toastMessage: string | null;
  playTrack: (track: Track, newQueue?: Track[], startIndex?: number) => void;
  playQueue: (
    tracks: Track[],
    startIndex?: number,
    enableShuffle?: boolean
  ) => void;
  addToQueue: (track: Track) => void;
  playNext: (track: Track) => void;
  playLast: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  reorderQueue: (fromIndex: number, toIndex: number) => void;
  clearUpcoming: () => void;
  startStation: (track: Track) => Promise<void>;
  togglePlayPause: () => void;
  pausePlayback: () => void;
  nextTrack: () => void;
  prevTrack: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleAutoplay: () => void;
  setPlaybackRate: (rate: PlaybackRate) => void;
  setSleepTimer: (mode: SleepTimerMode) => void;
  setEqPreset: (preset: Exclude<EqPresetId, 'custom'>) => void;
  setEqBandGain: (bandIndex: number, gainDb: number) => void;
  resetEq: () => void;
  setCrossfadeSeconds: (seconds: CrossfadeSeconds) => void;
  toggleSingMode: () => void;
  openAudioSettings: () => void;
  closeAudioSettings: () => void;
  resetListeningStats: () => void;
  shareTrackLink: (track: Track) => void;
  sharePlaylistLink: (playlist: UserPlaylist) => void;
  exportLibraryBackupJson: () => void;
  importLibraryBackupJson: (jsonText: string) => LibraryImportResult;
  importSharedPlaylist: (payload: SharedPlaylistPayload) => UserPlaylist | null;
  toggleFavorite: (track: Track) => void;
  isFavorite: (videoId: string) => boolean;
  createPlaylist: (
    name: string,
    description?: string,
    initialTracks?: Track[]
  ) => UserPlaylist | null;
  updatePlaylist: (
    playlistId: string,
    name: string,
    description?: string
  ) => boolean;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => boolean;
  removeTrackFromPlaylist: (playlistId: string, videoId: string) => void;
  toggleTrackInPlaylist: (playlistId: string, track: Track) => void;
  moveTrackInPlaylist: (
    playlistId: string,
    fromIndex: number,
    toIndex: number
  ) => void;
  openPlaylistPicker: (track: Track) => void;
  closePlaylistPicker: () => void;
  openTrackMenu: (track: Track, anchorEl?: HTMLElement | null) => void;
  closeTrackMenu: () => void;
  openSongInfo: (track: Track) => void;
  closeSongInfo: () => void;
  openLyricsShare: () => void;
  closeLyricsShare: () => void;
  openFullScreen: (panel?: FullScreenPanel) => void;
  closeFullScreen: () => void;
  setFullScreenPanel: (panel: FullScreenPanel) => void;
  adjustLyricOffset: (deltaSeconds: number) => void;
  resetLyricOffset: () => void;
  recordSearch: (term: string) => void;
  clearRecentSearches: () => void;
  removeRecentSearch: (term: string) => void;
  showToast: (message: string) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);
const PlayerTimeContext = createContext<PlayerTimeContextValue>({
  currentTime: 0,
  duration: 0,
});

function safeReadStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function PlayerProvider({
  children,
  initialSharedTrack = null,
}: {
  children: React.ReactNode;
  initialSharedTrack?: Track | null;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const ytReadyRef = useRef(false);
  const pendingYtVideoRef = useRef<string | null>(null);
  const trackFetchAbortRef = useRef<AbortController | null>(null);

  const [engine, setEngine] = useState<'html5' | 'yt'>('html5');
  const engineRef = useRef<'html5' | 'yt'>('html5');

  const [queue, setQueue] = useState<Track[]>(() =>
    initialSharedTrack ? [initialSharedTrack] : []
  );
  const [currentIndex, setCurrentIndex] = useState<number>(() =>
    initialSharedTrack ? 0 : -1
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolumeState] = useState(0.85);
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [autoplayEnabled, setAutoplayEnabled] = useState(true);
  const [isAutoplayLoading, setIsAutoplayLoading] = useState(false);
  const [playbackRate, setPlaybackRateState] = useState<PlaybackRate>(1);
  const [sleepTimerMode, setSleepTimerModeState] =
    useState<SleepTimerMode>('off');
  const [sleepTimerEndsAt, setSleepTimerEndsAt] = useState<number | null>(null);
  const [sleepTimerRemainingMs, setSleepTimerRemainingMs] = useState(0);

  const [lyricsState, setLyricsState] = useState<{
    videoId: string | null;
    payload: LyricsPayload | null;
  }>({ videoId: null, payload: null });

  const audioCtxRef = useRef<AudioContext | null>(null);
  const eqFiltersRef = useRef<BiquadFilterNode[]>([]);
  const vocalCutFilterRef = useRef<BiquadFilterNode | null>(null);
  const audioGraphConnectedRef = useRef(false);

  const [eqSettings, setEqSettings] = useState<EqSettings>(DEFAULT_EQ_SETTINGS);
  const [crossfadeSeconds, setCrossfadeSecondsState] =
    useState<CrossfadeSeconds>(0);
  const [singMode, setSingMode] = useState(false);
  const [audioSettingsOpen, setAudioSettingsOpen] = useState(false);
  const [listeningStats, setListeningStats] = useState<ListeningStats>(
    EMPTY_LISTENING_STATS
  );

  const [isFullScreenOpen, setIsFullScreenOpen] = useState(false);
  const [fullScreenPanel, setFullScreenPanelState] =
    useState<FullScreenPanel>('lyrics');
  const fullScreenPanelRef = useRef<FullScreenPanel>('lyrics');

  const setFullScreenPanel = useCallback((panel: FullScreenPanel) => {
    fullScreenPanelRef.current = panel;
    setFullScreenPanelState(panel);
  }, []);

  const [favorites, setFavorites] = useState<Track[]>([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState<Track[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<UserPlaylist[]>([]);
  const [lyricOffsets, setLyricOffsets] = useState<Record<string, number>>({});
  const [playlistPickerTrack, setPlaylistPickerTrack] = useState<Track | null>(
    null
  );
  const [trackMenuState, setTrackMenuState] = useState<TrackMenuState | null>(
    null
  );
  const [songInfoTrack, setSongInfoTrack] = useState<Track | null>(null);
  const [lyricsShareOpen, setLyricsShareOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [hydrated, setHydrated] = useState(false);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Hydrate client-side storage asynchronously after mount
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setFavorites(safeReadStorage<Track[]>(FAVORITES_KEY, []));
      setRecentlyPlayed(safeReadStorage<Track[]>(RECENT_KEY, []));
      setRecentSearches(safeReadStorage<string[]>(SEARCHES_KEY, []));
      setPlaylists(safeReadStorage<UserPlaylist[]>(PLAYLISTS_KEY, []));
      setLyricOffsets(
        safeReadStorage<Record<string, number>>(LYRIC_OFFSETS_KEY, {})
      );
      setAutoplayEnabled(safeReadStorage<boolean>(AUTOPLAY_KEY, true));
      setEqSettings(
        sanitizeEqSettings(safeReadStorage<unknown>(EQ_KEY, DEFAULT_EQ_SETTINGS))
      );
      setCrossfadeSecondsState(
        sanitizeCrossfade(safeReadStorage<unknown>(CROSSFADE_KEY, 0))
      );
      setListeningStats(
        sanitizeListeningStats(
          safeReadStorage<unknown>(STATS_KEY, EMPTY_LISTENING_STATS)
        )
      );
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // Ignore quota errors
    }
  }, [favorites, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentlyPlayed));
    } catch {
      // Ignore quota errors
    }
  }, [recentlyPlayed, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(SEARCHES_KEY, JSON.stringify(recentSearches));
    } catch {
      // Ignore quota errors
    }
  }, [recentSearches, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(PLAYLISTS_KEY, JSON.stringify(playlists));
    } catch {
      // Ignore quota errors
    }
  }, [playlists, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        LYRIC_OFFSETS_KEY,
        JSON.stringify(lyricOffsets)
      );
    } catch {
      // Ignore quota errors
    }
  }, [lyricOffsets, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(AUTOPLAY_KEY, JSON.stringify(autoplayEnabled));
    } catch {
      // Ignore quota errors
    }
  }, [autoplayEnabled, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(EQ_KEY, JSON.stringify(eqSettings));
    } catch {
      // Ignore quota errors
    }
  }, [eqSettings, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        CROSSFADE_KEY,
        JSON.stringify(crossfadeSeconds)
      );
    } catch {
      // Ignore quota errors
    }
  }, [crossfadeSeconds, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(STATS_KEY, JSON.stringify(listeningStats));
    } catch {
      // Ignore quota errors
    }
  }, [listeningStats, hydrated]);

  const playlistsRef = useRef<UserPlaylist[]>([]);
  const favoritesRef = useRef<Track[]>([]);
  const statsRef = useRef<ListeningStats>(EMPTY_LISTENING_STATS);

  useEffect(() => {
    playlistsRef.current = playlists;
  }, [playlists]);

  useEffect(() => {
    favoritesRef.current = favorites;
  }, [favorites]);

  useEffect(() => {
    statsRef.current = listeningStats;
  }, [listeningStats]);

  const currentTrack =
    currentIndex >= 0 && currentIndex < queue.length ? queue[currentIndex] : null;

  const stateRef = useRef({
    currentIndex,
    queue,
    repeatMode,
    shuffle,
    volume,
    isMuted,
    autoplayEnabled,
    playbackRate,
    sleepTimerMode,
  });

  useEffect(() => {
    engineRef.current = engine;
  }, [engine]);

  useEffect(() => {
    stateRef.current = {
      currentIndex,
      queue,
      repeatMode,
      shuffle,
      volume,
      isMuted,
      autoplayEnabled,
      playbackRate,
      sleepTimerMode,
    };
  }, [
    currentIndex,
    queue,
    repeatMode,
    shuffle,
    volume,
    isMuted,
    autoplayEnabled,
    playbackRate,
    sleepTimerMode,
  ]);

  const pauseActiveEngine = useCallback(() => {
    if (engineRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    setIsPlaying(false);
  }, []);

  // Sleep Timer countdown interval
  useEffect(() => {
    if (!sleepTimerEndsAt) return;
    const interval = setInterval(() => {
      const remaining = sleepTimerEndsAt - Date.now();
      if (remaining <= 0) {
        clearInterval(interval);
        setSleepTimerRemainingMs(0);
        setSleepTimerEndsAt(null);
        setSleepTimerModeState('off');
        pauseActiveEngine();
        showToast('Pengatur waktu tidur selesai — musik dijeda');
      } else {
        setSleepTimerRemainingMs(remaining);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [sleepTimerEndsAt, pauseActiveEngine, showToast]);

  const advanceOrAutoplay = useCallback(
    async (triggeredByTrackEnd: boolean) => {
      const {
        currentIndex: idx,
        queue: q,
        repeatMode: rep,
        shuffle: shuf,
        autoplayEnabled: autoplay,
        sleepTimerMode: timerMode,
      } = stateRef.current;

      if (triggeredByTrackEnd && timerMode === 'end_of_track') {
        setSleepTimerModeState('off');
        setSleepTimerEndsAt(null);
        setSleepTimerRemainingMs(0);
        pauseActiveEngine();
        showToast('Musik dijeda di akhir lagu');
        return;
      }

      const nextIdx = getNextTrackIndex(idx, q.length, rep, shuf);
      if (nextIdx >= 0) {
        if (nextIdx === idx) {
          if (
            engineRef.current === 'yt' &&
            ytPlayerRef.current &&
            ytReadyRef.current
          ) {
            ytPlayerRef.current.seekTo(0, true);
            ytPlayerRef.current.playVideo();
          } else if (audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          }
          setCurrentTime(0);
          return;
        }
        setCurrentIndex(nextIdx);
        if (q[nextIdx]) {
          setRecentlyPlayed((prev) => pushRecentTrack(prev, q[nextIdx]));
        }
        return;
      }

      // Apple Music Autoplay Infinity: fetch related station tracks at end of queue
      const seedTrack = q[idx] || q[q.length - 1];
      if (autoplay && seedTrack?.videoId) {
        setIsAutoplayLoading(true);
        try {
          const res = await fetch(
            `/api/music/station/${encodeURIComponent(seedTrack.videoId)}`
          );
          if (res.ok) {
            const payload = (await res.json()) as { tracks?: Track[] };
            const existingIds = new Set(q.map((t) => t.videoId));
            const fresh = (payload.tracks || []).filter(
              (t) => t?.videoId && !existingIds.has(t.videoId)
            );
            if (fresh.length > 0) {
              const nextQueue = dedupeTracks([...q, ...fresh]);
              const targetIdx = q.length;
              setQueue(nextQueue);
              setCurrentIndex(targetIdx);
              if (nextQueue[targetIdx]) {
                setRecentlyPlayed((prev) =>
                  pushRecentTrack(prev, nextQueue[targetIdx])
                );
              }
              showToast('Putar Otomatis melanjutkan lagu serupa');
              return;
            }
          }
        } catch {
          // Graceful stop
        } finally {
          setIsAutoplayLoading(false);
        }
      }

      setIsPlaying(false);
    },
    [pauseActiveEngine, showToast]
  );

  const nextTrack = useCallback(() => {
    void advanceOrAutoplay(false);
  }, [advanceOrAutoplay]);

  const handleTrackEnded = useCallback(() => {
    void advanceOrAutoplay(true);
  }, [advanceOrAutoplay]);

  const nextTrackRef = useRef(handleTrackEnded);
  useEffect(() => {
    nextTrackRef.current = handleTrackEnded;
  }, [handleTrackEnded]);

  const altFallbackRef = useRef<string | null>(null);
  const triedAltRef = useRef(false);

  // Launch browser-side YouTube audio engine when direct server stream hits datacenter bot-check
  const startYouTubeAudioFallback = useCallback(
    async (videoId: string, alternateId?: string | null) => {
      setEngine('yt');
      engineRef.current = 'yt';
      setAudioError(null);
      setIsBuffering(true);
      altFallbackRef.current = alternateId || null;
      triedAltRef.current = false;

      // Try exact studio videoId first so audio timing matches studio LRCLIB timestamps;
      // only fall back to the duration-matched Official Audio alternate if embed fails.
      const initialYtId = videoId;
      pendingYtVideoRef.current = initialYtId;

      try {
        await loadYouTubeIframeAPI();
        if (!ytContainerRef.current || !window.YT?.Player) {
          setIsBuffering(false);
          return;
        }

        if (ytPlayerRef.current && ytReadyRef.current) {
          ytPlayerRef.current.loadVideoById(initialYtId);
          ytPlayerRef.current.setVolume(
            stateRef.current.isMuted
              ? 0
              : Math.round(stateRef.current.volume * 100)
          );
          ytPlayerRef.current.playVideo();
          return;
        }

        if (ytPlayerRef.current) return;

        ytPlayerRef.current = new window.YT.Player(ytContainerRef.current, {
          height: '1',
          width: '1',
          videoId: initialYtId,
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            iv_load_policy: 3,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
          },
          events: {
            onReady: () => {
              ytReadyRef.current = true;
              const targetId = pendingYtVideoRef.current;
              if (ytPlayerRef.current) {
                ytPlayerRef.current.setVolume(
                  stateRef.current.isMuted
                    ? 0
                    : Math.round(stateRef.current.volume * 100)
                );
                if (targetId && targetId !== initialYtId) {
                  ytPlayerRef.current.loadVideoById(targetId);
                }
                ytPlayerRef.current.playVideo();
              }
            },
            onStateChange: (event) => {
              if (engineRef.current !== 'yt') return;
              const YTState = window.YT?.PlayerState;
              if (!YTState) return;
              if (event.data === YTState.PLAYING) {
                setIsPlaying(true);
                setIsBuffering(false);
                setAudioError(null);
                const d = ytPlayerRef.current?.getDuration?.() || 0;
                if (d > 0) setDuration(d);
              } else if (event.data === YTState.PAUSED) {
                setIsPlaying(false);
                setIsBuffering(false);
              } else if (event.data === YTState.BUFFERING) {
                setIsBuffering(true);
              } else if (event.data === YTState.ENDED) {
                nextTrackRef.current();
              }
            },
            onError: () => {
              if (engineRef.current !== 'yt') return;
              const currentVid =
                stateRef.current.queue[stateRef.current.currentIndex]?.videoId;
              // Retry once with the original videoId if alternate failed (or vice versa)
              if (!triedAltRef.current && currentVid && ytPlayerRef.current) {
                triedAltRef.current = true;
                const retryId =
                  altFallbackRef.current && pendingYtVideoRef.current !== currentVid
                    ? currentVid
                    : altFallbackRef.current;
                if (retryId && retryId !== pendingYtVideoRef.current) {
                  pendingYtVideoRef.current = retryId;
                  ytPlayerRef.current.loadVideoById(retryId);
                  ytPlayerRef.current.playVideo();
                  return;
                }
              }
              setIsBuffering(false);
              setIsPlaying(false);
            },
          },
        });
      } catch {
        setIsBuffering(false);
      }
    },
    []
  );

  // Poll active audio engine tightly (80ms) when synced lyrics are visible (including desktop side-by-side view),
  // 260ms otherwise; skip ticks when browser tab is hidden to save battery and CPU on all devices.
  const highPrecisionLyrics =
    isFullScreenOpen &&
    (fullScreenPanel === 'lyrics' || fullScreenPanel === 'cover');

  useEffect(() => {
    if (engine === 'yt') {
      const intervalMs = highPrecisionLyrics ? 80 : 260;
      const interval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        const player = ytPlayerRef.current;
        if (!player || !ytReadyRef.current) return;
        try {
          const YTState = window.YT?.PlayerState;
          if (YTState && player.getPlayerState() === YTState.PLAYING) {
            const t = player.getCurrentTime();
            if (Number.isFinite(t) && t >= 0) {
              setCurrentTime(t);
            }
          }
          const d = player.getDuration();
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
          }
        } catch {
          // Ignore transient player reads
        }
      }, intervalMs);
      return () => clearInterval(interval);
    }

    if (engine === 'html5' && highPrecisionLyrics && isPlaying) {
      const interval = setInterval(() => {
        if (typeof document !== 'undefined' && document.hidden) return;
        const audio = audioRef.current;
        if (!audio || audio.paused) return;
        const t = audio.currentTime;
        if (Number.isFinite(t) && t >= 0) {
          setCurrentTime(t);
        }
      }, 80);
      return () => clearInterval(interval);
    }
  }, [engine, highPrecisionLyrics, isPlaying]);

  // Fetch track detail, synced lyrics, and Up Next queue (with metadata + duration hints)
  const activeVideoId = currentTrack?.videoId || null;
  const activeTitleHint = currentTrack?.title || '';
  const activeArtistHint = currentTrack?.artist || '';
  const activeDurationHint = currentTrack?.durationSeconds || 0;

  useEffect(() => {
    if (!activeVideoId) return;

    if (trackFetchAbortRef.current) {
      trackFetchAbortRef.current.abort();
    }
    const controller = new AbortController();
    trackFetchAbortRef.current = controller;

    const trackParams = new URLSearchParams();
    if (activeTitleHint) trackParams.set('title', activeTitleHint);
    if (activeArtistHint) trackParams.set('artist', activeArtistHint);
    if (activeDurationHint > 0) {
      trackParams.set('duration', String(Math.round(activeDurationHint)));
    }
    const qs = trackParams.toString();

    fetch(
      `/api/music/track/${encodeURIComponent(activeVideoId)}${qs ? `?${qs}` : ''}`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((detail) => {
        if (controller.signal.aborted) return;
        setLyricsState({
          videoId: activeVideoId,
          payload: detail?.lyrics || null,
        });
        if (detail?.durationSeconds > 0) {
          setDuration((prev) => (prev > 0 ? prev : detail.durationSeconds));
        }
        if (Array.isArray(detail?.queue) && detail.queue.length > 1) {
          setQueue((prev) => {
            if (prev.length > 1) return prev;
            return dedupeTracks([...prev, ...detail.queue]);
          });
        }
      })
      .catch((err) => {
        if ((err as Error)?.name !== 'AbortError') {
          setLyricsState({ videoId: activeVideoId, payload: null });
        }
      });

    return () => controller.abort();
  }, [activeVideoId, activeTitleHint, activeArtistHint, activeDurationHint]);

  const lyricOffset = activeVideoId ? (lyricOffsets[activeVideoId] ?? 0) : 0;

  const adjustLyricOffset = useCallback((deltaSeconds: number) => {
    const vId = stateRef.current.queue[stateRef.current.currentIndex]?.videoId;
    if (!vId) return;
    setLyricOffsets((prev) => {
      const nextVal = clampLyricOffset((prev[vId] ?? 0) + deltaSeconds);
      const nextMap = { ...prev };
      if (nextVal === 0) {
        delete nextMap[vId];
      } else {
        nextMap[vId] = nextVal;
      }
      const keys = Object.keys(nextMap);
      if (keys.length > 100) {
        delete nextMap[keys[0]];
      }
      return nextMap;
    });
  }, []);

  const resetLyricOffset = useCallback(() => {
    const vId = stateRef.current.queue[stateRef.current.currentIndex]?.videoId;
    if (!vId) return;
    setLyricOffsets((prev) => {
      if (!(vId in prev)) return prev;
      const nextMap = { ...prev };
      delete nextMap[vId];
      return nextMap;
    });
  }, []);

  const lyricsLoading = Boolean(
    activeVideoId && lyricsState.videoId !== activeVideoId
  );
  const lyrics =
    activeVideoId && lyricsState.videoId === activeVideoId
      ? lyricsState.payload
      : null;

  // Trigger audio playback when activeVideoId changes
  useEffect(() => {
    const audio = audioRef.current;
    if (!activeVideoId) {
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      if (ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.stopVideo();
      }
      return;
    }

    let cancelled = false;
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        ytPlayerRef.current.pauseVideo();
      } catch {
        // Ignore
      }
    }

    const streamUrl = `/api/music/stream/${encodeURIComponent(activeVideoId)}`;
    const probeParams = new URLSearchParams({ probe: '1' });
    if (currentTrack?.title) probeParams.set('title', currentTrack.title);
    if (currentTrack?.artist) probeParams.set('artist', currentTrack.artist);
    if (currentTrack?.durationSeconds && currentTrack.durationSeconds > 0) {
      probeParams.set('duration', String(Math.round(currentTrack.durationSeconds)));
    }

    // Reset playback metadata asynchronously and probe stream availability (clean 200 OK)
    Promise.resolve()
      .then(() => {
        if (cancelled) return null;
        setAudioError(null);
        setIsBuffering(true);
        setCurrentTime(0);
        setDuration(currentTrack?.durationSeconds || 0);
        return fetch(`${streamUrl}?${probeParams.toString()}`).then((res) =>
          res.ok ? res.json() : { available: false }
        );
      })
      .then((probe: { available?: boolean; fallbackVideoId?: string | null } | null) => {
        if (cancelled || !probe) return;
        if (probe.available) {
          setEngine('html5');
          engineRef.current = 'html5';
          if (audio) {
            audio.src = streamUrl;
            audio.load();
            const p = audio.play();
            if (p && typeof p.catch === 'function') {
              p.catch((err: unknown) => {
                if ((err as Error)?.name === 'AbortError') return;
                setIsPlaying(false);
                setIsBuffering(false);
              });
            }
          }
        } else {
          if (audio) {
            audio.pause();
            audio.removeAttribute('src');
          }
          startYouTubeAudioFallback(activeVideoId, probe.fallbackVideoId);
        }
      })
      .catch(() => {
        if (cancelled) return;
        startYouTubeAudioFallback(activeVideoId, null);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeVideoId, startYouTubeAudioFallback]);

  // Lazily wire Web Audio 5-Band EQ + Sing vocal-cut filter onto <audio> when active
  const ensureAudioEqGraph = useCallback(() => {
    if (audioGraphConnectedRef.current) {
      if (audioCtxRef.current?.state === 'suspended') {
        audioCtxRef.current.resume().catch(() => {});
      }
      return true;
    }
    const audio = audioRef.current;
    if (!audio || typeof window === 'undefined') return false;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const source = ctx.createMediaElementSource(audio);
      const filters = EQ_BANDS.map((band) => {
        const node = ctx.createBiquadFilter();
        node.type = band.type;
        node.frequency.value = band.frequency;
        if (band.type === 'peaking') node.Q.value = 1.05;
        node.gain.value = 0;
        return node;
      });

      const vocalCut = ctx.createBiquadFilter();
      vocalCut.type = 'peaking';
      vocalCut.frequency.value = 1650;
      vocalCut.Q.value = 0.85;
      vocalCut.gain.value = 0;

      let prevNode: AudioNode = source;
      for (const f of filters) {
        prevNode.connect(f);
        prevNode = f;
      }
      prevNode.connect(vocalCut);
      vocalCut.connect(ctx.destination);

      audioCtxRef.current = ctx;
      eqFiltersRef.current = filters;
      vocalCutFilterRef.current = vocalCut;
      audioGraphConnectedRef.current = true;
      return true;
    } catch {
      return false;
    }
  }, []);

  useEffect(() => {
    if (engine !== 'html5') return;
    if (!isEqActive(eqSettings) && !singMode && !audioGraphConnectedRef.current) {
      return;
    }
    if (!ensureAudioEqGraph()) return;

    const ctx = audioCtxRef.current;
    const now = ctx ? ctx.currentTime : 0;
    eqFiltersRef.current.forEach((node, idx) => {
      const targetGain = eqSettings.bands[idx] ?? 0;
      if (ctx) {
        node.gain.setTargetAtTime(targetGain, now, 0.03);
      } else {
        node.gain.value = targetGain;
      }
    });

    if (vocalCutFilterRef.current) {
      const vocalGain = singMode ? -12 : 0;
      if (ctx) {
        vocalCutFilterRef.current.gain.setTargetAtTime(vocalGain, now, 0.04);
      } else {
        vocalCutFilterRef.current.gain.value = vocalGain;
      }
    }
  }, [engine, eqSettings, singMode, ensureAudioEqGraph]);

  // Record Replay listening stats: count track play & accumulate listened seconds
  const lastRecordedTrackIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (!currentTrack?.videoId) {
      lastRecordedTrackIdRef.current = null;
      return;
    }
    if (lastRecordedTrackIdRef.current === currentTrack.videoId) return;
    lastRecordedTrackIdRef.current = currentTrack.videoId;
    setListeningStats((prev) => recordTrackPlayStat(prev, currentTrack));
  }, [currentTrack]);

  useEffect(() => {
    if (!isPlaying || !currentTrack?.videoId) return;
    const interval = setInterval(() => {
      const active = stateRef.current.queue[stateRef.current.currentIndex];
      if (active?.videoId) {
        setListeningStats((prev) => addListeningSeconds(prev, active, 5));
      }
    }, 5000);
    return () => clearInterval(interval);
  }, [isPlaying, currentTrack?.videoId]);

  // Sync volume, mute, crossfade envelope, and playback rate to active audio engine
  const crossfadeGain = useMemo(
    () =>
      isPlaying
        ? computeCrossfadeGain(currentTime, duration, crossfadeSeconds)
        : 1,
    [isPlaying, currentTime, duration, crossfadeSeconds]
  );

  useEffect(() => {
    const effectiveVolume = isMuted
      ? 0
      : Math.max(0, Math.min(1, volume * crossfadeGain));
    const audio = audioRef.current;
    if (audio) {
      audio.volume = effectiveVolume;
      audio.playbackRate = playbackRate;
    }
    if (ytPlayerRef.current && ytReadyRef.current) {
      try {
        if (isMuted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          ytPlayerRef.current.setVolume(Math.round(effectiveVolume * 100));
        }
        ytPlayerRef.current.setPlaybackRate?.(playbackRate);
      } catch {
        // Ignore
      }
    }
  }, [volume, isMuted, playbackRate, crossfadeGain]);

  const playTrack = useCallback(
    (track: Track, newQueue?: Track[], startIndex?: number) => {
      if (!track?.videoId) return;
      setRecentlyPlayed((prev) => pushRecentTrack(prev, track));

      if (newQueue && newQueue.length > 0) {
        const cleaned = dedupeTracks(newQueue);
        const idx =
          typeof startIndex === 'number' && startIndex >= 0
            ? Math.min(startIndex, cleaned.length - 1)
            : cleaned.findIndex((t) => t.videoId === track.videoId);
        const safeIdx = idx >= 0 ? idx : 0;
        setQueue(cleaned);
        setCurrentIndex(safeIdx);
      } else {
        setQueue([track]);
        setCurrentIndex(0);
      }

      if (
        stateRef.current.queue[stateRef.current.currentIndex]?.videoId ===
        track.videoId
      ) {
        if (engineRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
          ytPlayerRef.current.playVideo();
        } else if (audioRef.current) {
          audioRef.current.play().catch(() => {});
        }
      }
    },
    []
  );

  const playQueue = useCallback(
    (tracks: Track[], startIndex: number = 0, enableShuffle: boolean = false) => {
      const cleaned = dedupeTracks(tracks);
      if (cleaned.length === 0) return;
      const idx = enableShuffle
        ? Math.floor(Math.random() * cleaned.length)
        : Math.max(0, Math.min(startIndex, cleaned.length - 1));
      setShuffle(enableShuffle);
      setQueue(cleaned);
      setCurrentIndex(idx);
      setRecentlyPlayed((prev) => pushRecentTrack(prev, cleaned[idx]));
    },
    []
  );

  const addToQueue = useCallback(
    (track: Track) => {
      if (!track?.videoId) return;
      const { queue: q, currentIndex: idx } = stateRef.current;
      const res = appendPlayLast(q, idx, track);
      setQueue(res.queue);
      setCurrentIndex(res.currentIndex);
      showToast(`"${track.title}" ditambahkan ke antrean`);
    },
    [showToast]
  );

  const playNext = useCallback(
    (track: Track) => {
      if (!track?.videoId) return;
      const { queue: q, currentIndex: idx } = stateRef.current;
      const res = insertPlayNext(q, idx, track);
      setQueue(res.queue);
      setCurrentIndex(res.currentIndex);
      showToast(`"${track.title}" akan diputar berikutnya`);
    },
    [showToast]
  );

  const playLast = useCallback(
    (track: Track) => {
      if (!track?.videoId) return;
      const { queue: q, currentIndex: idx } = stateRef.current;
      const res = appendPlayLast(q, idx, track);
      setQueue(res.queue);
      setCurrentIndex(res.currentIndex);
      showToast(`"${track.title}" diputar terakhir`);
    },
    [showToast]
  );

  const removeFromQueue = useCallback((index: number) => {
    const { queue: q, currentIndex: idx } = stateRef.current;
    const res = removeQueueItem(q, idx, index);
    setQueue(res.queue);
    setCurrentIndex(res.currentIndex);
  }, []);

  const reorderQueue = useCallback((fromIndex: number, toIndex: number) => {
    const { queue: q, currentIndex: idx } = stateRef.current;
    const res = reorderQueueItem(q, idx, fromIndex, toIndex);
    setQueue(res.queue);
    setCurrentIndex(res.currentIndex);
  }, []);

  const clearUpcoming = useCallback(() => {
    const { queue: q, currentIndex: idx } = stateRef.current;
    const res = clearUpcomingQueue(q, idx);
    setQueue(res.queue);
    setCurrentIndex(res.currentIndex);
    showToast('Antrean berikutnya dibersihkan');
  }, [showToast]);

  const startStation = useCallback(
    async (track: Track) => {
      if (!track?.videoId) return;
      showToast(`Membuat stasiun dari "${track.title}"...`);
      try {
        const res = await fetch(
          `/api/music/station/${encodeURIComponent(track.videoId)}`
        );
        if (res.ok) {
          const payload = (await res.json()) as { tracks?: Track[] };
          const stationQueue = dedupeTracks([track, ...(payload.tracks || [])]);
          setQueue(stationQueue);
          setCurrentIndex(0);
          setRecentlyPlayed((prev) => pushRecentTrack(prev, track));
          showToast(
            `Stasiun "${track.title}" siap (${stationQueue.length} lagu)`
          );
          return;
        }
      } catch {
        // Fallback to single track
      }
      playTrack(track);
    },
    [playTrack, showToast]
  );

  const togglePlayPause = useCallback(() => {
    if (!stateRef.current.queue[stateRef.current.currentIndex]) return;

    if (engineRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
      const YTState = window.YT?.PlayerState;
      const st = ytPlayerRef.current.getPlayerState();
      if (YTState && st === YTState.PLAYING) {
        ytPlayerRef.current.pauseVideo();
      } else {
        ytPlayerRef.current.playVideo();
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      setAudioError(null);
      audio.play().catch(() => {
        setAudioError('Tidak dapat memulai pemutaran audio.');
      });
    } else {
      audio.pause();
    }
  }, []);

  const prevTrack = useCallback(() => {
    const activeTime =
      engineRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current
        ? ytPlayerRef.current.getCurrentTime()
        : audioRef.current?.currentTime || 0;

    if (activeTime > 3) {
      if (engineRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
        ytPlayerRef.current.seekTo(0, true);
      } else if (audioRef.current) {
        audioRef.current.currentTime = 0;
      }
      setCurrentTime(0);
      return;
    }

    const { currentIndex: idx, queue: q, repeatMode: rep } = stateRef.current;
    const prevIdx = getPrevTrackIndex(idx, q.length, rep);
    if (prevIdx >= 0 && prevIdx < q.length) {
      setCurrentIndex(prevIdx);
      setRecentlyPlayed((prev) => pushRecentTrack(prev, q[prevIdx]));
    }
  }, []);

  const seekTo = useCallback((seconds: number) => {
    if (!Number.isFinite(seconds)) return;
    const clamped = Math.max(0, seconds);
    // Always reflect seek immediately in UI and Apple Music lyrics
    setCurrentTime(clamped);

    if (engineRef.current === 'yt' && ytPlayerRef.current && ytReadyRef.current) {
      ytPlayerRef.current.seekTo(clamped, true);
      return;
    }

    const audio = audioRef.current;
    if (!audio || !audio.src) return;
    const maxD = Number.isFinite(audio.duration) ? audio.duration : clamped;
    audio.currentTime = Math.min(clamped, maxD);
  }, []);

  const setVolume = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(1, vol));
    setVolumeState(clamped);
    if (clamped > 0) setIsMuted(false);
  }, []);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => !prev);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) =>
      prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'
    );
  }, []);

  const toggleAutoplay = useCallback(() => {
    setAutoplayEnabled((prev) => {
      const next = !prev;
      showToast(
        next ? 'Putar Otomatis (∞) aktif' : 'Putar Otomatis (∞) dimatikan'
      );
      return next;
    });
  }, [showToast]);

  const setPlaybackRate = useCallback(
    (rate: PlaybackRate) => {
      setPlaybackRateState(rate);
      showToast(`Kecepatan pemutaran ${rate}x`);
    },
    [showToast]
  );

  const setSleepTimer = useCallback(
    (mode: SleepTimerMode) => {
      setSleepTimerModeState(mode);
      if (mode === 'off') {
        setSleepTimerEndsAt(null);
        setSleepTimerRemainingMs(0);
        showToast('Pengatur waktu tidur dimatikan');
      } else if (mode === 'end_of_track') {
        setSleepTimerEndsAt(null);
        setSleepTimerRemainingMs(0);
        showToast('Musik akan berhenti di akhir lagu ini');
      } else {
        const mins = Number(mode);
        const ms = mins * 60 * 1000;
        setSleepTimerEndsAt(Date.now() + ms);
        setSleepTimerRemainingMs(ms);
        showToast(`Pengatur waktu tidur diatur ${mins} menit`);
      }
    },
    [showToast]
  );

  const setEqPreset = useCallback(
    (preset: Exclude<EqPresetId, 'custom'>) => {
      setEqSettings(applyEqPreset(preset));
      if (engineRef.current === 'html5') {
        ensureAudioEqGraph();
      }
    },
    [ensureAudioEqGraph]
  );

  const setEqBandGain = useCallback(
    (bandIndex: number, gainDb: number) => {
      setEqSettings((prev) => updateEqBand(prev, bandIndex, gainDb));
      if (engineRef.current === 'html5') {
        ensureAudioEqGraph();
      }
    },
    [ensureAudioEqGraph]
  );

  const resetEq = useCallback(() => {
    setEqSettings(DEFAULT_EQ_SETTINGS);
    showToast('Equalizer dikembalikan ke Datar');
  }, [showToast]);

  const setCrossfadeSeconds = useCallback(
    (seconds: CrossfadeSeconds) => {
      setCrossfadeSecondsState(seconds);
      showToast(
        seconds === 0
          ? 'Crossfade dimatikan'
          : `Crossfade diatur ke ${seconds} detik`
      );
    },
    [showToast]
  );

  const toggleSingMode = useCallback(() => {
    setSingMode((prev) => {
      const next = !prev;
      if (next && engineRef.current === 'html5') {
        ensureAudioEqGraph();
      }
      showToast(
        next
          ? 'Mode Karaoke Sing aktif'
          : 'Mode Karaoke Sing dimatikan'
      );
      return next;
    });
  }, [ensureAudioEqGraph, showToast]);

  const openAudioSettings = useCallback(() => {
    setAudioSettingsOpen(true);
  }, []);

  const closeAudioSettings = useCallback(() => {
    setAudioSettingsOpen(false);
  }, []);

  const resetListeningStats = useCallback(() => {
    setListeningStats(EMPTY_LISTENING_STATS);
    showToast('Statistik Replay direset');
  }, [showToast]);

  const shareTrackLink = useCallback(
    (track: Track) => {
      if (typeof window === 'undefined' || !track?.videoId) return;
      const url = buildShareTrackUrl(window.location.origin, track.videoId);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(url)
          .then(() => showToast('Tautan lagu disalin ke papan klip'))
          .catch(() => showToast(`Tautan siap: ?play=${track.videoId}`));
      } else {
        showToast(`Tautan siap: ?play=${track.videoId}`);
      }
    },
    [showToast]
  );

  const sharePlaylistLink = useCallback(
    (playlist: UserPlaylist) => {
      if (typeof window === 'undefined') return;
      if (playlist.tracks.length === 0) {
        showToast('Tambahkan minimal 1 lagu untuk membagikan playlist');
        return;
      }
      const url = buildSharePlaylistUrl(window.location.origin, playlist);
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(url)
          .then(() =>
            showToast(`Tautan playlist "${playlist.name}" disalin`)
          )
          .catch(() => showToast('Tautan playlist siap dibagikan'));
      } else {
        showToast('Tautan playlist siap dibagikan');
      }
    },
    [showToast]
  );

  const exportLibraryBackupJson = useCallback(() => {
    if (typeof window === 'undefined') return;
    const backup = exportLibraryBackup({
      playlists: playlistsRef.current,
      favorites: favoritesRef.current,
      stats: statsRef.current,
    });
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gemamusic-cadangan-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Cadangan koleksi JSON berhasil diunduh');
  }, [showToast]);

  const importLibraryBackupJson = useCallback(
    (jsonText: string): LibraryImportResult => {
      const result = parseAndMergeLibraryBackup(jsonText, {
        playlists: playlistsRef.current,
        favorites: favoritesRef.current,
        stats: statsRef.current,
      });
      if (!result.ok) {
        showToast(result.error || 'Gagal mengimpor cadangan');
        return result;
      }
      if (result.playlists) {
        playlistsRef.current = result.playlists;
        setPlaylists(result.playlists);
      }
      if (result.favorites) {
        favoritesRef.current = result.favorites;
        setFavorites(result.favorites);
      }
      if (result.stats) {
        statsRef.current = result.stats;
        setListeningStats(result.stats);
      }
      const plCount = result.addedPlaylists || 0;
      const favCount = result.addedFavorites || 0;
      showToast(
        plCount + favCount > 0
          ? `Impor berhasil: +${plCount} playlist, +${favCount} favorit`
          : 'Koleksi sudah sinkron dengan cadangan'
      );
      return result;
    },
    [showToast]
  );

  const toggleFavorite = useCallback((track: Track) => {
    setFavorites((prev) => toggleFavoriteTrack(prev, track).nextFavorites);
  }, []);

  const isFavorite = useCallback(
    (videoId: string) => favorites.some((f) => f.videoId === videoId),
    [favorites]
  );

  const importSharedPlaylist = useCallback(
    (payload: SharedPlaylistPayload): UserPlaylist | null => {
      const res = createUserPlaylist(
        playlistsRef.current,
        payload.name,
        payload.description,
        payload.tracks
      );
      if (!res.created) return null;
      playlistsRef.current = res.nextPlaylists;
      setPlaylists(res.nextPlaylists);
      showToast(
        `Playlist "${res.created.name}" disimpan (${res.created.tracks.length} lagu)`
      );
      return res.created;
    },
    [showToast]
  );

  const createPlaylist = useCallback(
    (
      name: string,
      description: string = '',
      initialTracks: Track[] = []
    ): UserPlaylist | null => {
      const res = createUserPlaylist(
        playlistsRef.current,
        name,
        description,
        initialTracks
      );
      if (!res.created) return null;
      playlistsRef.current = res.nextPlaylists;
      setPlaylists(res.nextPlaylists);
      showToast(
        res.created.tracks.length > 0
          ? `Playlist "${res.created.name}" dibuat (${res.created.tracks.length} lagu)`
          : `Playlist "${res.created.name}" dibuat`
      );
      return res.created;
    },
    [showToast]
  );

  const updatePlaylist = useCallback(
    (playlistId: string, name: string, description: string = ''): boolean => {
      const res = updateUserPlaylistMeta(
        playlistsRef.current,
        playlistId,
        name,
        description
      );
      if (!res.updated) return false;
      playlistsRef.current = res.nextPlaylists;
      setPlaylists(res.nextPlaylists);
      showToast('Perubahan playlist disimpan');
      return true;
    },
    [showToast]
  );

  const deletePlaylist = useCallback(
    (playlistId: string) => {
      const next = deleteUserPlaylist(playlistsRef.current, playlistId);
      playlistsRef.current = next;
      setPlaylists(next);
      showToast('Playlist dihapus');
    },
    [showToast]
  );

  const addTrackToPlaylist = useCallback(
    (playlistId: string, track: Track): boolean => {
      const target = playlistsRef.current.find((p) => p.id === playlistId);
      const res = addTrackToUserPlaylist(playlistsRef.current, playlistId, track);
      if (!res.added) return false;
      playlistsRef.current = res.nextPlaylists;
      setPlaylists(res.nextPlaylists);
      showToast(`Ditambahkan ke "${target?.name || 'playlist'}"`);
      return true;
    },
    [showToast]
  );

  const removeTrackFromPlaylist = useCallback(
    (playlistId: string, videoId: string) => {
      const next = removeTrackFromUserPlaylist(
        playlistsRef.current,
        playlistId,
        videoId
      );
      playlistsRef.current = next;
      setPlaylists(next);
      showToast('Lagu dihapus dari playlist');
    },
    [showToast]
  );

  const toggleTrackInPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      const target = playlistsRef.current.find((p) => p.id === playlistId);
      const res = toggleTrackInUserPlaylist(
        playlistsRef.current,
        playlistId,
        track
      );
      playlistsRef.current = res.nextPlaylists;
      setPlaylists(res.nextPlaylists);
      showToast(
        res.isInPlaylist
          ? `Ditambahkan ke "${target?.name || 'playlist'}"`
          : `Dihapus dari "${target?.name || 'playlist'}"`
      );
    },
    [showToast]
  );

  const moveTrackInPlaylist = useCallback(
    (playlistId: string, fromIndex: number, toIndex: number) => {
      const next = reorderUserPlaylistTracks(
        playlistsRef.current,
        playlistId,
        fromIndex,
        toIndex
      );
      playlistsRef.current = next;
      setPlaylists(next);
    },
    []
  );

  const openPlaylistPicker = useCallback((track: Track) => {
    setPlaylistPickerTrack(track);
  }, []);

  const closePlaylistPicker = useCallback(() => {
    setPlaylistPickerTrack(null);
  }, []);

  const openTrackMenu = useCallback(
    (track: Track, anchorEl?: HTMLElement | null) => {
      let anchorRect: TrackMenuAnchor | undefined;
      if (anchorEl) {
        const r = anchorEl.getBoundingClientRect();
        anchorRect = {
          top: r.top,
          left: r.left,
          right: r.right,
          bottom: r.bottom,
        };
      }
      setTrackMenuState({ track, anchorRect });
    },
    []
  );

  const closeTrackMenu = useCallback(() => {
    setTrackMenuState(null);
  }, []);

  const openSongInfo = useCallback((track: Track) => {
    setSongInfoTrack(track);
  }, []);

  const closeSongInfo = useCallback(() => {
    setSongInfoTrack(null);
  }, []);

  const openLyricsShare = useCallback(() => {
    setLyricsShareOpen(true);
  }, []);

  const closeLyricsShare = useCallback(() => {
    setLyricsShareOpen(false);
  }, []);

  const openFullScreen = useCallback(
    (panel?: FullScreenPanel) => {
      const isDesktop =
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : true;
      const targetPanel = resolveReopenPanel(
        fullScreenPanelRef.current,
        panel,
        isDesktop
      );
      setFullScreenPanel(targetPanel);
      setIsFullScreenOpen(true);
    },
    [setFullScreenPanel]
  );

  const closeFullScreen = useCallback(() => {
    setIsFullScreenOpen(false);
  }, []);

  const recordSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    setRecentSearches((prev) =>
      [clean, ...prev.filter((t) => t.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        8
      )
    );
  }, []);

  const clearRecentSearches = useCallback(() => {
    setRecentSearches([]);
  }, []);

  const removeRecentSearch = useCallback((term: string) => {
    setRecentSearches((prev) => prev.filter((t) => t !== term));
  }, []);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    if (!currentTrack) return;

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album?.name || 'GemaMusic',
        artwork: (() => {
          const art = toMediaSessionArtwork(currentTrack.thumbnail);
          return art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [];
        })(),
      });
      navigator.mediaSession.setActionHandler('play', togglePlayPause);
      navigator.mediaSession.setActionHandler('pause', togglePlayPause);
      navigator.mediaSession.setActionHandler('previoustrack', prevTrack);
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack);
    } catch {
      // Ignore unsupported environments
    }
  }, [currentTrack, nextTrack, prevTrack, togglePlayPause]);

  const timeValue = useMemo<PlayerTimeContextValue>(
    () => ({
      currentTime,
      duration,
    }),
    [currentTime, duration]
  );

  const value = useMemo<PlayerContextValue>(
    () => ({
      currentTrack,
      queue,
      currentIndex,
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
      sleepTimerEndsAt,
      sleepTimerRemainingMs,
      lyrics,
      lyricsLoading,
      lyricOffset,
      audioEngine: engine,
      eqSettings,
      crossfadeSeconds,
      singMode,
      audioSettingsOpen,
      listeningStats,
      isFullScreenOpen,
      fullScreenPanel,
      favorites,
      recentlyPlayed,
      recentSearches,
      playlists,
      playlistPickerTrack,
      trackMenuState,
      songInfoTrack,
      lyricsShareOpen,
      toastMessage,
      playTrack,
      playQueue,
      addToQueue,
      playNext,
      playLast,
      removeFromQueue,
      reorderQueue,
      clearUpcoming,
      startStation,
      togglePlayPause,
      pausePlayback: pauseActiveEngine,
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
      setEqPreset,
      setEqBandGain,
      resetEq,
      setCrossfadeSeconds,
      toggleSingMode,
      openAudioSettings,
      closeAudioSettings,
      resetListeningStats,
      shareTrackLink,
      sharePlaylistLink,
      exportLibraryBackupJson,
      importLibraryBackupJson,
      importSharedPlaylist,
      toggleFavorite,
      isFavorite,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      toggleTrackInPlaylist,
      moveTrackInPlaylist,
      openPlaylistPicker,
      closePlaylistPicker,
      openTrackMenu,
      closeTrackMenu,
      openSongInfo,
      closeSongInfo,
      openLyricsShare,
      closeLyricsShare,
      openFullScreen,
      closeFullScreen,
      setFullScreenPanel,
      adjustLyricOffset,
      resetLyricOffset,
      recordSearch,
      clearRecentSearches,
      removeRecentSearch,
      showToast,
    }),
    [
      currentTrack,
      queue,
      currentIndex,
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
      sleepTimerEndsAt,
      sleepTimerRemainingMs,
      lyrics,
      lyricsLoading,
      lyricOffset,
      engine,
      eqSettings,
      crossfadeSeconds,
      singMode,
      audioSettingsOpen,
      listeningStats,
      isFullScreenOpen,
      fullScreenPanel,
      favorites,
      recentlyPlayed,
      recentSearches,
      playlists,
      playlistPickerTrack,
      trackMenuState,
      songInfoTrack,
      lyricsShareOpen,
      toastMessage,
      playTrack,
      playQueue,
      addToQueue,
      playNext,
      playLast,
      removeFromQueue,
      reorderQueue,
      clearUpcoming,
      startStation,
      togglePlayPause,
      pauseActiveEngine,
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
      setEqPreset,
      setEqBandGain,
      resetEq,
      setCrossfadeSeconds,
      toggleSingMode,
      openAudioSettings,
      closeAudioSettings,
      resetListeningStats,
      shareTrackLink,
      sharePlaylistLink,
      exportLibraryBackupJson,
      importLibraryBackupJson,
      importSharedPlaylist,
      toggleFavorite,
      isFavorite,
      createPlaylist,
      updatePlaylist,
      deletePlaylist,
      addTrackToPlaylist,
      removeTrackFromPlaylist,
      toggleTrackInPlaylist,
      moveTrackInPlaylist,
      openPlaylistPicker,
      closePlaylistPicker,
      openTrackMenu,
      closeTrackMenu,
      openSongInfo,
      closeSongInfo,
      openLyricsShare,
      closeLyricsShare,
      openFullScreen,
      closeFullScreen,
      setFullScreenPanel,
      adjustLyricOffset,
      resetLyricOffset,
      recordSearch,
      clearRecentSearches,
      removeRecentSearch,
      showToast,
    ]
  );

  return (
    <PlayerContext.Provider value={value}>
      <PlayerTimeContext.Provider value={timeValue}>
        {children}
      </PlayerTimeContext.Provider>

      {/* Primary Direct Scraped Audio Element */}
      <audio
        ref={audioRef}
        preload="metadata"
        onPlay={() => {
          if (engineRef.current !== 'html5') return;
          setIsPlaying(true);
          setIsBuffering(false);
          setAudioError(null);
        }}
        onPause={() => {
          if (engineRef.current !== 'html5') return;
          setIsPlaying(false);
        }}
        onWaiting={() => {
          if (engineRef.current !== 'html5') return;
          setIsBuffering(true);
        }}
        onCanPlay={() => {
          if (engineRef.current !== 'html5') return;
          setIsBuffering(false);
        }}
        onLoadedMetadata={(e) => {
          if (engineRef.current !== 'html5') return;
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => {
          if (engineRef.current !== 'html5') return;
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          if (engineRef.current !== 'html5') return;
          handleTrackEnded();
        }}
        onError={() => {
          if (engineRef.current !== 'html5') return;
          const vId =
            stateRef.current.queue[stateRef.current.currentIndex]?.videoId;
          if (vId) {
            startYouTubeAudioFallback(vId);
          } else {
            setIsBuffering(false);
            setIsPlaying(false);
          }
        }}
      />

      {/* Visually hidden seamless YouTube audio fallback host */}
      <div
        aria-hidden="true"
        className="fixed -left-[9999px] -top-[9999px] w-px h-px overflow-hidden pointer-events-none opacity-0"
      >
        <div ref={ytContainerRef} />
      </div>
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error('usePlayer must be used within PlayerProvider');
  }
  return ctx;
}

export function usePlayerTime() {
  return useContext(PlayerTimeContext);
}
