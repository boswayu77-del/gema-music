'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Clock, Play, Search, X } from 'lucide-react';
import type { NavRoute, SearchResponse, Track } from '@/lib/types';
import { musicClientCache } from '@/lib/client-cache';
import { usePlayer } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';
import TrackRow from '../TrackRow';

interface SearchViewProps {
  initialQuery?: string;
  onNavigate: (route: NavRoute) => void;
}

const FILTER_TABS = [
  { id: 'all', label: 'Semua' },
  { id: 'songs', label: 'Lagu' },
  { id: 'albums', label: 'Album' },
  { id: 'artists', label: 'Artis' },
  { id: 'playlists', label: 'Playlist' },
] as const;

const DISCOVER_TILES = [
  { label: 'Pop Indonesia', query: 'Tulus Mahalini Lyodra', tone: 'from-[#7A1E2E] to-[#2B1018]' },
  { label: 'R&B Tengah Malam', query: 'Frank Ocean SZA Daniel Caesar', tone: 'from-[#2A2859] to-[#131329]' },
  { label: 'Indie & Folk', query: 'Nadin Amizah Fourtwnty Hindia', tone: 'from-[#1F4A44] to-[#102422]' },
  { label: 'Global Hits', query: 'The Weeknd Billie Eilish Bruno Mars', tone: 'from-[#6B3A1F] to-[#26160E]' },
  { label: 'J-Pop & Anime', query: 'YOASOBI Fujii Kaze Kenshi Yonezu', tone: 'from-[#4B2354] to-[#1C1124]' },
  { label: 'Akustik & Santai', query: 'John Mayer Acoustic Chill', tone: 'from-[#243B55] to-[#101A26]' },
];

export default function SearchView({
  initialQuery = '',
  onNavigate,
}: SearchViewProps) {
  const {
    playTrack,
    recentSearches,
    recordSearch,
    clearRecentSearches,
    removeRecentSearch,
  } = usePlayer();

  const [query, setQuery] = useState(initialQuery);
  const [submittedQuery, setSubmittedQuery] = useState(initialQuery);
  const [filter, setFilter] = useState<(typeof FILTER_TABS)[number]['id']>('all');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [suggestionsOpen, setSuggestionsOpen] = useState(false);
  const [activeSuggestionIdx, setActiveSuggestionIdx] = useState(-1);
  const [searchState, setSearchState] = useState<{
    key: string;
    results: SearchResponse | null;
    error: string | null;
  }>({ key: '', results: null, error: null });
  const inputRef = useRef<HTMLInputElement | null>(null);

  const searchKey = submittedQuery.trim()
    ? `${submittedQuery.trim()}::${filter}`
    : '';
  const cacheKey = searchKey ? `search:${searchKey}` : '';
  const cachedResults = cacheKey
    ? musicClientCache.get<SearchResponse>(cacheKey)
    : null;

  // Debounced live search autocomplete suggestions via /api/music/suggestions
  useEffect(() => {
    const clean = query.trim();
    if (!suggestionsOpen || clean.length < 2) return;

    const sugCacheKey = `suggest:${clean.toLowerCase()}`;
    const cachedSug = musicClientCache.get<string[]>(sugCacheKey);
    if (cachedSug) {
      const t = setTimeout(() => {
        setSuggestions(cachedSug);
      }, 0);
      return () => clearTimeout(t);
    }

    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/music/suggestions?q=${encodeURIComponent(clean)}`, {
        signal: controller.signal,
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { suggestions?: string[] } | null) => {
          if (controller.signal.aborted) return;
          const list = Array.isArray(data?.suggestions) ? data.suggestions : [];
          musicClientCache.set(sugCacheKey, list);
          setSuggestions(list);
          setActiveSuggestionIdx(-1);
        })
        .catch(() => {});
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, suggestionsOpen]);

  useEffect(() => {
    const clean = submittedQuery.trim();
    if (!clean || !cacheKey) return;
    if (musicClientCache.get<SearchResponse>(cacheKey)) return;

    const controller = new AbortController();
    fetch(
      `/api/music/search?q=${encodeURIComponent(clean)}&filter=${encodeURIComponent(filter)}`,
      { signal: controller.signal }
    )
      .then((res) => {
        if (!res.ok) throw new Error('Pencarian gagal dimuat.');
        return res.json();
      })
      .then((data: SearchResponse) => {
        if (controller.signal.aborted) return;
        musicClientCache.set(cacheKey, data);
        setSearchState({ key: searchKey, results: data, error: null });
        recordSearch(clean);
      })
      .catch((err) => {
        if ((err as Error)?.name !== 'AbortError') {
          setSearchState({
            key: searchKey,
            results: null,
            error: 'Tidak dapat mengambil hasil pencarian saat ini. Coba lagi.',
          });
        }
      });

    return () => controller.abort();
  }, [submittedQuery, filter, searchKey, cacheKey, recordSearch]);

  const loading = Boolean(searchKey) && !cachedResults && searchState.key !== searchKey;
  const results = cachedResults ?? (searchKey && !loading ? searchState.results : null);
  const error = validationError || (searchKey && !loading && !cachedResults ? searchState.error : null);

  const visibleSuggestions =
    suggestionsOpen && query.trim().length >= 2 ? suggestions : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const chosen =
      activeSuggestionIdx >= 0 && visibleSuggestions[activeSuggestionIdx]
        ? visibleSuggestions[activeSuggestionIdx]
        : query;
    const clean = chosen.trim();
    if (!clean) {
      setValidationError('Masukkan judul lagu, artis, atau album terlebih dahulu.');
      return;
    }
    setQuery(clean);
    setSuggestionsOpen(false);
    setActiveSuggestionIdx(-1);
    setValidationError(null);
    setSubmittedQuery(clean);
    recordSearch(clean);
  };

  const triggerQuickQuery = (term: string) => {
    setQuery(term);
    setSubmittedQuery(term);
    setSuggestionsOpen(false);
    setActiveSuggestionIdx(-1);
    setValidationError(null);
    recordSearch(term);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (visibleSuggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev < visibleSuggestions.length - 1 ? prev + 1 : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveSuggestionIdx((prev) =>
        prev > 0 ? prev - 1 : visibleSuggestions.length - 1
      );
    } else if (e.key === 'Escape') {
      setSuggestionsOpen(false);
      setActiveSuggestionIdx(-1);
    }
  };

  const hasAnyResult = Boolean(
    results &&
      (results.topResult ||
        results.songs.length > 0 ||
        results.albums.length > 0 ||
        results.artists.length > 0 ||
        results.playlists.length > 0)
  );

  return (
    <div className="space-y-8">
      <header className="space-y-5">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          Cari
        </h1>

        <form onSubmit={handleSubmit} className="relative max-w-2xl">
          <label htmlFor="gema-search-input" className="sr-only">
            Cari lagu, artis, album, atau lirik
          </label>
          <Search
            className="w-5 h-5 text-white/50 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none z-10"
            aria-hidden="true"
          />
          <input
            id="gema-search-input"
            ref={inputRef}
            type="search"
            autoComplete="off"
            value={query}
            onFocus={() => setSuggestionsOpen(true)}
            onBlur={() => setTimeout(() => setSuggestionsOpen(false), 160)}
            onKeyDown={handleInputKeyDown}
            onChange={(e) => {
              const val = e.target.value;
              setQuery(val);
              setSuggestionsOpen(true);
              setActiveSuggestionIdx(-1);
              if (val.trim().length < 2) setSuggestions([]);
              if (validationError) setValidationError(null);
            }}
            placeholder="Artis, lagu, album, atau potongan lirik..."
            className="w-full h-13 pl-12 pr-24 rounded-2xl bg-white/[0.08] hover:bg-white/[0.1] focus:bg-white/[0.12] border border-white/[0.1] focus:border-white/[0.24] text-sm sm:text-base text-white placeholder:text-white/40 focus:outline-none transition-colors"
          />
          <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setSubmittedQuery('');
                  setSuggestions([]);
                  setSuggestionsOpen(false);
                  setValidationError(null);
                  inputRef.current?.focus();
                }}
                aria-label="Hapus kata kunci pencarian"
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-white/55 hover:text-white hover:bg-white/[0.1] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              Cari
            </button>
          </div>

          {/* Live Autocomplete Suggestions Dropdown */}
          {visibleSuggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Saran pencarian langsung"
              data-testid="search-suggestions"
              className="absolute left-0 right-0 top-[calc(100%+8px)] z-30 rounded-2xl bg-[#1A1A22]/96 backdrop-blur-lg transform-gpu border border-white/[0.13] shadow-[0_20px_54px_rgba(0,0,0,0.7)] p-1.5 space-y-0.5 overflow-hidden"
            >
              {visibleSuggestions.map((sug, idx) => (
                <li key={sug} role="option" aria-selected={idx === activeSuggestionIdx}>
                  <button
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      triggerQuickQuery(sug);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-colors cursor-pointer ${
                      idx === activeSuggestionIdx
                        ? 'bg-white/[0.14] text-white'
                        : 'text-white/85 hover:bg-white/[0.08] hover:text-white'
                    }`}
                  >
                    <Search
                      className="w-3.5 h-3.5 text-white/40 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{sug}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </form>

        {error && (
          <p role="alert" className="text-xs text-rose-300">
            {error}
          </p>
        )}

        {/* Filter tabs once searching */}
        {submittedQuery && (
          <div
            role="tablist"
            aria-label="Filter tipe hasil pencarian"
            className="flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          >
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={active}
                  onClick={() => setFilter(tab.id)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white text-[#0B0B0E]'
                      : 'bg-white/[0.06] text-white/75 hover:bg-white/[0.12] hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      {/* Pre-search discovery & recent searches */}
      {!submittedQuery && (
        <div className="space-y-10">
          {recentSearches.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-white">
                  Pencarian Terakhir
                </h2>
                <button
                  type="button"
                  onClick={clearRecentSearches}
                  className="text-xs font-semibold text-[#FA243C] hover:text-[#FF5568] cursor-pointer"
                >
                  Hapus Semua
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {recentSearches.map((term) => (
                  <div
                    key={term}
                    className="inline-flex items-center rounded-xl bg-white/[0.06] border border-white/[0.08] overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => triggerQuickQuery(term)}
                      className="flex items-center gap-2 pl-3.5 pr-2 py-2 text-xs font-medium text-white/85 hover:text-white cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-white/45" aria-hidden="true" />
                      <span>{term}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeRecentSearch(term)}
                      aria-label={`Hapus riwayat ${term}`}
                      className="px-2 py-2 text-white/40 hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="space-y-4">
            <h2 className="text-xl font-bold text-white tracking-tight">
              Telusuri Kategori
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {DISCOVER_TILES.map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => triggerQuickQuery(tile.query)}
                  className={`relative h-28 sm:h-32 rounded-2xl bg-gradient-to-br ${tile.tone} border border-white/[0.08] p-5 flex items-end text-left hover:scale-[1.015] active:scale-[0.99] transition-transform cursor-pointer`}
                >
                  <span className="text-base sm:text-lg font-bold text-white tracking-tight">
                    {tile.label}
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* Loading skeleton */}
      {loading && (
        <div className="space-y-4 animate-pulse">
          <div className="h-36 rounded-2xl bg-white/[0.06]" />
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="h-14 rounded-xl bg-white/[0.05]" />
          ))}
        </div>
      )}

      {/* Results */}
      {!loading && results && !hasAnyResult && (
        <div className="py-16 text-center space-y-2">
          <h2 className="text-lg font-semibold text-white">
            Tidak ditemukan hasil untuk &ldquo;{results.query}&rdquo;
          </h2>
          <p className="text-sm text-white/55">
            Coba periksa ejaan atau gunakan nama artis yang lebih spesifik.
          </p>
        </div>
      )}

      {!loading && results && hasAnyResult && (
        <div className="space-y-10">
          {/* Top Result Spotlight */}
          {results.topResult && filter === 'all' && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Hasil Teratas
              </h2>
              <div className="rounded-2xl bg-gradient-to-br from-white/[0.075] to-white/[0.035] border border-white/[0.09] p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-5 max-w-2xl">
                <div className="flex items-center gap-4 min-w-0">
                  <ArtworkImage
                    src={results.topResult.thumbnail}
                    alt={results.topResult.title}
                    seed={results.topResult.title}
                    sizes="96px"
                    className="w-20 h-20 shrink-0"
                    roundedClassName={
                      results.topResult.type.toLowerCase().includes('artist')
                        ? 'rounded-full'
                        : 'rounded-xl'
                    }
                  />
                  <div className="min-w-0">
                    <p className="text-lg sm:text-xl font-bold text-white truncate">
                      {results.topResult.title}
                    </p>
                    <p className="text-xs sm:text-sm text-white/60 truncate mt-1">
                      {results.topResult.subtitle}
                    </p>
                  </div>
                </div>

                {results.topResult.videoId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const topTrack: Track = {
                        videoId: results.topResult!.videoId!,
                        title: results.topResult!.title,
                        artist: results.topResult!.subtitle,
                        thumbnail: results.topResult!.thumbnail,
                      };
                      playTrack(topTrack, [topTrack, ...results.songs]);
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    Putar
                  </button>
                ) : results.topResult.browseId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const bId = results.topResult!.browseId!;
                      if (bId.startsWith('UC')) {
                        onNavigate({
                          view: 'artist',
                          browseId: bId,
                          title: results.topResult!.title,
                        });
                      } else if (bId.startsWith('VL')) {
                        onNavigate({
                          view: 'playlist',
                          browseId: bId,
                          title: results.topResult!.title,
                        });
                      } else {
                        onNavigate({
                          view: 'album',
                          browseId: bId,
                          title: results.topResult!.title,
                        });
                      }
                    }}
                    className="px-5 py-2.5 rounded-xl bg-white/[0.12] hover:bg-white/[0.2] text-sm font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Buka Detail
                  </button>
                ) : null}
              </div>
            </section>
          )}

          {/* Songs */}
          {results.songs.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Lagu
              </h2>
              <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-1">
                {results.songs.map((track, idx) => (
                  <TrackRow
                    key={`${track.videoId}-${idx}`}
                    track={track}
                    index={idx}
                    queueContext={results.songs}
                    onArtistClick={(id, name) =>
                      onNavigate({ view: 'artist', browseId: id, title: name })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {/* Albums */}
          {results.albums.length > 0 && (
            <section className="space-y-4 cv-auto">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Album
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5">
                {results.albums.map((album, idx) => (
                  <button
                    key={`${album.browseId || album.title}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (album.browseId) {
                        onNavigate({
                          view: 'album',
                          browseId: album.browseId,
                          title: album.title,
                        });
                      }
                    }}
                    className="group text-left space-y-2.5 cursor-pointer"
                  >
                    <ArtworkImage
                      src={album.thumbnail}
                      alt={album.title}
                      seed={album.title}
                      sizes="210px"
                      className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.03]"
                      roundedClassName="rounded-2xl"
                    />
                    <div>
                      <p className="text-sm font-semibold text-white truncate">
                        {album.title}
                      </p>
                      {album.subtitle && (
                        <p className="text-xs text-white/50 truncate mt-0.5">
                          {album.subtitle}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Artists */}
          {results.artists.length > 0 && (
            <section className="space-y-4 cv-auto">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Artis
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-5">
                {results.artists.map((artist, idx) => (
                  <button
                    key={`${artist.browseId || artist.title}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (artist.browseId) {
                        onNavigate({
                          view: 'artist',
                          browseId: artist.browseId,
                          title: artist.title,
                        });
                      }
                    }}
                    className="group flex flex-col items-center text-center space-y-3 cursor-pointer"
                  >
                    <ArtworkImage
                      src={artist.thumbnail}
                      alt={artist.title}
                      seed={artist.title}
                      sizes="140px"
                      className="w-28 aspect-square transition-transform duration-300 group-hover:scale-[1.05]"
                      roundedClassName="rounded-full"
                    />
                    <div className="w-full">
                      <p className="text-sm font-semibold text-white truncate">
                        {artist.title}
                      </p>
                      <p className="text-xs text-white/45 truncate mt-0.5">
                        Artis
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Playlists */}
          {results.playlists.length > 0 && (
            <section className="space-y-4 cv-auto">
              <h2 className="text-lg font-bold text-white tracking-tight">
                Playlist
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5">
                {results.playlists.map((pl, idx) => (
                  <button
                    key={`${pl.browseId || pl.title}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (pl.browseId) {
                        onNavigate({
                          view: 'playlist',
                          browseId: pl.browseId,
                          title: pl.title,
                        });
                      }
                    }}
                    className="group text-left space-y-2.5 cursor-pointer"
                  >
                    <ArtworkImage
                      src={pl.thumbnail}
                      alt={pl.title}
                      seed={pl.title}
                      sizes="210px"
                      className="aspect-square w-full transition-transform duration-300 group-hover:scale-[1.03]"
                      roundedClassName="rounded-2xl"
                    />
                    <div>
                      <p className="text-sm font-semibold text-white truncate">
                        {pl.title}
                      </p>
                      {pl.subtitle && (
                        <p className="text-xs text-white/50 truncate mt-0.5">
                          {pl.subtitle}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
