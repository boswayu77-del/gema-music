'use client';

import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import type { BrowseCard, HomeFeedData, NavRoute, Track } from '@/lib/types';
import { musicClientCache } from '@/lib/client-cache';
import { usePlayer } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';
import TrackRow from '../TrackRow';

interface ExploreViewProps {
  homeData: HomeFeedData | null;
  onNavigate: (route: NavRoute) => void;
}

const MOOD_TABS = [
  { id: 'pop-indo', label: 'Pop Indonesia', query: 'Pop Indonesia Terbaru Hits' },
  { id: 'chill', label: 'Chill & Lo-Fi', query: 'Chill Lofi Late Night' },
  { id: 'rnb', label: 'R&B & Soul', query: 'R&B Soul Smooth Hits' },
  { id: 'indie', label: 'Indie & Alternatif', query: 'Indie Indonesia Hindia Reality Club' },
  { id: 'global', label: 'Top Global', query: 'Global Top Hits 2025' },
  { id: 'acoustic', label: 'Akustik Santai', query: 'Acoustic Coffeehouse Chill' },
];

export default function ExploreView({ homeData, onNavigate }: ExploreViewProps) {
  const { playTrack, playQueue } = usePlayer();
  const [activeMood, setActiveMood] = useState(MOOD_TABS[0].id);
  const [moodResult, setMoodResult] = useState<{
    moodId: string;
    tracks: Track[];
  }>({ moodId: '', tracks: [] });

  const cacheKey = `explore:${activeMood}`;
  const cachedTracks = musicClientCache.get<Track[]>(cacheKey);

  useEffect(() => {
    if (musicClientCache.get<Track[]>(cacheKey)) return;

    const selected = MOOD_TABS.find((m) => m.id === activeMood) || MOOD_TABS[0];
    const controller = new AbortController();

    fetch(
      `/api/music/search?q=${encodeURIComponent(selected.query)}&filter=songs`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (controller.signal.aborted) return;
        const tracks = Array.isArray(data?.songs)
          ? (data.songs.slice(0, 12) as Track[])
          : [];
        if (tracks.length > 0) {
          musicClientCache.set(cacheKey, tracks);
        }
        setMoodResult({
          moodId: activeMood,
          tracks,
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setMoodResult({ moodId: activeMood, tracks: [] });
        }
      });

    return () => controller.abort();
  }, [activeMood, cacheKey]);

  const resolvedTracks =
    cachedTracks ?? (moodResult.moodId === activeMood ? moodResult.tracks : null);
  const loadingMood = resolvedTracks === null;
  const moodTracks = resolvedTracks ?? [];

  const handleCardOpen = (item: BrowseCard) => {
    if (item.videoId && (!item.browseId || item.type === 'song')) {
      playTrack({
        videoId: item.videoId,
        title: item.title,
        artist: item.subtitle || 'GemaMusic',
        thumbnail: item.thumbnail,
      });
      return;
    }
    if (item.browseId) {
      if (item.browseId.startsWith('UC') || item.type === 'artist') {
        onNavigate({ view: 'artist', browseId: item.browseId, title: item.title });
      } else if (item.browseId.startsWith('VL') || item.type === 'playlist') {
        onNavigate({ view: 'playlist', browseId: item.browseId, title: item.title });
      } else {
        onNavigate({ view: 'album', browseId: item.browseId, title: item.title });
      }
    }
  };

  return (
    <div className="space-y-12">
      <header className="space-y-5">
        <div>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
            Jelajahi
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-white/55">
            Temukan suasana, tangga lagu terbaru, dan koleksi pilihan langsung dari katalog musik.
          </p>
        </div>

        {/* Interactive Mood / Genre Filter Controls */}
        <div
          role="tablist"
          aria-label="Filter suasana musik"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {MOOD_TABS.map((tab) => {
            const active = activeMood === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setActiveMood(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0B0B0E]'
                    : 'bg-white/[0.06] text-white/75 hover:bg-white/[0.12] hover:text-white border border-white/[0.07]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Filtered Mood Tracks */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-xl font-bold text-white tracking-tight">
            {MOOD_TABS.find((m) => m.id === activeMood)?.label}
          </h2>
          {moodTracks.length > 0 && (
            <button
              type="button"
              onClick={() => playQueue(moodTracks, 0)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              Putar Semua
            </button>
          )}
        </div>

        {loadingMood ? (
          <div className="space-y-2 animate-pulse">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        ) : moodTracks.length > 0 ? (
          <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 grid grid-cols-1 lg:grid-cols-2 gap-x-4 gap-y-1">
            {moodTracks.map((track, idx) => (
              <TrackRow
                key={track.videoId}
                track={track}
                index={idx}
                showIndex
                queueContext={moodTracks}
                onArtistClick={(id, name) =>
                  onNavigate({ view: 'artist', browseId: id, title: name })
                }
              />
            ))}
          </div>
        ) : (
          <p className="text-sm text-white/55 py-8 text-center">
            Belum ada hasil untuk kategori ini saat ini.
          </p>
        )}
      </section>

      {/* Top Artists Chart */}
      {homeData && homeData.topArtists.length > 0 && (
        <section className="space-y-4 cv-auto">
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            Tangga Artis Teratas
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {homeData.topArtists.slice(0, 9).map((artist) => (
              <button
                key={`${artist.rank}-${artist.name}`}
                type="button"
                onClick={() => {
                  if (artist.browseId) {
                    onNavigate({
                      view: 'artist',
                      browseId: artist.browseId,
                      title: artist.name,
                    });
                  } else {
                    onNavigate({ view: 'search', initialQuery: artist.name });
                  }
                }}
                className="flex items-center gap-4 p-3 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.06] transition-colors text-left cursor-pointer"
              >
                <span className="w-7 text-center text-base font-bold font-mono tabular-nums text-white/40 shrink-0">
                  {String(artist.rank).padStart(2, '0')}
                </span>
                <ArtworkImage
                  src={artist.thumbnail}
                  alt={artist.name}
                  seed={artist.name}
                  sizes="56px"
                  className="w-12 h-12 shrink-0"
                  roundedClassName="rounded-full"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white truncate">
                    {artist.name}
                  </p>
                  {artist.subscribers && (
                    <p className="text-xs text-white/50 truncate mt-0.5">
                      {artist.subscribers}
                    </p>
                  )}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Additional Explore Categories */}
      {homeData &&
        homeData.exploreCategories.map((cat) => (
          <section key={cat.title} className="space-y-4 cv-auto">
            <h2 className="text-xl font-bold text-white tracking-tight">
              {cat.title}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5">
              {cat.items.slice(0, 6).map((item, idx) => (
                <button
                  key={`${item.title}-${idx}`}
                  type="button"
                  onClick={() => handleCardOpen(item)}
                  className="group text-left space-y-2.5 cursor-pointer"
                >
                  <ArtworkImage
                    src={item.thumbnail}
                    alt={item.title}
                    seed={item.title}
                    sizes="220px"
                    className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    roundedClassName="rounded-2xl"
                  />
                  <div>
                    <p className="text-sm font-semibold text-white truncate">
                      {item.title}
                    </p>
                    {item.subtitle && (
                      <p className="text-xs text-white/50 truncate mt-0.5">
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </section>
        ))}
    </div>
  );
}
