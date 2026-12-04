'use client';

import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ListPlus, Play, X } from 'lucide-react';
import type { NavRoute, SharedPlaylistPayload } from '@/lib/types';
import { usePlayer } from './PlayerContext';
import PlaylistArtwork from './PlaylistArtwork';

interface SharedPlaylistModalProps {
  payload: SharedPlaylistPayload | null;
  onClose: () => void;
  onNavigate: (route: NavRoute) => void;
}

export default function SharedPlaylistModal({
  payload,
  onClose,
  onNavigate,
}: SharedPlaylistModalProps) {
  const { playQueue, importSharedPlaylist } = usePlayer();

  useEffect(() => {
    if (!payload) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [payload, onClose]);

  if (!payload || typeof document === 'undefined') return null;

  const handlePlayNow = () => {
    playQueue(payload.tracks, 0, false);
    onClose();
  };

  const handleSaveToLibrary = () => {
    const created = importSharedPlaylist(payload);
    onClose();
    if (created) {
      onNavigate({ view: 'user-playlist', playlistId: created.id });
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Playlist dibagikan: ${payload.name}`}
      data-testid="shared-playlist-modal"
      className="fixed inset-0 z-[78] flex items-center justify-center p-4 bg-black/72 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[88vh] flex flex-col overflow-hidden rounded-3xl bg-[#16161D]/96 border border-white/[0.14] shadow-[0_28px_80px_rgba(0,0,0,0.8)]"
      >
        <div className="p-5 pb-4 flex items-start justify-between gap-3 border-b border-white/[0.08]">
          <div className="flex items-center gap-3.5 min-w-0">
            <PlaylistArtwork
              tracks={payload.tracks}
              name={payload.name}
              seed={payload.name}
              sizes="64px"
              className="w-16 h-16 shrink-0 shadow-lg"
              roundedClassName="rounded-xl"
            />
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#FA243C]">
                Playlist Dibagikan
              </p>
              <h2 className="text-lg font-bold text-white truncate">
                {payload.name}
              </h2>
              <p className="text-xs text-white/55 tabular-nums">
                {payload.tracks.length} lagu
                {payload.description ? ` · ${payload.description}` : ''}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup pratinjau playlist"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/75 hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-1">
          {payload.tracks.map((track, idx) => (
            <div
              key={track.videoId}
              className="flex items-center gap-3 px-2.5 py-2 rounded-xl bg-white/[0.03]"
            >
              <span className="w-5 text-xs font-mono tabular-nums text-white/40 text-center shrink-0">
                {idx + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">
                  {track.title}
                </p>
                <p className="text-xs text-white/55 truncate">{track.artist}</p>
              </div>
              {track.duration && (
                <span className="text-xs font-mono tabular-nums text-white/45 shrink-0">
                  {track.duration}
                </span>
              )}
            </div>
          ))}
        </div>

        <div className="p-4 pt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSaveToLibrary}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(250,36,60,0.35)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <ListPlus className="w-4 h-4" aria-hidden="true" />
            Simpan ke Playlist
          </button>
          <button
            type="button"
            onClick={handlePlayNow}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] border border-white/[0.1] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" aria-hidden="true" />
            Putar
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
