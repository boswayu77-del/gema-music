'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, ListMusic, Plus, X } from 'lucide-react';
import type { UserPlaylist } from '@/lib/types';
import {
  MAX_PLAYLIST_DESCRIPTION_LENGTH,
  MAX_PLAYLIST_NAME_LENGTH,
  isTrackInPlaylist,
  validatePlaylistName,
} from '@/lib/playlist-utils';
import { usePlayer } from './PlayerContext';
import ArtworkImage from './ArtworkImage';
import PlaylistArtwork from './PlaylistArtwork';

interface PlaylistFormModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialPlaylist?: UserPlaylist | null;
  onClose: () => void;
  onSuccess?: (playlist: UserPlaylist) => void;
}

export function PlaylistFormModal({
  open,
  mode,
  initialPlaylist,
  onClose,
  onSuccess,
}: PlaylistFormModalProps) {
  const { createPlaylist, updatePlaylist } = usePlayer();
  const [name, setName] = useState(
    mode === 'edit' ? initialPlaylist?.name || '' : ''
  );
  const [description, setDescription] = useState(
    mode === 'edit' ? initialPlaylist?.description || '' : ''
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validatePlaylistName(name);
    if (!validation.valid) {
      setError(validation.error || 'Nama playlist tidak valid.');
      return;
    }

    if (mode === 'edit' && initialPlaylist) {
      const ok = updatePlaylist(
        initialPlaylist.id,
        validation.trimmed,
        description
      );
      if (ok) {
        onClose();
      }
      return;
    }

    const created = createPlaylist(validation.trimmed, description);
    if (created) {
      onSuccess?.(created);
      onClose();
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={mode === 'edit' ? 'Ubah Playlist' : 'Buat Playlist Baru'}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#18181F]/95 backdrop-blur-2xl border border-white/[0.12] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)]"
          >
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-white tracking-tight">
                {mode === 'edit' ? 'Edit Playlist' : 'Buat Playlist Baru'}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog playlist"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/75 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="playlist-name-input"
                  className="block text-xs font-semibold text-white/75 mb-1.5"
                >
                  Nama Playlist
                </label>
                <input
                  id="playlist-name-input"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (error) setError(null);
                  }}
                  maxLength={MAX_PLAYLIST_NAME_LENGTH}
                  placeholder="Contoh: Malam Santai, Fokus Kerja..."
                  autoFocus
                  className="w-full px-4 py-3 rounded-xl bg-white/[0.07] border border-white/[0.12] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FA243C]/70 focus:bg-white/[0.1] transition-colors"
                />
                {error && (
                  <p role="alert" className="mt-1.5 text-xs text-rose-300">
                    {error}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="playlist-desc-input"
                  className="block text-xs font-semibold text-white/75 mb-1.5"
                >
                  Deskripsi (opsional)
                </label>
                <textarea
                  id="playlist-desc-input"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={MAX_PLAYLIST_DESCRIPTION_LENGTH}
                  placeholder="Ceritakan suasana atau koleksi lagu di playlist ini..."
                  className="w-full px-4 py-3 rounded-xl bg-white/[0.07] border border-white/[0.12] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-white/30 focus:bg-white/[0.1] transition-colors resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-semibold text-white/85 transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white shadow-[0_8px_22px_rgba(250,36,60,0.35)] transition-colors cursor-pointer"
                >
                  {mode === 'edit' ? 'Simpan Perubahan' : 'Buat Playlist'}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export function AddToPlaylistModal() {
  const {
    playlists,
    playlistPickerTrack,
    closePlaylistPicker,
    toggleTrackInPlaylist,
    createPlaylist,
  } = usePlayer();

  const [newName, setNewName] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  useEffect(() => {
    if (!playlistPickerTrack) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePlaylistPicker();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playlistPickerTrack, closePlaylistPicker]);

  const handleClose = () => {
    setNewName('');
    setFormError(null);
    setShowCreateForm(false);
    closePlaylistPicker();
  };

  const handleQuickCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!playlistPickerTrack) return;
    const validation = validatePlaylistName(newName);
    if (!validation.valid) {
      setFormError(validation.error || 'Nama playlist tidak boleh kosong.');
      return;
    }
    const created = createPlaylist(validation.trimmed, '', [
      playlistPickerTrack,
    ]);
    if (created) {
      setNewName('');
      setFormError(null);
      setShowCreateForm(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {playlistPickerTrack && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label="Tambahkan lagu ke playlist"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4"
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#18181F]/95 backdrop-blur-2xl border border-white/[0.12] p-6 shadow-[0_28px_80px_rgba(0,0,0,0.75)] flex flex-col max-h-[82vh]"
          >
            <div className="flex items-center justify-between gap-4 shrink-0">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Tambahkan ke Playlist
              </h2>
              <button
                type="button"
                onClick={handleClose}
                aria-label="Tutup pilihan playlist"
                className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/75 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Selected track summary */}
            <div className="mt-4 flex items-center gap-3 p-2.5 rounded-2xl bg-white/[0.05] border border-white/[0.07] shrink-0">
              <ArtworkImage
                src={playlistPickerTrack.thumbnail}
                alt={playlistPickerTrack.title}
                seed={playlistPickerTrack.videoId}
                sizes="48px"
                className="w-11 h-11 shrink-0"
                roundedClassName="rounded-lg"
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-white truncate">
                  {playlistPickerTrack.title}
                </p>
                <p className="text-xs text-white/55 truncate">
                  {playlistPickerTrack.artist}
                </p>
              </div>
            </div>

            {/* Quick create inline section */}
            <div className="mt-4 shrink-0">
              {showCreateForm || playlists.length === 0 ? (
                <form
                  onSubmit={handleQuickCreate}
                  className="space-y-2.5 p-3.5 rounded-2xl bg-white/[0.05] border border-white/[0.09]"
                  noValidate
                >
                  <label
                    htmlFor="quick-playlist-name"
                    className="block text-xs font-semibold text-white/75"
                  >
                    Buat playlist baru &amp; langsung masukkan lagu ini
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="quick-playlist-name"
                      type="text"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      maxLength={MAX_PLAYLIST_NAME_LENGTH}
                      placeholder="Nama playlist baru..."
                      className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white/[0.08] border border-white/[0.12] text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-[#FA243C]/70"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white whitespace-nowrap transition-colors cursor-pointer"
                    >
                      Buat
                    </button>
                  </div>
                  {formError && (
                    <p role="alert" className="text-xs text-rose-300">
                      {formError}
                    </p>
                  )}
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowCreateForm(true)}
                  className="w-full flex items-center gap-3 px-3.5 py-3 rounded-2xl bg-white/[0.06] hover:bg-white/[0.11] border border-dashed border-white/[0.15] text-sm font-semibold text-white transition-colors cursor-pointer"
                >
                  <span className="w-9 h-9 rounded-lg bg-[#FA243C]/20 flex items-center justify-center shrink-0">
                    <Plus className="w-4 h-4 text-[#FA243C]" aria-hidden="true" />
                  </span>
                  <span>Buat Playlist Baru</span>
                </button>
              )}
            </div>

            {/* Existing playlists list */}
            {playlists.length > 0 && (
              <div className="mt-4 flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                {playlists.map((pl) => {
                  const alreadyIn = isTrackInPlaylist(
                    pl,
                    playlistPickerTrack.videoId
                  );
                  return (
                    <button
                      key={pl.id}
                      type="button"
                      onClick={() =>
                        toggleTrackInPlaylist(pl.id, playlistPickerTrack)
                      }
                      aria-label={
                        alreadyIn
                          ? `Hapus lagu dari playlist ${pl.name}`
                          : `Tambahkan lagu ke playlist ${pl.name}`
                      }
                      className={`w-full flex items-center gap-3 p-2.5 rounded-2xl text-left transition-colors cursor-pointer ${
                        alreadyIn
                          ? 'bg-[#FA243C]/14 border border-[#FA243C]/30'
                          : 'bg-white/[0.03] hover:bg-white/[0.08] border border-transparent'
                      }`}
                    >
                      <PlaylistArtwork
                        tracks={pl.tracks}
                        name={pl.name}
                        seed={pl.id}
                        sizes="44px"
                        className="w-11 h-11 shrink-0"
                        roundedClassName="rounded-lg"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-white truncate">
                          {pl.name}
                        </p>
                        <p className="text-xs text-white/50 tabular-nums">
                          {pl.tracks.length} lagu
                        </p>
                      </div>
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          alreadyIn
                            ? 'bg-[#FA243C] text-white'
                            : 'bg-white/[0.09] text-white/60'
                        }`}
                      >
                        {alreadyIn ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <ListMusic className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-white/[0.08] flex justify-end shrink-0">
              <button
                type="button"
                onClick={handleClose}
                className="px-4 py-2 rounded-xl bg-white/[0.1] hover:bg-white/[0.16] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
