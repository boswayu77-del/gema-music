'use client';

import React, { useState } from 'react';
import {
  AudioLines,
  BarChart3,
  Heart,
  Home,
  LayoutGrid,
  ListMusic,
  Plus,
  Radio,
  Search,
  Smartphone,
} from 'lucide-react';
import type { NavRoute } from '@/lib/types';
import { usePlayer } from './PlayerContext';
import ArtworkImage from './ArtworkImage';
import PlaylistArtwork from './PlaylistArtwork';
import { PlaylistFormModal } from './PlaylistModal';
import { PWAInstallButton } from './PWAInstallButton';

interface SidebarNavProps {
  route: NavRoute;
  onNavigate: (route: NavRoute) => void;
}

const DESKTOP_NAV_ITEMS: Array<{
  id:
    | 'home'
    | 'explore'
    | 'radio'
    | 'search'
    | 'playlists'
    | 'favorites'
    | 'replay'
    | 'flutter-plugin';
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'explore', label: 'Baru', icon: LayoutGrid },
  { id: 'radio', label: 'Radio', icon: Radio },
  { id: 'search', label: 'Cari', icon: Search },
  { id: 'playlists', label: 'Perpus', icon: ListMusic },
  { id: 'favorites', label: 'Favorit', icon: Heart },
  { id: 'replay', label: 'Replay', icon: BarChart3 },
  { id: 'flutter-plugin', label: 'Plugin Flutter', icon: Smartphone },
];

const MOBILE_NAV_ITEMS: Array<{
  id: 'home' | 'explore' | 'radio' | 'playlists' | 'search';
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Beranda', icon: Home },
  { id: 'explore', label: 'Baru', icon: LayoutGrid },
  { id: 'radio', label: 'Radio', icon: Radio },
  { id: 'playlists', label: 'Perpus', icon: ListMusic },
  { id: 'search', label: 'Cari', icon: Search },
];

function SidebarNav({ route, onNavigate }: SidebarNavProps) {
  const { recentlyPlayed, playTrack, currentTrack, favorites, playlists } =
    usePlayer();
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);

  return (
    <>
      {/* Desktop Apple Music translucent Liquid Glass vibrancy sidebar */}
      <aside
        aria-label="Navigasi utama"
        className="hidden lg:flex flex-col fixed top-0 left-0 bottom-0 w-60 z-30 bg-[#121218]/72 backdrop-blur-xl transform-gpu border-r border-white/[0.1] shadow-[inset_-1px_0_0_rgba(255,255,255,0.06)] px-4 py-6"
      >
        {/* Clean single-line brand lockup */}
        <button
          type="button"
          onClick={() => onNavigate({ view: 'home' })}
          className="flex items-center gap-2.5 px-2.5 py-1 text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 cursor-pointer shrink-0"
        >
          <span className="w-8 h-8 rounded-lg bg-[#FA243C] flex items-center justify-center shadow-[0_6px_18px_rgba(250,36,60,0.35)] shrink-0">
            <AudioLines className="w-4 h-4 text-white" strokeWidth={2.4} aria-hidden="true" />
          </span>
          <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap">
            GemaMusic
          </span>
        </button>

        {/* Primary navigation list */}
        <nav className="mt-7 space-y-1 shrink-0">
          {DESKTOP_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              route.view === item.id ||
              (item.id === 'playlists' && route.view === 'user-playlist');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate({ view: item.id })}
                aria-current={active ? 'page' : undefined}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white/[0.11] text-white'
                    : 'text-white/65 hover:text-white hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon
                    className={`w-[18px] h-[18px] ${
                      active ? 'text-[#FA243C]' : 'text-white/55'
                    }`}
                    strokeWidth={active ? 2.3 : 1.9}
                    aria-hidden="true"
                  />
                  <span>{item.label}</span>
                </span>
                {item.id === 'favorites' && favorites.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-white/45">
                    {favorites.length}
                  </span>
                )}
                {item.id === 'playlists' && playlists.length > 0 && (
                  <span className="text-xs font-mono tabular-nums text-white/45">
                    {playlists.length}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Scrollable Library Shelf: User Playlists + Recently Played */}
        <div className="mt-6 pt-5 border-t border-white/[0.07] flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-6">
          {/* Custom Playlists quick access */}
          <div>
            <div className="flex items-center justify-between px-3 mb-2">
              <p className="text-xs font-semibold text-white/45">
                Playlist Saya
              </p>
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                aria-label="Buat playlist baru"
                className="w-6 h-6 rounded-md flex items-center justify-center text-white/55 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {playlists.length === 0 ? (
              <button
                type="button"
                onClick={() => setQuickCreateOpen(true)}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-white/55 hover:text-white hover:bg-white/[0.05] transition-colors cursor-pointer"
              >
                <span className="w-7 h-7 rounded-md bg-white/[0.07] flex items-center justify-center shrink-0">
                  <Plus className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
                </span>
                <span className="truncate">Buat Playlist Baru</span>
              </button>
            ) : (
              <div className="space-y-1">
                {playlists.slice(0, 6).map((pl) => {
                  const isActive =
                    route.view === 'user-playlist' &&
                    route.playlistId === pl.id;
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() =>
                        onNavigate({ view: 'user-playlist', playlistId: pl.id })
                      }
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-white/[0.11] text-white'
                          : 'hover:bg-white/[0.05] text-white/75'
                      }`}
                    >
                      <PlaylistArtwork
                        tracks={pl.tracks}
                        name={pl.name}
                        seed={pl.id}
                        sizes="32px"
                        className="w-8 h-8 shrink-0"
                        roundedClassName="rounded-md"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isActive ? 'text-[#FA243C]' : 'text-white/90'
                          }`}
                        >
                          {pl.name}
                        </p>
                        <p className="text-[11px] text-white/45 truncate tabular-nums">
                          {pl.tracks.length} lagu
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recently Played Quick Shelf inside Sidebar */}
          {recentlyPlayed.length > 0 && (
            <div>
              <p className="px-3 mb-2 text-xs font-semibold text-white/45">
                Baru Diputar
              </p>
              <div className="space-y-1">
                {recentlyPlayed.slice(0, 6).map((track) => {
                  const isNow = currentTrack?.videoId === track.videoId;
                  return (
                    <button
                      key={track.videoId}
                      type="button"
                      onClick={() => playTrack(track, recentlyPlayed)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        isNow
                          ? 'bg-white/[0.1] text-white'
                          : 'hover:bg-white/[0.05] text-white/75'
                      }`}
                    >
                      <ArtworkImage
                        src={track.thumbnail}
                        alt={track.title}
                        seed={track.videoId}
                        sizes="36px"
                        className="w-8 h-8 shrink-0"
                        roundedClassName="rounded-md"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-xs font-semibold truncate ${
                            isNow ? 'text-[#FA243C]' : 'text-white/90'
                          }`}
                        >
                          {track.title}
                        </p>
                        <p className="text-[11px] text-white/45 truncate">
                          {track.artist}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* PWA Install CTA anchored at bottom of sidebar (auto-hides when installed) */}
        <div className="mt-4 pt-4 border-t border-white/[0.07] shrink-0">
          <PWAInstallButton variant="sidebar" />
        </div>
      </aside>

      {/* Mobile & Tablet Apple Music Floating Liquid Glass Capsule Dock */}
      <nav
        aria-label="Navigasi bawah"
        data-testid="mobile-glass-dock"
        className="lg:hidden fixed bottom-[max(0.65rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-1/2 sm:right-auto sm:-translate-x-1/2 sm:w-[min(460px,calc(100vw-2rem))] z-40 h-[58px] rounded-full glass-chrome transform-gpu grid grid-cols-5 items-center px-1.5"
      >
        {MOBILE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            route.view === item.id ||
            (item.id === 'playlists' &&
              (route.view === 'user-playlist' || route.view === 'favorites'));
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate({ view: item.id })}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[44px] mx-0.5 rounded-full flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer ${
                active
                  ? 'bg-white/[0.15] text-[#FA243C] shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]'
                  : 'text-white/70 hover:text-white'
              }`}
            >
              <Icon
                className="w-[19px] h-[19px]"
                strokeWidth={active ? 2.3 : 1.85}
                aria-hidden="true"
              />
              <span className="text-[10px] font-semibold tracking-tight leading-none">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {quickCreateOpen && (
        <PlaylistFormModal
          key="sidebar-create-playlist"
          open={quickCreateOpen}
          mode="create"
          onClose={() => setQuickCreateOpen(false)}
          onSuccess={(created) =>
            onNavigate({ view: 'user-playlist', playlistId: created.id })
          }
        />
      )}
    </>
  );
}

export default React.memo(SidebarNav);
