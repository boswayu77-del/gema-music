'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MoreVertical,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Share2,
  Shuffle,
} from 'lucide-react';
import type { HomeFeedData, NavRoute, Track } from '@/lib/types';
import {
  getChartCollectionById,
  type ChartCollectionMeta,
} from '@/lib/home-sections';
import { resolveChartTitle } from '@/lib/chart-builder';
import { musicClientCache } from '@/lib/client-cache';
import { usePlayer } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';

interface ChartDetailViewProps {
  chartId: string;
  homeData: HomeFeedData | null;
  onBack: () => void;
  onNavigate: (route: NavRoute) => void;
}

const HERO_MOSAIC_TILES: Array<{ col: number; opacity: number; tint: string }> = [
  { col: 0, opacity: 0.78, tint: 'rgba(255,255,255,0.22)' },
  { col: 1, opacity: 0.92, tint: 'rgba(255,255,255,0.08)' },
  { col: 0, opacity: 0.96, tint: 'rgba(0,0,0,0.05)' },
  { col: 2, opacity: 0.85, tint: 'rgba(0,0,0,0.16)' },
  { col: 0, opacity: 0.62, tint: 'rgba(255,255,255,0.34)' },
  { col: 1, opacity: 0.86, tint: 'rgba(255,255,255,0.12)' },
  { col: 0, opacity: 0.94, tint: 'rgba(0,0,0,0.02)' },
  { col: 3, opacity: 0.9, tint: 'rgba(0,0,0,0.14)' },
  { col: 0, opacity: 0.44, tint: 'rgba(255,255,255,0.52)' },
  { col: 1, opacity: 0.68, tint: 'rgba(255,255,255,0.3)' },
  { col: 0, opacity: 0.88, tint: 'rgba(255,255,255,0.06)' },
  { col: 2, opacity: 0.92, tint: 'rgba(0,0,0,0.1)' },
  { col: 1, opacity: 0.56, tint: 'rgba(255,255,255,0.38)' },
  { col: 0, opacity: 0.76, tint: 'rgba(255,255,255,0.18)' },
  { col: 1, opacity: 0.9, tint: 'rgba(0,0,0,0.06)' },
  { col: 3, opacity: 0.95, tint: 'rgba(0,0,0,0.2)' },
];

function dedupeChartTracks(items: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const t of items) {
    if (!t?.videoId || seen.has(t.videoId)) continue;
    seen.add(t.videoId);
    out.push(t);
  }
  return out;
}

function getSeedTracksForChart(
  chart: ChartCollectionMeta,
  homeData: HomeFeedData | null
): Track[] {
  if (!homeData) return [];
  if (
    chart.id === 'top100-id' ||
    chart.id === 'city-jakarta' ||
    chart.id === 'pl-indo-today'
  ) {
    return dedupeChartTracks([
      ...homeData.indonesianHits,
      ...homeData.quickPicks,
    ]);
  }
  if (chart.id === 'top100-global' || chart.id === 'pl-todays-hits') {
    return dedupeChartTracks([
      ...homeData.trendingTracks,
      ...homeData.quickPicks,
    ]);
  }
  return [];
}

export default function ChartDetailView({
  chartId,
  homeData,
  onBack,
  onNavigate,
}: ChartDetailViewProps) {
  const chart = useMemo(
    () => getChartCollectionById(chartId) || getChartCollectionById('top100-id')!,
    [chartId]
  );

  const {
    currentTrack,
    isPlaying,
    playTrack,
    playQueue,
    togglePlayPause,
    openTrackMenu,
    createPlaylist,
    showToast,
  } = usePlayer();

  // Versioned key: older caches only held 25 songs, which broke "Top 100".
  const cacheKey = `chart:v2:${chart.id}`;
  const [chartState, setChartState] = useState<{
    tracks: Track[];
    loading: boolean;
  }>(() => {
    const cached = musicClientCache.get<Track[]>(cacheKey);
    return cached && cached.length > 0
      ? { tracks: cached, loading: false }
      : { tracks: [], loading: true };
  });
  const { tracks, loading } = chartState;
  const [reloadToken, setReloadToken] = useState(0);
  const [descExpanded, setDescExpanded] = useState(false);
  const [savedPlaylistId, setSavedPlaylistId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);

  // Seeds only matter if the chart endpoint is unreachable; keep them out of the fetch deps.
  const homeDataRef = useRef<HomeFeedData | null>(homeData);
  useEffect(() => {
    homeDataRef.current = homeData;
  }, [homeData]);

  useEffect(() => {
    if (reloadToken === 0) {
      const cached = musicClientCache.get<Track[]>(cacheKey);
      if (cached && cached.length > 0) return;
    }

    const controller = new AbortController();
    fetch(`/api/music/chart/${encodeURIComponent(chart.id)}`, {
      signal: controller.signal,
    })
      .then((res) =>
        res.ok ? (res.json() as Promise<{ tracks?: Track[] }>) : Promise.reject(new Error('chart'))
      )
      .then((data) => {
        const list = dedupeChartTracks(data.tracks || []).slice(0, chart.size);
        if (list.length === 0) throw new Error('empty');
        musicClientCache.set(cacheKey, list, 10 * 60 * 1000);
        setChartState({ tracks: list, loading: false });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        // Graceful fallback: whatever the home feed already has (title number adapts to the count).
        const seeds = getSeedTracksForChart(chart, homeDataRef.current).slice(
          0,
          chart.size
        );
        setChartState({ tracks: seeds, loading: false });
      });

    return () => controller.abort();
  }, [cacheKey, chart, reloadToken]);

  const refreshChart = () => {
    setChartState((prev) => ({ ...prev, loading: true }));
    setReloadToken((t) => t + 1);
  };

  const ready = !loading && tracks.length > 0;
  // One fixed rank-column width for the whole list so titles stay perfectly aligned (1 … 100).
  const rankColumnClass = tracks.length >= 100 ? 'w-9 sm:w-10' : 'w-7 sm:w-8';
  // The "Top N" number in the title always matches how many numbered rows are shown.
  const displayTitle = ready
    ? resolveChartTitle(chart.title, chart.size, tracks.length)
    : chart.title;

  const isChartPlaying = useMemo(() => {
    if (!currentTrack || !isPlaying) return false;
    return tracks.some((t) => t.videoId === currentTrack.videoId);
  }, [currentTrack, isPlaying, tracks]);

  const handlePlayAll = () => {
    if (tracks.length === 0) return;
    if (isChartPlaying) {
      togglePlayPause();
    } else {
      playQueue(tracks, 0, false);
    }
  };

  const handleShuffleAll = () => {
    if (tracks.length === 0) return;
    playQueue(tracks, 0, true);
  };

  const handleSaveChartAsPlaylist = () => {
    if (tracks.length === 0) return;
    if (savedPlaylistId) {
      onNavigate({ view: 'user-playlist', playlistId: savedPlaylistId });
      return;
    }
    const created = createPlaylist(displayTitle, chart.description, tracks);
    if (created) {
      setSavedPlaylistId(created.id);
      showToast(`"${displayTitle}" disimpan ke Perpustakaan`);
    }
  };

  const handleShareChart = async () => {
    const shareText = `${displayTitle} — ${chart.curator} di GemaMusic`;
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(
          `${shareText}\n${window.location.origin}`
        );
        showToast('Tautan tangga lagu disalin');
      } else {
        showToast(shareText);
      }
    } catch {
      showToast(shareText);
    }
  };

  const [c0, c1, c2, c3] = chart.palette;

  return (
    <div
      data-testid="chart-detail-view"
      className="-mx-4 -mt-5 sm:-mx-6 sm:-mt-7 md:-mx-8 lg:mx-0 lg:mt-0 lg:rounded-[32px] overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.55)] lg:border lg:border-white/[0.12] relative"
      style={{
        backgroundColor: c3,
      }}
    >
      {/* Full-Bleed Immersive Apple Music Mosaic / Atmospheric Hero Header */}
      <div className="relative overflow-hidden">
        {/* Background Visual Layer */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none"
        >
          {chart.kind === 'top100' ? (
            <div className="w-full h-[380px] sm:h-[420px] grid grid-cols-4 grid-rows-4">
              {HERO_MOSAIC_TILES.map((tile, i) => {
                const bg =
                  tile.col === 0
                    ? c0
                    : tile.col === 1
                      ? c1
                      : tile.col === 2
                        ? c2
                        : c3;
                return (
                  <div
                    key={i}
                    className="relative"
                    style={{ backgroundColor: bg, opacity: tile.opacity }}
                  >
                    <div
                      className="absolute inset-0"
                      style={{ backgroundColor: tile.tint }}
                    />
                  </div>
                );
              })}
            </div>
          ) : chart.kind === 'city' ? (
            <div
              className="w-full h-[380px] sm:h-[420px] relative flex items-end"
              style={{
                background: `linear-gradient(155deg, ${c0} 0%, ${c1} 45%, ${c2} 76%, ${c3} 100%)`,
              }}
            >
              <div className="w-full h-[48%] flex items-end justify-between gap-1.5 px-6 opacity-30">
                {[42, 76, 52, 92, 66, 84, 48, 96, 62, 74, 56, 88].map(
                  (h, i) => (
                    <span
                      key={i}
                      style={{ height: `${h}%` }}
                      className="flex-1 rounded-t-sm bg-black/65"
                    />
                  )
                )}
              </div>
            </div>
          ) : (
            <div
              className="w-full h-[380px] sm:h-[420px]"
              style={{
                background: `radial-gradient(circle at 25% 18%, ${c0}, ${c1} 48%, ${c3} 100%)`,
              }}
            />
          )}

          {/* Smooth Apple Music vertical dissolve into deep chart color body */}
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(180deg, rgba(0,0,0,0.14) 0%, rgba(0,0,0,0.06) 28%, ${c3}D9 64%, ${c3} 86%, ${c3} 100%)`,
            }}
          />
        </div>

        {/* Floating Glass Top Navigation Bar (Back / Share / More) */}
        <div className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-5">
          <button
            type="button"
            onClick={onBack}
            aria-label="Kembali ke beranda"
            className="w-10 h-10 rounded-full bg-black/32 hover:bg-black/48 backdrop-blur-md border border-white/18 flex items-center justify-center text-white shadow-lg transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <div className="relative flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => void handleShareChart()}
              aria-label={`Bagikan ${displayTitle}`}
              className="w-10 h-10 rounded-full bg-black/32 hover:bg-black/48 backdrop-blur-md border border-white/18 flex items-center justify-center text-white shadow-lg transition-colors cursor-pointer"
            >
              <Share2 className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-label="Opsi tangga lagu"
              aria-expanded={moreOpen}
              className="w-10 h-10 rounded-full bg-black/32 hover:bg-black/48 backdrop-blur-md border border-white/18 flex items-center justify-center text-white shadow-lg transition-colors cursor-pointer"
            >
              <MoreVertical className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>

            {moreOpen && (
              <div className="absolute right-0 top-12 w-52 rounded-2xl glass-chrome p-1.5 z-30 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    handleSaveChartAsPlaylist();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:bg-white/[0.12] transition-colors cursor-pointer text-left"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Simpan ke Perpustakaan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    refreshChart();
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold text-white hover:bg-white/[0.12] transition-colors cursor-pointer text-left"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Segarkan Daftar Lagu</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Centered Editorial Title, Subtitle, & 3-Button Apple Music Transport Row */}
        <div className="relative z-10 px-5 sm:px-8 pt-28 sm:pt-32 lg:pt-28 pb-6 flex flex-col items-center text-center">
          <h1 className="text-[26px] sm:text-3xl lg:text-4xl font-extrabold text-white tracking-[-0.03em] leading-tight drop-shadow-[0_2px_14px_rgba(0,0,0,0.35)]">
            {displayTitle}
          </h1>
          <p className="mt-1 text-base sm:text-lg font-semibold text-white/90">
            {chart.curator}
          </p>
          <p
            data-testid="chart-count-line"
            className="mt-1 text-xs font-medium text-white/68 tabular-nums"
          >
            {ready ? `${tracks.length} lagu · ` : ''}
            {chart.updatedLabel}
          </p>

          {/* Iconic 3-button row: [Shuffle]  [▶ Putar]  [+] */}
          <div className="mt-5 flex items-center justify-center gap-3.5 sm:gap-4">
            <button
              type="button"
              onClick={handleShuffleAll}
              disabled={tracks.length === 0}
              aria-label={`Acak ${displayTitle}`}
              title="Acak"
              className="w-12 h-12 rounded-full bg-white/[0.18] hover:bg-white/[0.26] active:scale-95 backdrop-blur-md border border-white/[0.22] flex items-center justify-center text-white transition-all cursor-pointer disabled:opacity-45"
            >
              <Shuffle className="w-5 h-5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={handlePlayAll}
              disabled={tracks.length === 0}
              data-testid="chart-play-all"
              style={{ color: chart.playButtonTextColor }}
              className="min-w-[168px] sm:min-w-[196px] h-12 px-7 rounded-full bg-white hover:bg-white/95 active:scale-[0.97] shadow-[0_14px_34px_rgba(0,0,0,0.3)] inline-flex items-center justify-center gap-2 text-[15px] font-extrabold tracking-tight transition-all cursor-pointer disabled:opacity-50"
            >
              {isChartPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Jeda</span>
                </>
              ) : (
                <>
                  <Play
                    className="w-4 h-4 fill-current translate-x-[1px]"
                    aria-hidden="true"
                  />
                  <span>Putar</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleSaveChartAsPlaylist}
              disabled={tracks.length === 0}
              aria-label={
                savedPlaylistId
                  ? `Buka playlist ${displayTitle}`
                  : `Simpan ${displayTitle} ke perpustakaan`
              }
              title={savedPlaylistId ? 'Tersimpan' : 'Simpan ke Perpustakaan'}
              className="w-12 h-12 rounded-full bg-white/[0.18] hover:bg-white/[0.26] active:scale-95 backdrop-blur-md border border-white/[0.22] flex items-center justify-center text-white transition-all cursor-pointer disabled:opacity-45"
            >
              {savedPlaylistId ? (
                <Check className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Plus className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Editorial description with expandable LAINNYA toggle */}
          <div className="mt-6 w-full max-w-2xl text-left sm:text-center">
            <p className="text-[13.5px] sm:text-sm text-white/86 leading-relaxed">
              {descExpanded
                ? chart.description
                : chart.description.length > 96
                  ? `${chart.description.slice(0, 96).trimEnd()}... `
                  : chart.description}
              {chart.description.length > 96 && (
                <button
                  type="button"
                  onClick={() => setDescExpanded((v) => !v)}
                  className="ml-1 font-extrabold tracking-wide text-white hover:underline uppercase text-xs cursor-pointer"
                >
                  {descExpanded ? 'TUTUP' : 'LAINNYA'}
                </button>
              )}
            </p>
          </div>
        </div>
      </div>

      {/* Continuous Deep Chart-Colored Numbered Track List (1, 2, 3, 4...) */}
      <div
        className="relative z-10 px-4 sm:px-6 lg:px-8 pb-10"
        style={{
          background: `linear-gradient(180deg, ${c3} 0%, rgba(11,11,14,0.88) 100%)`,
        }}
      >
        {loading && tracks.length === 0 ? (
          <div className="divide-y divide-white/[0.1] animate-pulse" aria-busy="true">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="flex items-center gap-3.5 py-3">
                <div className="w-12 h-12 rounded-lg bg-white/[0.12] shrink-0" />
                <div className="w-5 h-4 rounded bg-white/[0.14]" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-44 rounded bg-white/[0.16]" />
                  <div className="h-3 w-28 rounded bg-white/[0.1]" />
                </div>
              </div>
            ))}
          </div>
        ) : tracks.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-white/75">
              Daftar lagu untuk tangga lagu ini belum tersedia saat ini.
            </p>
            <button
              type="button"
              onClick={refreshChart}
              className="px-5 py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              Coba Muat Ulang
            </button>
          </div>
        ) : (
          <ol>
            {tracks.map((track, idx) => {
              const rank = idx + 1;
              const active = currentTrack?.videoId === track.videoId;
              return (
                <li
                  key={`${track.videoId}-${idx}`}
                  data-testid="chart-ranked-row"
                  data-rank={rank}
                  className={`cv-row group relative flex items-center gap-3 sm:gap-3.5 py-2.5 sm:py-3 rounded-xl px-1.5 -mx-1.5 transition-colors after:pointer-events-none after:absolute after:bottom-0 after:left-[3.75rem] after:right-1.5 after:h-px after:bg-white/[0.1] last:after:hidden ${
                    active ? 'bg-white/[0.12]' : 'hover:bg-white/[0.07]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (active) {
                        togglePlayPause();
                      } else {
                        playTrack(track, tracks, idx);
                      }
                    }}
                    aria-label={
                      chart.numbered
                        ? `Peringkat ${rank}: Putar ${track.title} oleh ${track.artist}`
                        : `Putar ${track.title} oleh ${track.artist}`
                    }
                    className="flex items-center gap-3 sm:gap-3.5 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 rounded-lg"
                  >
                    {/* 48px Rounded Album Artwork */}
                    <div className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] shrink-0 rounded-[10px] overflow-hidden shadow-md">
                      <ArtworkImage
                        src={track.thumbnail}
                        alt={track.title}
                        seed={track.videoId}
                        sizes="56px"
                        priority={idx < 3}
                        className="w-full h-full"
                        roundedClassName="rounded-[10px]"
                      />
                      <span
                        className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                          active
                            ? 'opacity-100'
                            : 'opacity-0 group-hover:opacity-100'
                        }`}
                      >
                        {active && isPlaying ? (
                          <Pause
                            className="w-4 h-4 text-white fill-current"
                            aria-hidden="true"
                          />
                        ) : (
                          <Play
                            className="w-4 h-4 text-white fill-current translate-x-[1px]"
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    </div>

                    {/* Bold Apple Music tabular rank number — matches the "Top N" title */}
                    {chart.numbered && (
                      <span
                        data-testid="chart-rank"
                        className={`${rankColumnClass} text-center text-[15px] sm:text-base font-extrabold tabular-nums shrink-0 ${
                          active ? 'text-white' : 'text-white/90'
                        }`}
                      >
                        {rank}
                      </span>
                    )}

                    {/* Track Title & Artist */}
                    <div className="min-w-0 flex-1">
                      <p className="text-[15px] sm:text-[15.5px] font-semibold text-white truncate leading-snug">
                        {track.title}
                      </p>
                      <p className="text-xs sm:text-[13px] text-white/68 truncate mt-0.5">
                        {track.artist}
                      </p>
                    </div>

                    {track.duration && (
                      <span className="hidden sm:inline-block text-xs font-mono tabular-nums text-white/55 shrink-0 pr-1">
                        {track.duration}
                      </span>
                    )}
                  </button>

                  {/* Right Vertical Three-Dot Action Menu */}
                  <button
                    type="button"
                    onClick={(e) => openTrackMenu(track, e.currentTarget)}
                    aria-label={`Opsi lainnya untuk ${track.title}`}
                    className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-white/65 hover:text-white hover:bg-white/[0.12] transition-colors shrink-0 cursor-pointer"
                  >
                    <MoreVertical className="w-4 h-4" aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
