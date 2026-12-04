'use client';

import React, { useCallback, useMemo } from 'react';
import { BarChart3, ChevronRight, RefreshCw, Search } from 'lucide-react';
import type { BrowseCard, HomeFeedData, NavRoute, Track } from '@/lib/types';
import {
  buildEditorialHeroCards,
  chunkTracksIntoColumns,
  CITY_TOP_25_CHARTS,
  CURATED_PLAYLIST_SHELF,
  DAILY_TOP_100_CHARTS,
  EXPLORE_MORE_LINKS,
  type ChartCardMeta,
  type CuratedPlaylistMeta,
  type EditorialHeroCard,
} from '@/lib/home-sections';
import { usePlayer } from '../PlayerContext';
import {
  ArtistCircleCard,
  BrowseCoverCard,
  CityChartCard,
  CuratedPlaylistCard,
  EditorialHeroCardView,
  FourRowTrackColumn,
  HorizontalShelf,
  MosaicChartCard,
  TrackCoverCard,
} from '../AppleHomeCards';

interface HomeViewProps {
  data: HomeFeedData | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (route: NavRoute) => void;
}

/** Unique tracks (by videoId) from several lists, preserving order. */
function uniqueTracks(lists: Track[][], limit: number): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const list of lists) {
    for (const t of list) {
      if (t?.videoId && !seen.has(t.videoId)) {
        seen.add(t.videoId);
        out.push(t);
      }
    }
  }
  return out.slice(0, limit);
}

const headerButton =
  'press min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/80 hover:text-white transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35';

function HomeView({ data, loading, onRefresh, onNavigate }: HomeViewProps) {
  const {
    currentTrack,
    isPlaying,
    playTrack,
    startStation,
    togglePlayPause,
    openFullScreen,
    openTrackMenu,
  } = usePlayer();

  const currentTrackId = currentTrack?.videoId || null;

  const heroCards = useMemo(() => buildEditorialHeroCards(data), [data]);

  const bestNewTracks = useMemo(
    () => (data ? uniqueTracks([data.quickPicks, data.trendingTracks], 12) : []),
    [data]
  );
  const bestNewColumns = useMemo(
    () => chunkTracksIntoColumns(bestNewTracks, 4),
    [bestNewTracks]
  );

  const viralIndoTracks = useMemo(
    () => (data ? uniqueTracks([data.indonesianHits, data.quickPicks], 12) : []),
    [data]
  );
  const viralIndoColumns = useMemo(
    () => chunkTracksIntoColumns(viralIndoTracks, 4),
    [viralIndoTracks]
  );

  /* ---- stable handlers (keeps memoized cards from re-rendering while scrolling) ---- */

  const handleCardOpen = useCallback(
    (item: BrowseCard) => {
      if (
        item.videoId &&
        (!item.browseId || item.type === 'song' || item.type === 'video')
      ) {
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
    },
    [playTrack, onNavigate]
  );

  const handleOpenChart = useCallback(
    (chart: ChartCardMeta) => onNavigate({ view: 'chart', chartId: chart.id }),
    [onNavigate]
  );

  const handleOpenCuratedPlaylist = useCallback(
    (item: CuratedPlaylistMeta) => onNavigate({ view: 'chart', chartId: item.id }),
    [onNavigate]
  );

  const handleHeroPlay = useCallback(
    (card: EditorialHeroCard) => {
      if (currentTrackId === card.track.videoId) {
        togglePlayPause();
        return;
      }
      playTrack(card.track, bestNewTracks.length > 0 ? bestNewTracks : [card.track]);
    },
    [currentTrackId, togglePlayPause, playTrack, bestNewTracks]
  );

  const handleHeroLyrics = useCallback(
    (card: EditorialHeroCard) => {
      if (currentTrackId !== card.track.videoId) {
        playTrack(card.track, bestNewTracks.length > 0 ? bestNewTracks : [card.track]);
      }
      openFullScreen('lyrics');
    },
    [currentTrackId, playTrack, bestNewTracks, openFullScreen]
  );

  const handleHeroRadio = useCallback(
    (card: EditorialHeroCard) => {
      void startStation(card.track);
    },
    [startStation]
  );

  /** Only the column that contains the current song re-renders on play/pause. */
  const columnActiveId = (col: Track[]) =>
    currentTrackId && col.some((t) => t.videoId === currentTrackId)
      ? currentTrackId
      : null;

  const renderTrackCards = (tracks: Track[], prefix: string, limit = 10) =>
    tracks.slice(0, limit).map((track, idx) => {
      const active = currentTrackId === track.videoId;
      return (
        <TrackCoverCard
          key={`${prefix}-${track.videoId}`}
          track={track}
          queue={tracks}
          index={idx}
          active={active}
          playing={active && isPlaying}
          onPlay={playTrack}
          onTogglePlayPause={togglePlayPause}
        />
      );
    });

  const renderBrowseCards = (items: BrowseCard[], prefix: string, limit = 10) =>
    items.slice(0, limit).map((item, idx) => (
      <BrowseCoverCard
        key={`${prefix}-${item.browseId || item.videoId || item.title}-${idx}`}
        item={item}
        onOpen={handleCardOpen}
      />
    ));

  /* ---- loading skeleton (matches the real layout so nothing jumps) ---- */

  if (loading && !data) {
    return (
      <div className="space-y-9 animate-pulse" aria-busy="true">
        <div className="flex items-center justify-between">
          <div className="h-10 w-40 rounded-xl bg-white/[0.08]" />
          <div className="h-10 w-24 rounded-full bg-white/[0.07]" />
        </div>
        <div className="flex gap-4 overflow-hidden">
          <div className="w-[88vw] sm:w-[430px] shrink-0 space-y-2.5">
            <div className="h-3 w-24 rounded bg-white/[0.06]" />
            <div className="h-5 w-52 rounded bg-white/[0.08]" />
            <div className="aspect-[5/4] w-full rounded-[20px] bg-white/[0.07]" />
          </div>
          <div className="hidden sm:block w-[430px] shrink-0 aspect-[5/4] mt-[66px] rounded-[20px] bg-white/[0.05]" />
        </div>
        <div className="space-y-3">
          <div className="h-6 w-48 rounded-lg bg-white/[0.08]" />
          <div className="flex gap-4 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="w-[42vw] max-w-[200px] sm:w-[192px] shrink-0 space-y-2">
                <div className="aspect-square rounded-[14px] bg-white/[0.06]" />
                <div className="h-3 w-3/4 rounded bg-white/[0.07]" />
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const firstCategory = data?.exploreCategories?.[0] || null;
  const secondCategory = data?.exploreCategories?.[1] || null;
  const extraCategories = data?.exploreCategories?.slice(2) || [];

  return (
    <div className="space-y-9 sm:space-y-11" data-testid="apple-music-home">
      {/* Apple Music "large title" header */}
      <header className="rise-in [--i:0] flex items-end justify-between gap-4">
        <h1 className="text-[34px] sm:text-[42px] font-extrabold text-white tracking-[-0.045em] leading-none">
          Beranda
        </h1>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate({ view: 'search' })}
            aria-label="Cari musik"
            className="press hidden lg:inline-flex items-center gap-2 px-4 min-h-[40px] rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-[13px] font-semibold text-white/75 hover:text-white transition-colors cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-white/55" aria-hidden="true" />
            <span>Cari lagu, artis...</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate({ view: 'replay' })}
            aria-label="Buka statistik Replay"
            title="Replay Statistik"
            className={headerButton}
          >
            <BarChart3 className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Segarkan halaman beranda"
            title="Segarkan"
            className={headerButton}
          >
            <RefreshCw className="w-[18px] h-[18px]" aria-hidden="true" />
          </button>
        </div>
      </header>

      {/* 1. Editorial hero carousel */}
      {heroCards.length > 0 ? (
        <section
          aria-label="Sorotan pilihan utama"
          className="rise-in [--i:1] -mt-2 -mx-4 sm:-mx-6 md:-mx-8 lg:mx-0"
        >
          <div className="rail flex gap-4 sm:gap-5 overflow-x-auto no-scrollbar snap-x scroll-smooth px-4 sm:px-6 md:px-8 lg:px-0 scroll-px-4 sm:scroll-px-6 md:scroll-px-8 lg:scroll-px-0 pb-1">
            {heroCards.map((card, idx) => {
              const active = currentTrackId === card.track.videoId;
              return (
                <EditorialHeroCardView
                  key={card.id}
                  card={card}
                  playing={active && isPlaying}
                  priority={idx === 0}
                  onPlay={handleHeroPlay}
                  onLyrics={handleHeroLyrics}
                  onRadio={handleHeroRadio}
                />
              );
            })}
          </div>
        </section>
      ) : (
        <section className="rounded-3xl bg-white/[0.06] ring-1 ring-white/10 p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-white tracking-tight">
              Selamat datang di GemaMusic
            </h2>
            <p className="mt-1.5 text-sm text-white/60">
              Mulai cari lagu, artis, atau album favoritmu secara langsung tanpa login.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate({ view: 'search' })}
              className="press px-5 py-2.5 rounded-full bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              Cari Musik
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="press inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-sm font-semibold text-white transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Muat Ulang
            </button>
          </div>
        </section>
      )}

      {/* 2. Lagu Baru Terbaik — 4-row swipeable columns */}
      {bestNewColumns.length > 0 && (
        <HorizontalShelf
          id="best-new-songs-heading"
          title="Lagu Baru Terbaik"
          onHeaderClick={() => onNavigate({ view: 'explore' })}
          className="rise-in [--i:2]"
        >
          {bestNewColumns.map((col, colIdx) => {
            const activeId = columnActiveId(col);
            return (
              <FourRowTrackColumn
                key={`best-col-${colIdx}`}
                tracks={col}
                queueContext={bestNewTracks}
                columnOffset={colIdx * 4}
                currentTrackId={activeId}
                isPlaying={activeId !== null && isPlaying}
                onPlayTrack={playTrack}
                onTogglePlayPause={togglePlayPause}
                onOpenMenu={openTrackMenu}
              />
            );
          })}
        </HorizontalShelf>
      )}

      {/* 3. Top 100 Harian — the big number on each card is its real song count */}
      <HorizontalShelf
        id="daily-top100-heading"
        title="Top 100 Harian"
        onHeaderClick={() => onNavigate({ view: 'chart', chartId: 'top100-id' })}
        className="cv-auto reveal"
      >
        {DAILY_TOP_100_CHARTS.map((chart) => (
          <MosaicChartCard key={chart.id} chart={chart} onOpen={handleOpenChart} />
        ))}
      </HorizontalShelf>

      {/* 4. Album Favorit Tahun Ini */}
      {firstCategory && firstCategory.items.length > 0 && (
        <HorizontalShelf
          id="favorite-albums-heading"
          title="Album Favorit Tahun Ini"
          onHeaderClick={() => onNavigate({ view: 'explore' })}
          className="cv-auto reveal"
        >
          {renderBrowseCards(firstCategory.items, 'fav-alb')}
        </HorizontalShelf>
      )}

      {/* 5. Tambahkan Hit Viral Ini — 4-row columns */}
      {viralIndoColumns.length > 0 && (
        <HorizontalShelf
          id="viral-hits-heading"
          title="Tambahkan Hit Viral Ini"
          onHeaderClick={() =>
            onNavigate({ view: 'search', initialQuery: 'Hit Viral Pop Indonesia Terbaru' })
          }
          className="cv-auto reveal"
        >
          {viralIndoColumns.map((col, colIdx) => {
            const activeId = columnActiveId(col);
            return (
              <FourRowTrackColumn
                key={`viral-col-${colIdx}`}
                tracks={col}
                queueContext={viralIndoTracks}
                columnOffset={colIdx * 4}
                currentTrackId={activeId}
                isPlaying={activeId !== null && isPlaying}
                onPlayTrack={playTrack}
                onTogglePlayPause={togglePlayPause}
                onOpenMenu={openTrackMenu}
              />
            );
          })}
        </HorizontalShelf>
      )}

      {/* 6. Daftar Putar Diperbarui */}
      <HorizontalShelf
        id="updated-playlists-heading"
        title="Daftar Putar Diperbarui"
        onHeaderClick={() => onNavigate({ view: 'explore' })}
        className="cv-auto reveal"
      >
        {CURATED_PLAYLIST_SHELF.map((pl, idx) => (
          <CuratedPlaylistCard
            key={pl.id}
            item={pl}
            artworkUrl={
              data?.indonesianHits?.[idx]?.thumbnail ||
              data?.trendingTracks?.[idx]?.thumbnail ||
              null
            }
            onOpen={handleOpenCuratedPlaylist}
          />
        ))}
      </HorizontalShelf>

      {/* 7. Tangga Lagu Kota — Top 25 */}
      <HorizontalShelf
        id="city-charts-heading"
        title="Tangga Lagu Kota"
        onHeaderClick={() => onNavigate({ view: 'chart', chartId: 'city-jakarta' })}
        className="cv-auto reveal"
      >
        {CITY_TOP_25_CHARTS.map((chart) => (
          <CityChartCard key={chart.id} chart={chart} onOpen={handleOpenChart} />
        ))}
      </HorizontalShelf>

      {/* 8. Sedang Tren */}
      {data && data.trendingTracks.length > 0 && (
        <HorizontalShelf
          id="trending-now-heading"
          title="Sedang Tren"
          onHeaderClick={() =>
            onNavigate({ view: 'search', initialQuery: 'Global Trending Pop 2025' })
          }
          className="cv-auto reveal"
        >
          {renderTrackCards(data.trendingTracks, 'trend')}
        </HorizontalShelf>
      )}

      {/* 9. Rilisan Terkini */}
      {secondCategory && secondCategory.items.length > 0 && (
        <HorizontalShelf
          id="latest-releases-heading"
          title="Rilisan Terkini"
          onHeaderClick={() => onNavigate({ view: 'explore' })}
          className="cv-auto reveal"
        >
          {renderBrowseCards(secondCategory.items, 'rel')}
        </HorizontalShelf>
      )}

      {/* 10. Musik Indonesia */}
      {data && data.indonesianHits.length > 0 && (
        <HorizontalShelf
          id="musik-indonesia-heading"
          title="Musik Indonesia"
          onHeaderClick={() =>
            onNavigate({ view: 'search', initialQuery: 'Pop Indonesia Terbaik Terbaru' })
          }
          className="cv-auto reveal"
        >
          {renderTrackCards(data.indonesianHits, 'id-card')}
        </HorizontalShelf>
      )}

      {/* Extra live Explore category (if the catalog returned one) */}
      {extraCategories.slice(0, 1).map((cat) => (
        <HorizontalShelf
          key={cat.title}
          title={cat.title}
          onHeaderClick={() => onNavigate({ view: 'explore' })}
          className="cv-auto reveal"
        >
          {renderBrowseCards(cat.items, 'extra')}
        </HorizontalShelf>
      ))}

      {/* 11. Artis Terpopuler */}
      {data && data.topArtists.length > 0 && (
        <HorizontalShelf
          id="top-artists-heading"
          title="Artis Terpopuler"
          onHeaderClick={() => onNavigate({ view: 'explore' })}
          className="cv-auto reveal"
        >
          {data.topArtists.slice(0, 10).map((artist) => (
            <ArtistCircleCard
              key={artist.browseId || artist.name}
              name={artist.name}
              subscribers={artist.subscribers}
              thumbnail={artist.thumbnail}
              onOpen={() => {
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
            />
          ))}
        </HorizontalShelf>
      )}

      {/* 12. Lainnya untuk Dijelajahi */}
      <section aria-labelledby="explore-more-heading" className="space-y-3.5 cv-auto">
        <h2
          id="explore-more-heading"
          className="text-[22px] sm:text-[24px] font-bold text-white tracking-[-0.03em]"
        >
          Lainnya untuk Dijelajahi
        </h2>

        <div className="rounded-[18px] bg-white/[0.05] ring-1 ring-white/10 overflow-hidden divide-y divide-white/[0.08]">
          {EXPLORE_MORE_LINKS.map((link) => (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.route)}
              className="w-full px-4 sm:px-5 py-3.5 sm:py-4 flex items-center justify-between gap-4 text-left hover:bg-white/[0.06] active:bg-white/[0.09] transition-colors cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-[15px] sm:text-base font-medium text-white">
                  {link.label}
                </p>
                <p className="text-[12.5px] text-white/45 truncate mt-0.5">
                  {link.hint}
                </p>
              </div>
              <ChevronRight className="w-4 h-4 text-white/35 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

export default React.memo(HomeView);
