'use client';

import React from 'react';
import { Heart, Play, Shuffle } from 'lucide-react';
import type { NavRoute } from '@/lib/types';
import { usePlayer } from '../PlayerContext';
import TrackRow from '../TrackRow';

interface FavoritesViewProps {
  onNavigate: (route: NavRoute) => void;
}

export default function FavoritesView({ onNavigate }: FavoritesViewProps) {
  const { favorites, recentlyPlayed, playQueue } = usePlayer();

  return (
    <div className="space-y-12">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Favorit &amp; Koleksi
          </h1>
          <p className="mt-1.5 text-sm text-white/55">
            Tersimpan otomatis di perangkatmu tanpa perlu akun atau login ·{' '}
            <span className="tabular-nums">{favorites.length} lagu disukai</span>
          </p>
        </div>

        {favorites.length > 0 && (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => playQueue(favorites, 0, false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" aria-hidden="true" />
              Putar Semua
            </button>
            <button
              type="button"
              onClick={() => playQueue(favorites, 0, true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.09] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Shuffle className="w-4 h-4" aria-hidden="true" />
              Acak
            </button>
          </div>
        )}
      </header>

      {/* Liked Songs Section */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-white tracking-tight">
          Lagu Disukai
        </h2>

        {favorites.length === 0 ? (
          <div className="rounded-3xl bg-white/[0.045] backdrop-blur-xl transform-gpu border border-white/[0.07] p-10 text-center space-y-4">
            <div className="w-12 h-12 mx-auto rounded-2xl bg-[#FA243C]/15 flex items-center justify-center">
              <Heart className="w-6 h-6 text-[#FA243C]" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-white">
                Belum ada lagu favorit
              </h3>
              <p className="mt-1 text-sm text-white/55 max-w-sm mx-auto">
                Ketuk ikon hati pada lagu mana pun untuk menyimpannya di sini agar
                mudah diputar kembali kapan saja.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate({ view: 'search' })}
              className="inline-flex items-center px-5 py-2.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Temukan Lagu
            </button>
          </div>
        ) : (
          <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-1">
            {favorites.map((track, idx) => (
              <TrackRow
                key={track.videoId}
                track={track}
                index={idx}
                showIndex
                queueContext={favorites}
                onArtistClick={(id, name) =>
                  onNavigate({ view: 'artist', browseId: id, title: name })
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* Recently Played Section */}
      {recentlyPlayed.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xl font-bold text-white tracking-tight">
            Baru Diputar
          </h2>
          <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-1">
            {recentlyPlayed.map((track, idx) => (
              <TrackRow
                key={track.videoId}
                track={track}
                index={idx}
                queueContext={recentlyPlayed}
                onArtistClick={(id, name) =>
                  onNavigate({ view: 'artist', browseId: id, title: name })
                }
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
