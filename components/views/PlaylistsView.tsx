'use client';

import React, { useRef, useState } from 'react';
import {
  BarChart3,
  ChevronRight,
  Download,
  ListMusic,
  Play,
  Plus,
  Upload,
} from 'lucide-react';
import type { NavRoute } from '@/lib/types';
import { formatPlaylistTotalDuration } from '@/lib/playlist-utils';
import { usePlayer } from '../PlayerContext';
import PlaylistArtwork from '../PlaylistArtwork';
import { PlaylistFormModal } from '../PlaylistModal';

interface PlaylistsViewProps {
  onNavigate: (route: NavRoute) => void;
}

export default function PlaylistsView({ onNavigate }: PlaylistsViewProps) {
  const {
    playlists,
    listeningStats,
    playQueue,
    exportLibraryBackupJson,
    importLibraryBackupJson,
  } = usePlayer();
  const [createOpen, setCreateOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        importLibraryBackupJson(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Playlist
          </h1>
          <p className="mt-1.5 text-sm text-white/55">
            Susun koleksi lagumu sendiri tanpa login ·{' '}
            <span className="tabular-nums">{playlists.length} playlist tersimpan</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
            aria-label="Pilih file cadangan JSON GemaMusic"
          />

          <button
            type="button"
            onClick={exportLibraryBackupJson}
            data-testid="export-backup-btn"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.09] text-xs font-semibold text-white/85 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Cadangkan
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            data-testid="import-backup-btn"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.09] text-xs font-semibold text-white/85 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Impor
          </button>

          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_10px_28px_rgba(250,36,60,0.35)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Buat Playlist
          </button>
        </div>
      </header>

      {/* Quick shortcut to Gema Replay stats (especially convenient on mobile) */}
      <button
        type="button"
        onClick={() => onNavigate({ view: 'replay' })}
        className="w-full flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#FA243C]/20 via-white/[0.05] to-white/[0.03] hover:from-[#FA243C]/28 border border-white/[0.09] px-5 py-4 text-left transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <span className="w-11 h-11 rounded-xl bg-[#FA243C] flex items-center justify-center shadow-[0_8px_22px_rgba(250,36,60,0.35)] shrink-0">
            <BarChart3 className="w-5 h-5 text-white" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white truncate">
              Gema Replay {new Date().getFullYear()}
            </p>
            <p className="text-xs text-white/60 truncate tabular-nums">
              {listeningStats.totalPlays > 0
                ? `${listeningStats.totalPlays}x pemutaran tercatat · Lihat lagu & artis teratasmu`
                : 'Lihat statistik lagu dan artis yang paling sering kamu putar'}
            </p>
          </div>
        </div>
        <ChevronRight className="w-4 h-4 text-white/55 shrink-0" aria-hidden="true" />
      </button>

      {playlists.length === 0 ? (
        <section className="rounded-3xl bg-white/[0.045] border border-white/[0.08] p-8 sm:p-12 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FA243C]/15 border border-[#FA243C]/25 flex items-center justify-center">
            <ListMusic className="w-7 h-7 text-[#FA243C]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-white tracking-tight">
              Belum ada playlist pribadi
            </h2>
            <p className="text-sm text-white/55 max-w-md mx-auto leading-relaxed">
              Buat playlist untuk menemani belajar, perjalanan, atau waktu
              santai. Semua playlist tersimpan otomatis di perangkatmu.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(250,36,60,0.35)] transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Buat Playlist Pertama
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'explore' })}
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.09] text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Jelajahi Musik
            </button>
          </div>
        </section>
      ) : (
        <section
          aria-label="Daftar playlist pribadi"
          className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5"
        >
          {playlists.map((pl) => {
            const totalDuration = formatPlaylistTotalDuration(pl.tracks);
            return (
              <div
                key={pl.id}
                className="group relative flex flex-col rounded-2xl bg-white/[0.045] hover:bg-white/[0.085] border border-white/[0.07] p-3 transition-colors"
              >
                <div className="relative">
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ view: 'user-playlist', playlistId: pl.id })
                    }
                    aria-label={`Buka playlist ${pl.name}`}
                    className="block w-full text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30 rounded-xl"
                  >
                    <PlaylistArtwork
                      tracks={pl.tracks}
                      name={pl.name}
                      seed={pl.id}
                      sizes="240px"
                      className="w-full aspect-square shadow-[0_12px_32px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:scale-[1.02]"
                      roundedClassName="rounded-xl"
                    />
                  </button>

                  {pl.tracks.length > 0 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        playQueue(pl.tracks, 0, false);
                      }}
                      aria-label={`Putar playlist ${pl.name}`}
                      className="absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[#FA243C] hover:bg-[#FF374F] text-white flex items-center justify-center shadow-xl opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 transition-all cursor-pointer"
                    >
                      <Play
                        className="w-4 h-4 fill-current translate-x-[1px]"
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onNavigate({ view: 'user-playlist', playlistId: pl.id })
                  }
                  className="mt-3 text-left cursor-pointer"
                >
                  <p className="text-sm font-semibold text-white truncate">
                    {pl.name}
                  </p>
                  <p className="mt-0.5 text-xs text-white/50 truncate tabular-nums">
                    {pl.tracks.length} lagu
                    {totalDuration ? ` · ${totalDuration}` : ''}
                  </p>
                </button>
              </div>
            );
          })}
        </section>
      )}

      {createOpen && (
        <PlaylistFormModal
          key="create-playlist-modal"
          open={createOpen}
          mode="create"
          onClose={() => setCreateOpen(false)}
          onSuccess={(created) =>
            onNavigate({ view: 'user-playlist', playlistId: created.id })
          }
        />
      )}
    </div>
  );
}
