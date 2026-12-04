'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Heart,
  Info,
  Link2,
  ListEnd,
  ListMusic,
  ListStart,
  Play,
  Radio,
  UserRound,
  X,
} from 'lucide-react';
import type { NavRoute } from '@/lib/types';
import { usePlayer } from './PlayerContext';
import ArtworkImage from './ArtworkImage';

interface TrackActionMenuProps {
  onNavigate: (route: NavRoute) => void;
}

export function TrackActionMenu({ onNavigate }: TrackActionMenuProps) {
  const {
    trackMenuState,
    closeTrackMenu,
    playNext,
    playLast,
    startStation,
    openPlaylistPicker,
    toggleFavorite,
    isFavorite,
    shareTrackLink,
    openSongInfo,
    closeFullScreen,
  } = usePlayer();

  useEffect(() => {
    if (!trackMenuState) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeTrackMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [trackMenuState, closeTrackMenu]);

  if (typeof document === 'undefined' || !trackMenuState) return null;

  const { track, anchorRect } = trackMenuState;
  const liked = isFavorite(track.videoId);
  const primaryArtist = track.artists?.find((a) => a.id);

  // Compute safe desktop viewport coordinates when anchored
  const desktopStyle: React.CSSProperties | undefined = (() => {
    if (!anchorRect || typeof window === 'undefined') return undefined;
    const menuWidth = 264;
    const menuHeight = 380;
    const left = Math.max(
      12,
      Math.min(anchorRect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );
    const openUpward = anchorRect.bottom + menuHeight > window.innerHeight - 16;
    const top = openUpward
      ? Math.max(12, anchorRect.top - menuHeight - 8)
      : Math.min(anchorRect.bottom + 8, window.innerHeight - menuHeight - 12);
    return { top, left, width: menuWidth };
  })();

  const runAction = (fn: () => void) => {
    closeTrackMenu();
    fn();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70]"
      role="presentation"
      onClick={closeTrackMenu}
    >
      {/* Dimmed mobile backdrop, nearly transparent on desktop */}
      <div className="absolute inset-0 bg-black/55 sm:bg-black/20" />

      <div
        role="menu"
        aria-label={`Opsi untuk ${track.title}`}
        data-testid="track-action-menu"
        onClick={(e) => e.stopPropagation()}
        style={
          typeof window !== 'undefined' && window.innerWidth >= 640
            ? desktopStyle
            : undefined
        }
        className="fixed inset-x-0 bottom-0 sm:inset-auto rounded-t-3xl sm:rounded-2xl bg-[#1A1A22]/96 backdrop-blur-2xl transform-gpu border-t sm:border border-white/[0.14] shadow-[0_24px_70px_rgba(0,0,0,0.75)] overflow-hidden pb-safe"
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-white/25" />
        </div>

        {/* Track header summary */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/[0.08]">
          <ArtworkImage
            src={track.thumbnail}
            alt={track.title}
            seed={track.videoId}
            sizes="40px"
            className="w-10 h-10 shrink-0"
            roundedClassName="rounded-lg"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">
              {track.title}
            </p>
            <p className="text-xs text-white/55 truncate">{track.artist}</p>
          </div>
          <button
            type="button"
            onClick={closeTrackMenu}
            aria-label="Tutup menu opsi"
            className="sm:hidden min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-white/60 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-1.5 space-y-0.5">
          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => playNext(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <ListStart className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span>Putar Berikutnya</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => playLast(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <ListEnd className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span>Putar Terakhir</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => void startStation(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <Radio className="w-4 h-4 text-[#FA243C] shrink-0" aria-hidden="true" />
            <span>Buat Stasiun Radio</span>
          </button>

          <div className="my-1 border-t border-white/[0.08]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => openPlaylistPicker(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <ListMusic className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span>Tambahkan ke Playlist</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => toggleFavorite(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <Heart
              className={`w-4 h-4 shrink-0 ${
                liked ? 'text-[#FA243C] fill-current' : 'text-white/65'
              }`}
              aria-hidden="true"
            />
            <span>{liked ? 'Hapus dari Favorit' : 'Simpan ke Favorit'}</span>
          </button>

          {primaryArtist?.id && (
            <button
              type="button"
              role="menuitem"
              onClick={() =>
                runAction(() => {
                  closeFullScreen();
                  onNavigate({
                    view: 'artist',
                    browseId: primaryArtist.id!,
                    title: primaryArtist.name,
                  });
                })
              }
              className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
            >
              <UserRound className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
              <span className="truncate">Buka Artis · {primaryArtist.name}</span>
            </button>
          )}

          <div className="my-1 border-t border-white/[0.08]" />

          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => shareTrackLink(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <Link2 className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span>Salin Tautan Lagu</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => runAction(() => openSongInfo(track))}
            className="w-full min-h-[44px] sm:min-h-[38px] flex items-center gap-3 px-3 rounded-xl text-sm font-medium text-white/90 hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <Info className="w-4 h-4 text-white/65 shrink-0" aria-hidden="true" />
            <span>Info & Kredit Lagu</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

export function SongInfoModal() {
  const {
    songInfoTrack,
    closeSongInfo,
    playTrack,
    startStation,
    shareTrackLink,
  } = usePlayer();

  useEffect(() => {
    if (!songInfoTrack) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSongInfo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [songInfoTrack, closeSongInfo]);

  if (typeof document === 'undefined' || !songInfoTrack) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      role="presentation"
      onClick={closeSongInfo}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Info lagu ${songInfoTrack.title}`}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-3xl bg-[#181820]/96 border border-white/[0.13] shadow-[0_32px_90px_rgba(0,0,0,0.75)] overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <h2 className="text-base font-bold text-white tracking-tight">
            Info & Kredit Lagu
          </h2>
          <button
            type="button"
            onClick={closeSongInfo}
            aria-label="Tutup info lagu"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="flex items-center gap-4">
            <ArtworkImage
              src={songInfoTrack.thumbnail}
              alt={songInfoTrack.title}
              seed={songInfoTrack.videoId}
              sizes="88px"
              className="w-20 h-20 shrink-0 shadow-lg"
              roundedClassName="rounded-xl"
            />
            <div className="min-w-0">
              <p className="text-lg font-bold text-white leading-snug line-clamp-2">
                {songInfoTrack.title}
              </p>
              <p className="text-sm text-white/65 truncate mt-1">
                {songInfoTrack.artist}
              </p>
            </div>
          </div>

          <dl className="divide-y divide-white/[0.07] text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-white/50">Artis</dt>
              <dd className="text-white font-medium text-right truncate">
                {songInfoTrack.artist}
              </dd>
            </div>
            {songInfoTrack.album?.name && (
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-white/50">Album</dt>
                <dd className="text-white font-medium text-right truncate">
                  {songInfoTrack.album.name}
                </dd>
              </div>
            )}
            {songInfoTrack.duration && (
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="text-white/50">Durasi</dt>
                <dd className="text-white font-mono tabular-nums text-right">
                  {songInfoTrack.duration}
                </dd>
              </div>
            )}
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-white/50">Kualitas Audio</dt>
              <dd className="text-white font-medium text-right">
                AAC / Opus · Adaptif
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-white/50">ID Katalog</dt>
              <dd className="text-white/70 font-mono text-xs text-right">
                {songInfoTrack.videoId}
              </dd>
            </div>
          </dl>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                playTrack(songInfoTrack);
                closeSongInfo();
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              Putar
            </button>
            <button
              type="button"
              onClick={() => {
                void startStation(songInfoTrack);
                closeSongInfo();
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Radio className="w-3.5 h-3.5" aria-hidden="true" />
              Stasiun
            </button>
            <button
              type="button"
              onClick={() => {
                shareTrackLink(songInfoTrack);
                closeSongInfo();
              }}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              Salin Link
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
