'use client';

import React, { useCallback, useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AnimatePresence, motion } from 'motion/react';
import { AudioLines, CheckCircle2, Heart, Search } from 'lucide-react';
import type {
  HomeFeedData,
  NavRoute,
  SharedPlaylistPayload,
  Track,
} from '@/lib/types';
import { PlayerProvider, usePlayer } from './PlayerContext';
import DynamicBackdrop from './DynamicBackdrop';
import SidebarNav from './SidebarNav';
import FloatingPlayerBar from './FloatingPlayerBar';
import PWARegister from './PWARegister';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';
import HomeView from './views/HomeView';

function ViewLoadingFallback() {
  return (
    <div className="space-y-6 animate-pulse" aria-hidden="true">
      <div className="h-10 w-44 rounded-xl bg-white/[0.06]" />
      <div className="h-44 rounded-3xl bg-white/[0.05]" />
      <div className="space-y-2">
        <div className="h-14 rounded-xl bg-white/[0.04]" />
        <div className="h-14 rounded-xl bg-white/[0.04]" />
        <div className="h-14 rounded-xl bg-white/[0.04]" />
      </div>
    </div>
  );
}

const FullScreenPlayer = dynamic(() => import('./FullScreenPlayer'), {
  ssr: false,
});

const AddToPlaylistModal = dynamic(
  () => import('./PlaylistModal').then((m) => m.AddToPlaylistModal),
  { ssr: false }
);

const TrackActionMenu = dynamic(
  () => import('./TrackActionMenu').then((m) => m.TrackActionMenu),
  { ssr: false }
);

const SongInfoModal = dynamic(
  () => import('./TrackActionMenu').then((m) => m.SongInfoModal),
  { ssr: false }
);

const LyricsShareModal = dynamic(() => import('./LyricsShareModal'), {
  ssr: false,
});

const AudioSettingsModal = dynamic(() => import('./AudioSettingsModal'), {
  ssr: false,
});

const SharedPlaylistModal = dynamic(() => import('./SharedPlaylistModal'), {
  ssr: false,
});

const ExploreView = dynamic(() => import('./views/ExploreView'), {
  loading: () => <ViewLoadingFallback />,
});

const RadioView = dynamic(() => import('./views/RadioView'), {
  loading: () => <ViewLoadingFallback />,
});

const SearchView = dynamic(() => import('./views/SearchView'), {
  loading: () => <ViewLoadingFallback />,
});

const PlaylistsView = dynamic(() => import('./views/PlaylistsView'), {
  loading: () => <ViewLoadingFallback />,
});

const UserPlaylistDetailView = dynamic(
  () => import('./views/UserPlaylistDetailView'),
  { loading: () => <ViewLoadingFallback /> }
);

const FavoritesView = dynamic(() => import('./views/FavoritesView'), {
  loading: () => <ViewLoadingFallback />,
});

const ReplayView = dynamic(() => import('./views/ReplayView'), {
  loading: () => <ViewLoadingFallback />,
});

const DetailView = dynamic(() => import('./views/DetailView'), {
  loading: () => <ViewLoadingFallback />,
});

const ChartDetailView = dynamic(() => import('./views/ChartDetailView'), {
  loading: () => <ViewLoadingFallback />,
});

const FlutterPluginView = dynamic(() => import('./views/FlutterPluginView'), {
  loading: () => <ViewLoadingFallback />,
});

interface GemaMusicShellProps {
  initialHome: HomeFeedData | null;
  initialSharedPlaylist: SharedPlaylistPayload | null;
}

function GemaMusicShell({
  initialHome,
  initialSharedPlaylist,
}: GemaMusicShellProps) {
  const {
    currentTrack,
    togglePlayPause,
    toggleMute,
    openFullScreen,
    closeFullScreen,
    isFullScreenOpen,
    audioSettingsOpen,
    playlistPickerTrack,
    trackMenuState,
    songInfoTrack,
    lyricsShareOpen,
    toastMessage,
  } = usePlayer();
  const [homeData, setHomeData] = useState<HomeFeedData | null>(initialHome);
  const [loadingHome, setLoadingHome] = useState(!initialHome);
  const [history, setHistory] = useState<NavRoute[]>([{ view: 'home' }]);
  const [sharedPlaylistPreview, setSharedPlaylistPreview] =
    useState<SharedPlaylistPayload | null>(initialSharedPlaylist);

  const handleCloseSharedPlaylist = useCallback(() => {
    setSharedPlaylistPreview(null);
    if (typeof window !== 'undefined' && window.location.search.includes('pl=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('pl');
      window.history.replaceState({}, '', url.pathname + url.search);
    }
  }, []);

  const currentRoute = history[history.length - 1];

  const navigate = useCallback((next: NavRoute) => {
    setHistory((prev) => [...prev.slice(-15), next]);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const goBack = useCallback(() => {
    setHistory((prev) => (prev.length > 1 ? prev.slice(0, -1) : [{ view: 'home' }]));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const refreshHome = useCallback(async () => {
    setLoadingHome(true);
    try {
      const res = await fetch('/api/music/home');
      if (res.ok) {
        const data = (await res.json()) as HomeFeedData;
        setHomeData(data);
      }
    } catch {
      // Keep existing state gracefully
    } finally {
      setLoadingHome(false);
    }
  }, []);

  useEffect(() => {
    if (homeData) return;
    let active = true;
    fetch('/api/music/home')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HomeFeedData | null) => {
        if (active && data) setHomeData(data);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHome(false);
      });
    return () => {
      active = false;
    };
  }, [homeData]);

  // Global keyboard shortcuts (Space play/pause, "/" search, "M" mute, "F" fullscreen)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.code === 'Space' && currentTrack) {
        e.preventDefault();
        togglePlayPause();
      } else if (e.key === '/' && !isFullScreenOpen) {
        e.preventDefault();
        navigate({ view: 'search' });
      } else if ((e.key === 'm' || e.key === 'M') && currentTrack) {
        e.preventDefault();
        toggleMute();
      } else if ((e.key === 'f' || e.key === 'F') && currentTrack) {
        e.preventDefault();
        if (isFullScreenOpen) {
          closeFullScreen();
        } else {
          openFullScreen('lyrics');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentTrack,
    togglePlayPause,
    toggleMute,
    isFullScreenOpen,
    openFullScreen,
    closeFullScreen,
    navigate,
  ]);

  const backdropArt =
    currentTrack?.thumbnail || homeData?.featured?.thumbnail || null;
  const backdropSeed =
    currentTrack?.videoId || homeData?.featured?.videoId || 'gemamusic';

  const routeKey =
    currentRoute.view === 'album' ||
    currentRoute.view === 'artist' ||
    currentRoute.view === 'playlist'
      ? `${currentRoute.view}-${currentRoute.browseId}`
      : currentRoute.view === 'user-playlist'
        ? `user-playlist-${currentRoute.playlistId}`
        : currentRoute.view === 'chart'
          ? `chart-${currentRoute.chartId}`
          : currentRoute.view;

  return (
    <div className="relative min-h-screen bg-[#0B0B0E] text-white overflow-x-clip">
      <PWARegister />
      <OfflineIndicator />

      {/* Persistent ambient dynamic blurred backdrop reacting to the active track */}
      <div
        className={
          isFullScreenOpen ? 'hidden' : 'fixed inset-0 z-0 pointer-events-none'
        }
      >
        <DynamicBackdrop
          artworkUrl={backdropArt}
          seed={backdropSeed}
          mode="ambient"
        />
      </div>

      {/* Navigation Sidebar (desktop) & Bottom Bar (mobile) */}
      <SidebarNav route={currentRoute} onNavigate={navigate} />

      {/* Main Content Stage */}
      <div className="relative z-10 lg:pl-60 min-h-screen flex flex-col">
        {/* Clean compact mobile top bar (hidden on full-bleed chart view so mosaic reaches the top edge) */}
        {currentRoute.view !== 'chart' && (
          <header className="lg:hidden sticky top-0 z-20 h-13 px-3.5 sm:px-5 flex items-center justify-between gap-2 bg-[#0B0B0E]/72 backdrop-blur-xl transform-gpu border-b border-white/[0.08]">
          <button
            type="button"
            onClick={() => navigate({ view: 'home' })}
            className="flex items-center gap-2 cursor-pointer"
          >
            <span className="w-7 h-7 rounded-lg bg-[#FA243C] flex items-center justify-center">
              <AudioLines className="w-3.5 h-3.5 text-white" strokeWidth={2.4} aria-hidden="true" />
            </span>
            <span className="text-base font-bold tracking-tight text-white">
              GemaMusic
            </span>
          </button>

          <div className="flex items-center gap-0.5">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => navigate({ view: 'favorites' })}
              aria-label="Buka lagu favorit"
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                currentRoute.view === 'favorites'
                  ? 'text-[#FA243C]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              <Heart
                className={`w-5 h-5 ${currentRoute.view === 'favorites' ? 'fill-current' : ''}`}
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              onClick={() => navigate({ view: 'search' })}
              aria-label="Buka pencarian musik"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-white/75 hover:text-white cursor-pointer"
            >
              <Search className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>
          </header>
        )}

        <main
          className={`flex-1 w-full max-w-[1680px] mx-auto px-4 sm:px-6 md:px-8 lg:px-10 xl:px-12 pt-5 sm:pt-7 lg:pt-8 ${
            currentTrack ? 'pb-44 lg:pb-32' : 'pb-28 lg:pb-16'
          }`}
        >
          <motion.div
            key={routeKey}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
          >
            {currentRoute.view === 'home' && (
              <HomeView
                data={homeData}
                loading={loadingHome}
                onRefresh={refreshHome}
                onNavigate={navigate}
              />
            )}

            {currentRoute.view === 'explore' && (
              <ExploreView homeData={homeData} onNavigate={navigate} />
            )}

            {currentRoute.view === 'radio' && (
              <RadioView onNavigate={navigate} />
            )}

            {currentRoute.view === 'search' && (
              <SearchView
                key={currentRoute.initialQuery || 'search-root'}
                initialQuery={currentRoute.initialQuery}
                onNavigate={navigate}
              />
            )}

            {currentRoute.view === 'playlists' && (
              <PlaylistsView onNavigate={navigate} />
            )}

            {currentRoute.view === 'user-playlist' && (
              <UserPlaylistDetailView
                playlistId={currentRoute.playlistId}
                onBack={goBack}
                onNavigate={navigate}
              />
            )}

            {currentRoute.view === 'favorites' && (
              <FavoritesView onNavigate={navigate} />
            )}

            {currentRoute.view === 'replay' && (
              <ReplayView onNavigate={navigate} />
            )}

            {(currentRoute.view === 'album' ||
              currentRoute.view === 'playlist' ||
              currentRoute.view === 'artist') && (
              <DetailView
                kind={currentRoute.view}
                browseId={currentRoute.browseId}
                initialTitle={currentRoute.title}
                onBack={goBack}
                onNavigate={navigate}
              />
            )}

            {currentRoute.view === 'chart' && (
              <ChartDetailView
                chartId={currentRoute.chartId}
                homeData={homeData}
                onBack={goBack}
                onNavigate={navigate}
              />
            )}

            {currentRoute.view === 'flutter-plugin' && (
              <FlutterPluginView onBack={goBack} />
            )}
          </motion.div>
        </main>
      </div>

      {/* Apple Music Glass Mini-Player Bar */}
      <FloatingPlayerBar />

      {/* Immersive Full-Screen Now Playing & Synced Lyrics Overlay (lazy-loaded on first playback) */}
      {currentTrack && <FullScreenPlayer />}

      {/* Add-to-Playlist Frosted Glass Picker Modal (lazy-loaded on demand) */}
      {playlistPickerTrack && <AddToPlaylistModal />}

      {/* Apple Music Context Menu, Song Info, Audio EQ & Lyrics Share Card (portaled, lazy-loaded) */}
      {trackMenuState && <TrackActionMenu onNavigate={navigate} />}
      {songInfoTrack && <SongInfoModal />}
      {lyricsShareOpen && <LyricsShareModal />}
      {audioSettingsOpen && <AudioSettingsModal />}
      {sharedPlaylistPreview && (
        <SharedPlaylistModal
          payload={sharedPlaylistPreview}
          onClose={handleCloseSharedPlaylist}
          onNavigate={navigate}
        />
      )}

      {/* Subtle Apple Music Toast Notification */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.16 }}
            className="fixed bottom-[152px] lg:bottom-24 left-1/2 -translate-x-1/2 z-[80] max-w-[calc(100vw-2rem)] flex items-center gap-2 px-4 py-2.5 rounded-2xl glass-chrome transform-gpu text-xs font-semibold text-white pointer-events-none"
          >
            <CheckCircle2
              className="w-4 h-4 text-[#FA243C] shrink-0"
              aria-hidden="true"
            />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function GemaMusicApp({
  initialHome,
  initialSharedTrack = null,
  initialSharedPlaylist = null,
}: {
  initialHome: HomeFeedData | null;
  initialSharedTrack?: Track | null;
  initialSharedPlaylist?: SharedPlaylistPayload | null;
}) {
  return (
    <PlayerProvider initialSharedTrack={initialSharedTrack}>
      <GemaMusicShell
        initialHome={initialHome}
        initialSharedPlaylist={initialSharedPlaylist}
      />
    </PlayerProvider>
  );
}
