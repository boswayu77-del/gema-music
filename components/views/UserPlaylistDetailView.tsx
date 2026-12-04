'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  Pencil,
  Play,
  Plus,
  Search,
  Share2,
  Shuffle,
  Trash2,
} from 'lucide-react';
import type { NavRoute } from '@/lib/types';
import { formatPlaylistTotalDuration } from '@/lib/playlist-utils';
import { usePlayer } from '../PlayerContext';
import PlaylistArtwork from '../PlaylistArtwork';
import TrackRow from '../TrackRow';
import { PlaylistFormModal } from '../PlaylistModal';

interface UserPlaylistDetailViewProps {
  playlistId: string;
  onBack: () => void;
  onNavigate: (route: NavRoute) => void;
}

export default function UserPlaylistDetailView({
  playlistId,
  onBack,
  onNavigate,
}: UserPlaylistDetailViewProps) {
  const {
    playlists,
    favorites,
    recentlyPlayed,
    playQueue,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    moveTrackInPlaylist,
    sharePlaylistLink,
  } = usePlayer();

  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const playlist = playlists.find((pl) => pl.id === playlistId) || null;

  if (!playlist) {
    return (
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onNavigate({ view: 'playlists' })}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white/85 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Kembali ke Playlist
        </button>

        <div className="rounded-3xl bg-white/[0.045] border border-white/[0.08] p-8 sm:p-10 text-center space-y-3">
          <h1 className="text-xl font-bold text-white">
            Playlist tidak ditemukan
          </h1>
          <p className="text-sm text-white/55">
            Playlist ini mungkin sudah dihapus dari perangkatmu.
          </p>
        </div>
      </div>
    );
  }

  const totalDuration = formatPlaylistTotalDuration(playlist.tracks);
  const existingIds = new Set(playlist.tracks.map((t) => t.videoId));
  const suggestions = [...favorites, ...recentlyPlayed]
    .filter((t, idx, arr) => {
      if (existingIds.has(t.videoId)) return false;
      return arr.findIndex((x) => x.videoId === t.videoId) === idx;
    })
    .slice(0, 6);

  const handleConfirmDelete = () => {
    deletePlaylist(playlist.id);
    onNavigate({ view: 'playlists' });
  };

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white/85 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Kembali
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => sharePlaylistLink(playlist)}
            aria-label={`Bagikan tautan playlist ${playlist.name}`}
            data-testid="share-playlist-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.09] text-xs font-semibold text-white/85 transition-colors cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            Bagikan
          </button>

          <button
            type="button"
            onClick={() => setEditOpen(true)}
            aria-label={`Edit playlist ${playlist.name}`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.09] text-xs font-semibold text-white/85 transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
            Edit
          </button>

          {confirmDelete ? (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/35">
              <span className="text-xs font-semibold text-rose-200 px-1">
                Hapus playlist?
              </span>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="px-2.5 py-1 rounded-lg bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white cursor-pointer"
              >
                Ya, Hapus
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 rounded-lg bg-white/[0.1] hover:bg-white/[0.18] text-xs font-semibold text-white/85 cursor-pointer"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`Hapus playlist ${playlist.name}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-rose-500/20 border border-white/[0.08] hover:border-rose-400/30 text-xs font-semibold text-white/75 hover:text-rose-200 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              Hapus
            </button>
          )}
        </div>
      </div>

      {/* Glass Hero Header */}
      <section className="rounded-3xl bg-gradient-to-br from-white/[0.07] via-white/[0.045] to-white/[0.025] border border-white/[0.08] p-5 sm:p-8 flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-8 text-center sm:text-left">
        <PlaylistArtwork
          tracks={playlist.tracks}
          name={playlist.name}
          seed={playlist.id}
          sizes="220px"
          priority
          className="w-40 h-40 sm:w-52 sm:h-52 shrink-0 shadow-[0_20px_56px_rgba(0,0,0,0.55)]"
          roundedClassName="rounded-2xl"
        />

        <div className="min-w-0 w-full flex-1 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/55">
            <span>Playlist Pribadi</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{playlist.tracks.length} lagu</span>
            {totalDuration && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{totalDuration}</span>
              </>
            )}
          </div>

          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
            {playlist.name}
          </h1>

          {playlist.description && (
            <p className="text-sm text-white/60 max-w-2xl leading-relaxed">
              {playlist.description}
            </p>
          )}

          <div className="pt-2 flex flex-wrap items-center gap-3">
            {playlist.tracks.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => playQueue(playlist.tracks, 0, false)}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(250,36,60,0.35)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  Putar Semua
                </button>
                <button
                  type="button"
                  onClick={() => playQueue(playlist.tracks, 0, true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Shuffle className="w-4 h-4" aria-hidden="true" />
                  Acak
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ view: 'search' })}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(250,36,60,0.35)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Search className="w-4 h-4" aria-hidden="true" />
                Cari Lagu untuk Ditambahkan
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Playlist Tracklist */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white tracking-tight">
            Daftar Lagu
          </h2>
          {playlist.tracks.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate({ view: 'search' })}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white/65 hover:text-white transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Tambah Lagu
            </button>
          )}
        </div>

        {playlist.tracks.length === 0 ? (
          <div className="rounded-2xl bg-white/[0.04] border border-white/[0.06] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-white">
              Playlist ini masih kosong
            </p>
            <p className="text-xs text-white/55 max-w-md mx-auto">
              Ketuk ikon tambah playlist pada lagu mana pun di Beranda, Cari,
              atau Pemutar Layar Penuh untuk memasukkannya ke sini.
            </p>
          </div>
        ) : (
          <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-1">
            {playlist.tracks.map((track, idx) => (
              <TrackRow
                key={track.videoId}
                track={track}
                index={idx}
                showIndex
                queueContext={playlist.tracks}
                onRemoveFromPlaylist={() =>
                  removeTrackFromPlaylist(playlist.id, track.videoId)
                }
                onMoveUp={
                  idx > 0
                    ? () => moveTrackInPlaylist(playlist.id, idx, idx - 1)
                    : undefined
                }
                onMoveDown={
                  idx < playlist.tracks.length - 1
                    ? () => moveTrackInPlaylist(playlist.id, idx, idx + 1)
                    : undefined
                }
                onArtistClick={(id, name) =>
                  onNavigate({ view: 'artist', browseId: id, title: name })
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* Quick Suggestions from Favorites / Recently Played */}
      {suggestions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold text-white tracking-tight">
            Tambahkan Cepat dari Koleksimu
          </h2>
          <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-1">
            {suggestions.map((track) => (
              <div
                key={track.videoId}
                className="flex items-center justify-between gap-3 px-3 py-2 rounded-xl hover:bg-white/[0.05] transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">
                    {track.title}
                  </p>
                  <p className="text-xs text-white/50 truncate">
                    {track.artist}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => addTrackToPlaylist(playlist.id, track)}
                  aria-label={`Tambahkan ${track.title} ke ${playlist.name}`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-[#FA243C] text-xs font-semibold text-white transition-colors shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Tambah
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {editOpen && (
        <PlaylistFormModal
          key={`edit-${playlist.id}-${playlist.updatedAt}`}
          open={editOpen}
          mode="edit"
          initialPlaylist={playlist}
          onClose={() => setEditOpen(false)}
        />
      )}
    </div>
  );
}
