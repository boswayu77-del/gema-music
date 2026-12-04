'use client';

import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Clock,
  Disc3,
  ListPlus,
  Play,
  RotateCcw,
  Sparkles,
  Users,
} from 'lucide-react';
import type { NavRoute } from '@/lib/types';
import { computeReplaySummary } from '@/lib/library-transfer';
import { usePlayer } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';

interface ReplayViewProps {
  onNavigate: (route: NavRoute) => void;
}

export default function ReplayView({ onNavigate }: ReplayViewProps) {
  const {
    listeningStats,
    currentTrack,
    playTrack,
    playQueue,
    createPlaylist,
    resetListeningStats,
  } = usePlayer();
  const [confirmReset, setConfirmReset] = useState(false);

  const summary = useMemo(
    () => computeReplaySummary(listeningStats),
    [listeningStats]
  );

  const topTrackList = useMemo(
    () => summary.topTracks.map((item) => item.track),
    [summary.topTracks]
  );

  const handleCreateTopPlaylist = () => {
    if (topTrackList.length === 0) return;
    const year = new Date().getFullYear();
    const created = createPlaylist(
      `Gema Replay ${year}`,
      'Lagu-lagu yang paling sering kamu putar di GemaMusic',
      topTrackList
    );
    if (created) {
      onNavigate({ view: 'user-playlist', playlistId: created.id });
    }
  };

  const yearLabel = new Date().getFullYear();

  return (
    <div className="space-y-10" data-testid="replay-view">
      {/* Apple Music Replay Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FA243C]/28 via-[#181622]/90 to-[#11121A]/95 border border-white/[0.1] p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2.5 max-w-xl">
            <p className="text-xs font-semibold text-[#FA243C] tracking-wide uppercase">
              Gema Replay · {yearLabel}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
              Kilas Balik Musikmu
            </h1>
            <p className="text-sm text-white/65 leading-relaxed">
              Statistik mendengarkan pribadimu tercatat langsung di perangkat ini
              tanpa akun—temukan lagu dan artis yang paling sering menemanimu.
            </p>
          </div>

          {topTrackList.length > 0 && (
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => playQueue(topTrackList, 0, false)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_10px_28px_rgba(250,36,60,0.35)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                Putar Top Lagu
              </button>
              <button
                type="button"
                onClick={handleCreateTopPlaylist}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.17] border border-white/[0.12] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <ListPlus className="w-4 h-4" aria-hidden="true" />
                Simpan jadi Playlist
              </button>
            </div>
          )}
        </div>

        {/* Summary Metrics Strip */}
        <div className="mt-7 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4">
            <div className="flex items-center gap-2 text-xs text-white/55">
              <Clock className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
              <span>Waktu Mendengar</span>
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
              {summary.totalMinutes}
              <span className="ml-1 text-sm font-semibold text-white/55">
                mnt
              </span>
            </p>
          </div>

          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4">
            <div className="flex items-center gap-2 text-xs text-white/55">
              <BarChart3 className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
              <span>Total Pemutaran</span>
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
              {summary.totalPlays}
              <span className="ml-1 text-sm font-semibold text-white/55">
                kali
              </span>
            </p>
          </div>

          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4">
            <div className="flex items-center gap-2 text-xs text-white/55">
              <Disc3 className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
              <span>Lagu Diputar</span>
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
              {summary.uniqueTracks}
            </p>
          </div>

          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4">
            <div className="flex items-center gap-2 text-xs text-white/55">
              <Users className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
              <span>Artis Berbeda</span>
            </div>
            <p className="mt-2 text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
              {summary.uniqueArtists}
            </p>
          </div>
        </div>
      </section>

      {summary.topTracks.length === 0 ? (
        <section className="rounded-3xl bg-white/[0.045] border border-white/[0.08] p-8 sm:p-12 text-center space-y-5">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FA243C]/15 border border-[#FA243C]/25 flex items-center justify-center">
            <Sparkles className="w-7 h-7 text-[#FA243C]" aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-xl font-bold text-white tracking-tight">
              Belum ada statistik pemutaran
            </h2>
            <p className="text-sm text-white/55 max-w-md mx-auto leading-relaxed">
              Putar beberapa lagu favoritmu di Beranda, Jelajahi, atau Radio.
              Gema Replay akan otomatis menyusun peringkat lagu dan artis teratasmu.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'home' })}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(250,36,60,0.35)] transition-colors cursor-pointer"
          >
            Mulai Dengarkan Musik
          </button>
        </section>
      ) : (
        <>
          {/* Top Artists Grid */}
          {summary.topArtists.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Artis Teratasmu
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
                {summary.topArtists.map((artist, idx) => (
                  <button
                    key={artist.name}
                    type="button"
                    onClick={() =>
                      artist.browseId
                        ? onNavigate({
                            view: 'artist',
                            browseId: artist.browseId,
                            title: artist.name,
                          })
                        : onNavigate({
                            view: 'search',
                            initialQuery: artist.name,
                          })
                    }
                    className="group rounded-2xl bg-white/[0.045] hover:bg-white/[0.085] border border-white/[0.07] p-4 text-center transition-colors cursor-pointer"
                  >
                    <div className="relative w-24 h-24 mx-auto">
                      <ArtworkImage
                        src={artist.thumbnail}
                        alt={artist.name}
                        seed={artist.name}
                        sizes="96px"
                        className="w-full h-full shadow-lg"
                        roundedClassName="rounded-full"
                      />
                      <span className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-[#121217] border border-white/[0.15] text-xs font-extrabold text-white flex items-center justify-center tabular-nums">
                        {idx + 1}
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-semibold text-white truncate">
                      {artist.name}
                    </p>
                    <p className="mt-0.5 text-xs text-white/50 tabular-nums">
                      {artist.playCount}x diputar
                    </p>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Top Songs Ranked List */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Lagu Paling Sering Diputar
              </h2>

              {confirmReset ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/30">
                  <span className="text-xs font-semibold text-rose-200 px-1">
                    Reset statistik?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      resetListeningStats();
                      setConfirmReset(false);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-[#FA243C] text-xs font-semibold text-white cursor-pointer"
                  >
                    Ya
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 rounded-lg bg-white/[0.1] text-xs font-semibold text-white/85 cursor-pointer"
                  >
                    Batal
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-xs font-semibold text-white/60 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset Data
                </button>
              )}
            </div>

            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] p-2 sm:p-3 space-y-1">
              {summary.topTracks.map((entry, idx) => {
                const isActive = currentTrack?.videoId === entry.track.videoId;
                const mins = Math.max(1, Math.round(entry.listenedSeconds / 60));
                return (
                  <button
                    key={entry.track.videoId}
                    type="button"
                    onClick={() => playTrack(entry.track, topTrackList, idx)}
                    className={`w-full flex items-center gap-3.5 px-3 py-2.5 rounded-xl text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-white/[0.12]'
                        : 'hover:bg-white/[0.06]'
                    }`}
                  >
                    <span
                      className={`w-6 text-center text-sm font-bold font-mono tabular-nums shrink-0 ${
                        idx < 3 ? 'text-[#FA243C]' : 'text-white/45'
                      }`}
                    >
                      {idx + 1}
                    </span>

                    <ArtworkImage
                      src={entry.track.thumbnail}
                      alt={entry.track.title}
                      seed={entry.track.videoId}
                      sizes="48px"
                      className="w-11 h-11 shrink-0"
                      roundedClassName="rounded-lg"
                    />

                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-semibold truncate ${
                          isActive ? 'text-[#FA243C]' : 'text-white'
                        }`}
                      >
                        {entry.track.title}
                      </p>
                      <p className="text-xs text-white/55 truncate">
                        {entry.track.artist}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold text-white/85 tabular-nums">
                        {entry.playCount}x putar
                      </p>
                      {entry.listenedSeconds > 0 && (
                        <p className="text-[11px] text-white/45 tabular-nums">
                          {mins} mnt
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
