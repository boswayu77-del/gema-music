'use client';

import React, { useEffect, useState } from 'react';
import { Play, Radio, RefreshCw, Sparkles } from 'lucide-react';
import type { NavRoute, RadioStation, Track } from '@/lib/types';
import { musicClientCache } from '@/lib/client-cache';
import { usePlayer } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';
import TrackRow from '../TrackRow';

interface RadioViewProps {
  onNavigate: (route: NavRoute) => void;
}

const RADIO_CACHE_KEY = 'radio:stations';

export default function RadioView({ onNavigate }: RadioViewProps) {
  const {
    playQueue,
    startStation,
    recentlyPlayed,
    favorites,
    currentTrack,
    showToast,
  } = usePlayer();

  const cached = musicClientCache.get<RadioStation[]>(RADIO_CACHE_KEY);
  const [stations, setStations] = useState<RadioStation[]>(() => cached || []);
  const [loading, setLoading] = useState(!cached);
  const [activeStationId, setActiveStationId] = useState<string | null>(
    () => cached?.[0]?.id || null
  );

  const fetchStations = async (force = false) => {
    if (!force && musicClientCache.get<RadioStation[]>(RADIO_CACHE_KEY)) return;
    setLoading(true);
    try {
      const res = await fetch('/api/music/radio');
      if (res.ok) {
        const data = (await res.json()) as { stations?: RadioStation[] };
        const list = Array.isArray(data.stations) ? data.stations : [];
        if (list.length > 0) {
          musicClientCache.set(RADIO_CACHE_KEY, list);
          setStations(list);
          setActiveStationId((prev) => prev || list[0].id);
        }
      }
    } catch {
      // Keep existing state gracefully
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (cached) return;
    let active = true;
    fetch('/api/music/radio')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { stations?: RadioStation[] } | null) => {
        if (!active || !data?.stations) return;
        if (data.stations.length > 0) {
          musicClientCache.set(RADIO_CACHE_KEY, data.stations);
          setStations(data.stations);
          setActiveStationId(data.stations[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cached]);

  const handlePlayStation = (station: RadioStation) => {
    if (station.tracks.length === 0) return;
    setActiveStationId(station.id);
    playQueue(station.tracks, 0, false);
    showToast(`Memutar stasiun ${station.title}`);
  };

  const featuredStation = stations[0] || null;
  const selectedStation =
    stations.find((s) => s.id === activeStationId) || featuredStation;

  const personalSeeds: Track[] = (() => {
    const merged = [...recentlyPlayed, ...favorites];
    const seen = new Set<string>();
    const out: Track[] = [];
    for (const t of merged) {
      if (!t?.videoId || seen.has(t.videoId)) continue;
      seen.add(t.videoId);
      out.push(t);
      if (out.length >= 6) break;
    }
    return out;
  })();

  return (
    <div className="space-y-12">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Radio
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-white/55">
            Stasiun pilihan tanpa henti dan radio instan dari lagu favoritmu.
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchStations(true)}
          disabled={loading}
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[0.07] hover:bg-white/[0.13] border border-white/[0.08] text-xs font-semibold text-white/85 transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Segarkan Stasiun
        </button>
      </header>

      {loading && stations.length === 0 ? (
        <div className="space-y-8 animate-pulse">
          <div className="h-60 rounded-3xl bg-white/[0.06]" />
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-44 rounded-2xl bg-white/[0.05]" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Featured Flagship Station */}
          {featuredStation && (
            <section
              aria-label="Stasiun radio unggulan"
              className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${featuredStation.accent} border border-white/[0.1] p-6 sm:p-8 lg:p-9`}
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-center">
                <div className="lg:col-span-7 space-y-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-white/70">
                    <Radio className="w-3.5 h-3.5 text-[#FA243C]" aria-hidden="true" />
                    <span>{featuredStation.tagline}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      {featuredStation.tracks.length} lagu pilihan
                    </span>
                  </div>

                  <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight leading-tight">
                    {featuredStation.title}
                  </h2>

                  <p className="text-sm sm:text-base text-white/75 max-w-xl leading-relaxed">
                    {featuredStation.subtitle} — alur lagu otomatis yang terus
                    menyambung tanpa batas dengan mode Putar Otomatis (∞).
                  </p>

                  <div className="pt-1 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => handlePlayStation(featuredStation)}
                      className="inline-flex items-center gap-2.5 px-6 py-3 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] active:scale-[0.98] text-sm font-semibold text-white shadow-[0_10px_28px_rgba(250,36,60,0.38)] transition-all whitespace-nowrap cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                      Putar Stasiun
                    </button>

                    {currentTrack && (
                      <button
                        type="button"
                        onClick={() => startStation(currentTrack)}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/[0.11] hover:bg-white/[0.18] border border-white/[0.12] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" aria-hidden="true" />
                        Stasiun dari Lagu Aktif
                      </button>
                    )}
                  </div>
                </div>

                {/* Stacked cover art showcase */}
                <div className="lg:col-span-5 flex items-center justify-start lg:justify-end gap-3">
                  {featuredStation.tracks.slice(0, 3).map((track, idx) => (
                    <div
                      key={track.videoId}
                      className={`aspect-square rounded-2xl overflow-hidden shadow-2xl border border-white/[0.12] ${
                        idx === 0
                          ? 'w-28 sm:w-36 lg:w-40'
                          : idx === 1
                            ? 'w-24 sm:w-28 opacity-90'
                            : 'hidden sm:block w-20 sm:w-24 opacity-75'
                      }`}
                    >
                      <ArtworkImage
                        src={track.thumbnail}
                        alt={track.title}
                        seed={track.videoId}
                        sizes="160px"
                        className="w-full h-full"
                        roundedClassName="rounded-2xl"
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* Curated Genre & Mood Stations Grid */}
          {stations.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
                Stasiun Kurasi
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
                {stations.map((station) => {
                  const isSelected = selectedStation?.id === station.id;
                  const coverTrack = station.tracks[0];
                  return (
                    <div
                      key={station.id}
                      className={`group relative overflow-hidden rounded-2xl bg-gradient-to-br ${station.accent} border transition-all ${
                        isSelected
                          ? 'border-white/30 shadow-[0_16px_42px_rgba(0,0,0,0.45)]'
                          : 'border-white/[0.09] hover:border-white/20'
                      }`}
                    >
                      <div className="p-5 flex items-center justify-between gap-4">
                        <button
                          type="button"
                          onClick={() => setActiveStationId(station.id)}
                          className="min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none"
                        >
                          <p className="text-[11px] font-semibold text-white/60 truncate">
                            {station.tagline}
                          </p>
                          <h3 className="mt-1 text-xl font-extrabold text-white tracking-tight truncate">
                            {station.title}
                          </h3>
                          <p className="mt-1 text-xs text-white/70 line-clamp-2 leading-relaxed">
                            {station.subtitle}
                          </p>
                        </button>

                        <div className="relative w-20 h-20 shrink-0">
                          <ArtworkImage
                            src={coverTrack?.thumbnail || null}
                            alt={station.title}
                            seed={station.id}
                            sizes="80px"
                            className="w-20 h-20 shadow-lg"
                            roundedClassName="rounded-xl"
                          />
                          <button
                            type="button"
                            onClick={() => handlePlayStation(station)}
                            aria-label={`Putar stasiun ${station.title}`}
                            className="absolute inset-0 rounded-xl bg-black/45 opacity-95 sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 flex items-center justify-center transition-opacity cursor-pointer"
                          >
                            <span className="w-10 h-10 rounded-full bg-[#FA243C] flex items-center justify-center shadow-lg">
                              <Play
                                className="w-4 h-4 text-white fill-current translate-x-[1px]"
                                aria-hidden="true"
                              />
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Selected Station Tracklist Preview */}
          {selectedStation && selectedStation.tracks.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-tight">
                    Daftar Putar {selectedStation.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-white/50 mt-0.5">
                    {selectedStation.subtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handlePlayStation(selectedStation)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                  Putar Stasiun
                </button>
              </div>

              <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 grid grid-cols-1 lg:grid-cols-2 gap-x-4 gap-y-1">
                {selectedStation.tracks.map((track, idx) => (
                  <TrackRow
                    key={`${selectedStation.id}-${track.videoId}`}
                    track={track}
                    index={idx}
                    showIndex
                    queueContext={selectedStation.tracks}
                    onArtistClick={(id, name) =>
                      onNavigate({ view: 'artist', browseId: id, title: name })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {/* Create Personal Radio Station from Recent / Favorite Tracks */}
          {personalSeeds.length > 0 && (
            <section className="space-y-4 cv-auto">
              <div>
                <h2 className="text-xl font-bold text-white tracking-tight">
                  Buat Stasiun dari Lagu Anda
                </h2>
                <p className="text-xs sm:text-sm text-white/50 mt-0.5">
                  Ketuk lagu mana saja untuk memulai aliran musik serupa tanpa henti
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {personalSeeds.map((track) => (
                  <button
                    key={track.videoId}
                    type="button"
                    onClick={() => startStation(track)}
                    className="group flex items-center gap-3.5 p-3 rounded-2xl bg-white/[0.045] hover:bg-white/[0.09] border border-white/[0.07] text-left transition-colors cursor-pointer"
                  >
                    <ArtworkImage
                      src={track.thumbnail}
                      alt={track.title}
                      seed={track.videoId}
                      sizes="56px"
                      className="w-12 h-12 shrink-0"
                      roundedClassName="rounded-xl"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-white truncate">
                        Stasiun {track.title}
                      </p>
                      <p className="text-xs text-white/50 truncate mt-0.5">
                        {track.artist}
                      </p>
                    </div>
                    <Radio
                      className="w-4 h-4 text-white/40 group-hover:text-[#FA243C] shrink-0 transition-colors"
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
