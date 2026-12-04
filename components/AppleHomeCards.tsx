'use client';

import React, { useRef } from 'react';
import {
  AudioLines,
  ChevronLeft,
  ChevronRight,
  MessageSquareQuote,
  MoreHorizontal,
  Pause,
  Play,
  Radio,
} from 'lucide-react';
import type {
  ChartCardMeta,
  CuratedPlaylistMeta,
  EditorialHeroCard,
} from '@/lib/home-sections';
import type { BrowseCard, Track } from '@/lib/types';
import { toHdArtworkUrl } from '@/lib/artwork';
import ArtworkImage from './ArtworkImage';

/* -------------------------------------------------------------------------- */
/*  Shared layout tokens                                                       */
/* -------------------------------------------------------------------------- */

/** Square card width: ~2.3 covers visible on phones (like Apple Music), fixed on larger screens. */
const SQUARE_CARD_WIDTH =
  'w-[42vw] min-w-[148px] max-w-[200px] sm:w-[192px] sm:max-w-none lg:w-[208px]';

/** Edge-to-edge bleed that lines up with the page gutters of <main>. */
const BLEED =
  '-mx-4 sm:-mx-6 md:-mx-8 lg:mx-0';
const GUTTER =
  'px-4 sm:px-6 md:px-8 lg:px-0';
const SCROLL_PAD =
  'scroll-px-4 sm:scroll-px-6 md:scroll-px-8 lg:scroll-px-0';

/* -------------------------------------------------------------------------- */
/*  Shelf                                                                      */
/* -------------------------------------------------------------------------- */

interface HorizontalShelfProps {
  id?: string;
  title: string;
  subtitle?: string;
  onHeaderClick?: () => void;
  children: React.ReactNode;
  className?: string;
}

/**
 * Apple Music style shelf: bold tappable heading with a chevron + a native scroll-snap rail.
 * The section itself bleeds to the screen edge so `content-visibility` (paint containment)
 * never clips the cards that slide under the gutter.
 */
export function HorizontalShelf({
  id,
  title,
  subtitle,
  onHeaderClick,
  children,
  className = '',
}: HorizontalShelfProps) {
  const railRef = useRef<HTMLDivElement | null>(null);

  const scrollByAmount = (dir: -1 | 1) => {
    const el = railRef.current;
    if (!el) return;
    el.scrollBy({
      left: dir * Math.max(300, Math.round(el.clientWidth * 0.78)),
      behavior: 'smooth',
    });
  };

  const headingClass =
    'text-[22px] sm:text-[24px] font-bold text-white tracking-[-0.03em] leading-tight';

  return (
    <section
      aria-labelledby={id}
      className={`${BLEED} space-y-3 sm:space-y-3.5 ${className}`}
    >
      <div className={`flex items-end justify-between gap-4 ${GUTTER}`}>
        <div className="min-w-0">
          {onHeaderClick ? (
            <h2 id={id} className={headingClass}>
              <button
                type="button"
                onClick={onHeaderClick}
                className="group inline-flex items-center gap-1 text-left rounded-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
              >
                <span>{title}</span>
                <ChevronRight
                  className="w-[22px] h-[22px] mt-0.5 text-white/40 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white shrink-0"
                  strokeWidth={2.6}
                  aria-hidden="true"
                />
              </button>
            </h2>
          ) : (
            <h2 id={id} className={headingClass}>
              {title}
            </h2>
          )}
          {subtitle && (
            <p className="text-xs sm:text-[13px] text-white/50 mt-0.5 truncate">
              {subtitle}
            </p>
          )}
        </div>

        {/* Desktop rail arrows */}
        <div className="hidden lg:flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => scrollByAmount(-1)}
            aria-label={`Geser ${title} ke kiri`}
            className="press w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByAmount(1)}
            aria-label={`Geser ${title} ke kanan`}
            className="press w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-white/75 hover:text-white transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div
        ref={railRef}
        className={`rail flex gap-3.5 sm:gap-4 lg:gap-5 overflow-x-auto no-scrollbar snap-x scroll-smooth pb-1 ${GUTTER} ${SCROLL_PAD}`}
      >
        {children}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/*  Editorial hero                                                             */
/* -------------------------------------------------------------------------- */

export const EditorialHeroCardView = React.memo(function EditorialHeroCardView({
  card,
  playing,
  priority,
  onPlay,
  onLyrics,
  onRadio,
}: {
  card: EditorialHeroCard;
  playing: boolean;
  priority: boolean;
  onPlay: (card: EditorialHeroCard) => void;
  onLyrics: (card: EditorialHeroCard) => void;
  onRadio: (card: EditorialHeroCard) => void;
}) {
  // Photos only: real square album art at up to 1000px, never a video frame.
  const art = toHdArtworkUrl(card.track.thumbnail, 1000);

  return (
    <article className="snap-start shrink-0 w-[88vw] sm:w-[430px] lg:w-[470px] xl:w-[500px] flex flex-col">
      {/* Apple Music editorial lockup: small caps kicker, big title, muted artist */}
      <div className="mb-2.5 px-0.5">
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.07em] text-white/45">
          {card.kicker}
        </p>
        <h2 className="text-[21px] sm:text-[23px] font-semibold text-white leading-[1.18] tracking-[-0.018em] truncate">
          {card.title}
        </h2>
        <p className="text-[21px] sm:text-[23px] font-normal text-white/45 leading-[1.18] tracking-[-0.018em] truncate">
          {card.subtitle}
        </p>
      </div>

      <div
        className={`cover-zoom group relative aspect-[5/4] w-full overflow-hidden rounded-[20px] bg-gradient-to-br ${card.accentGradient} ring-1 ring-white/10 shadow-[0_16px_36px_rgba(0,0,0,0.45)]`}
      >
        {art && (
          <div className="absolute inset-0">
            <ArtworkImage
              src={art}
              alt={`Sampul ${card.title}`}
              seed={card.track.videoId}
              sizes="(max-width: 640px) 90vw, 500px"
              priority={priority}
              className="w-full h-full"
              roundedClassName="rounded-none"
            />
          </div>
        )}

        {/* Legibility scrim (static gradient — no blur filters) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/78 via-black/8 to-transparent pointer-events-none"
        />

        {/* Whole card is the primary tap target; sibling buttons sit above it (no nested buttons) */}
        <button
          type="button"
          onClick={() => onPlay(card)}
          aria-label={
            playing ? `Jeda ${card.title}` : `Putar ${card.title} oleh ${card.subtitle}`
          }
          className="absolute inset-0 z-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-white/60 rounded-[20px]"
        />

        {playing && (
          <span
            aria-hidden="true"
            className="absolute top-3.5 left-3.5 z-10 flex items-end gap-[3px] h-4 px-2.5 py-1.5 rounded-full bg-black/45 box-content"
          >
            <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
            <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
            <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
          </span>
        )}

        <div className="absolute inset-x-0 bottom-0 z-10 p-4 flex items-end justify-between gap-3 pointer-events-none">
          <p className="text-[13.5px] font-medium text-white/92 leading-snug line-clamp-2 max-w-[58%] drop-shadow-[0_1px_8px_rgba(0,0,0,0.55)]">
            {card.caption}
          </p>

          <div className="flex items-center gap-2 pointer-events-auto shrink-0">
            <button
              type="button"
              onClick={() => onRadio(card)}
              aria-label={`Buat stasiun radio dari ${card.title}`}
              title="Buat Stasiun Radio"
              className="press w-9 h-9 flex items-center justify-center rounded-full bg-black/40 hover:bg-black/60 text-white/90 transition-colors cursor-pointer"
            >
              <Radio className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onLyrics(card)}
              aria-label={`Lihat lirik ${card.title}`}
              title="Lirik"
              className="press w-9 h-9 flex items-center justify-center rounded-full bg-black/40 hover:bg-black/60 text-white/90 transition-colors cursor-pointer"
            >
              <MessageSquareQuote className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onPlay(card)}
              aria-label={playing ? 'Jeda' : 'Putar'}
              className="press w-11 h-11 flex items-center justify-center rounded-full bg-white text-[#0B0B0E] shadow-[0_8px_20px_rgba(0,0,0,0.4)] cursor-pointer"
            >
              {playing ? (
                <Pause className="w-[18px] h-[18px] fill-current" aria-hidden="true" />
              ) : (
                <Play
                  className="w-[18px] h-[18px] fill-current translate-x-[1px]"
                  aria-hidden="true"
                />
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
});

/* -------------------------------------------------------------------------- */
/*  Square cover cards (albums, songs, releases)                               */
/* -------------------------------------------------------------------------- */

function CoverCardView({
  title,
  subtitle,
  artworkUrl,
  seed,
  active,
  playing,
  showPlay,
  onClick,
}: {
  title: string;
  subtitle?: string | null;
  artworkUrl: string | null;
  seed: string;
  active: boolean;
  playing: boolean;
  showPlay: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={
        active && playing
          ? `Jeda ${title}`
          : subtitle
            ? `Buka ${title} oleh ${subtitle}`
            : `Buka ${title}`
      }
      className={`press group snap-start shrink-0 ${SQUARE_CARD_WIDTH} text-left rounded-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 cursor-pointer`}
    >
      <div className="cover-zoom relative aspect-square w-full overflow-hidden rounded-[14px] bg-white/[0.06] ring-1 ring-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.38)]">
        <ArtworkImage
          src={artworkUrl}
          alt={title}
          seed={seed}
          sizes="(max-width: 640px) 44vw, 210px"
          className="w-full h-full"
          roundedClassName="rounded-none"
        />

        {active && playing && (
          <span
            aria-hidden="true"
            className="absolute top-2 left-2 flex items-end gap-[3px] h-3.5 px-2 py-1.5 rounded-full bg-black/50 box-content"
          >
            <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
            <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
            <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
          </span>
        )}

        {showPlay && (
          <span
            aria-hidden="true"
            className={`absolute bottom-2 right-2 w-9 h-9 rounded-full flex items-center justify-center transition-[opacity,transform] duration-200 ${
              active
                ? 'opacity-100 translate-y-0 bg-[#FA243C]'
                : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 bg-black/65'
            }`}
          >
            {active && playing ? (
              <Pause className="w-3.5 h-3.5 text-white fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 text-white fill-current translate-x-[1px]" />
            )}
          </span>
        )}
      </div>

      <div className="mt-2 px-0.5">
        <p
          className={`text-[14.5px] leading-tight font-medium truncate ${
            active ? 'text-[#FA243C]' : 'text-white'
          }`}
        >
          {title}
        </p>
        {subtitle && (
          <p className="text-[13.5px] text-white/50 truncate mt-0.5">{subtitle}</p>
        )}
      </div>
    </button>
  );
}

export const TrackCoverCard = React.memo(function TrackCoverCard({
  track,
  queue,
  index,
  active,
  playing,
  onPlay,
  onTogglePlayPause,
}: {
  track: Track;
  queue: Track[];
  index: number;
  active: boolean;
  playing: boolean;
  onPlay: (track: Track, context: Track[], index: number) => void;
  onTogglePlayPause: () => void;
}) {
  return (
    <CoverCardView
      title={track.title}
      subtitle={track.artist}
      artworkUrl={track.thumbnail}
      seed={track.videoId}
      active={active}
      playing={playing}
      showPlay
      onClick={() => (active ? onTogglePlayPause() : onPlay(track, queue, index))}
    />
  );
});

export const BrowseCoverCard = React.memo(function BrowseCoverCard({
  item,
  onOpen,
}: {
  item: BrowseCard;
  onOpen: (item: BrowseCard) => void;
}) {
  return (
    <CoverCardView
      title={item.title}
      subtitle={item.subtitle}
      artworkUrl={item.thumbnail}
      seed={item.browseId || item.videoId || item.title}
      active={false}
      playing={false}
      showPlay={false}
      onClick={() => onOpen(item)}
    />
  );
});

export const ArtistCircleCard = React.memo(function ArtistCircleCard({
  name,
  subscribers,
  thumbnail,
  onOpen,
}: {
  name: string;
  subscribers?: string | null;
  thumbnail: string | null;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="press group snap-start shrink-0 w-[128px] sm:w-[148px] flex flex-col items-center text-center rounded-2xl p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 cursor-pointer"
    >
      <div className="cover-zoom w-[116px] h-[116px] sm:w-[136px] sm:h-[136px] rounded-full overflow-hidden bg-white/[0.06] ring-1 ring-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.38)]">
        <ArtworkImage
          src={thumbnail}
          alt={name}
          seed={name}
          sizes="140px"
          className="w-full h-full"
          roundedClassName="rounded-full"
        />
      </div>
      <p className="mt-2.5 w-full text-[14px] font-medium text-white truncate">
        {name}
      </p>
      {subscribers && (
        <p className="w-full text-[12.5px] text-white/45 truncate mt-0.5">
          {subscribers}
        </p>
      )}
    </button>
  );
});

/* -------------------------------------------------------------------------- */
/*  Chart cards — the big number IS the number of songs in the chart           */
/* -------------------------------------------------------------------------- */

const MOSAIC_CELL_OPACITIES = [
  0.92, 0.74, 0.56, 0.36,
  0.84, 0.96, 0.68, 0.48,
  0.62, 0.78, 0.94, 0.72,
  0.42, 0.58, 0.82, 0.98,
];

const SKYLINE_HEIGHTS = [46, 82, 58, 96, 64, 78, 42, 88, 52, 72];

function ChartCaption({ chart }: { chart: ChartCardMeta }) {
  return (
    <div className="mt-2 px-0.5">
      <p className="text-[14.5px] leading-tight font-medium text-white truncate">
        {chart.title}
      </p>
      <p className="text-[13.5px] text-white/50 truncate mt-0.5">
        {chart.size} lagu · {chart.subtitle}
      </p>
    </div>
  );
}

function ChartNumber({ chart }: { chart: ChartCardMeta }) {
  return (
    <div className="relative z-10 flex flex-col">
      <span className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/80">
        Top
      </span>
      <span
        data-testid="chart-card-number"
        className="text-[58px] sm:text-[66px] font-black leading-[0.88] tracking-[-0.06em] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.28)] tabular-nums"
      >
        {chart.size}
      </span>
      <span className="mt-1.5 text-[15px] sm:text-base font-bold text-white tracking-tight truncate">
        {chart.region}
      </span>
    </div>
  );
}

function ChartBrand() {
  return (
    <span className="relative z-10 inline-flex items-center gap-1 text-[10px] font-bold text-white/85">
      <AudioLines className="w-3 h-3" aria-hidden="true" />
      GemaMusic
    </span>
  );
}

export const MosaicChartCard = React.memo(function MosaicChartCard({
  chart,
  onOpen,
}: {
  chart: ChartCardMeta;
  onOpen: (chart: ChartCardMeta) => void;
}) {
  const [c0, c1, c2, c3] = chart.palette;
  const colors = [c0, c1, c2, c3];

  return (
    <button
      type="button"
      onClick={() => onOpen(chart)}
      aria-label={`Buka ${chart.title}, ${chart.size} lagu`}
      data-testid="chart-card"
      className={`press group snap-start shrink-0 ${SQUARE_CARD_WIDTH} text-left rounded-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 cursor-pointer`}
    >
      <div
        className="relative aspect-square w-full overflow-hidden rounded-[14px] ring-1 ring-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.38)] p-3 flex flex-col justify-between"
        style={{ background: `linear-gradient(145deg, ${c0}, ${c1} 50%, ${c3})` }}
      >
        {/* Apple Music-style pixel mosaic as the whole card background */}
        <div
          aria-hidden="true"
          className="absolute inset-0 grid grid-cols-4 grid-rows-4"
        >
          {MOSAIC_CELL_OPACITIES.map((op, i) => (
            <span
              key={i}
              style={{ backgroundColor: colors[i % 4], opacity: op * 0.55 }}
            />
          ))}
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-black/10"
        />
        <ChartBrand />
        <ChartNumber chart={chart} />
      </div>
      <ChartCaption chart={chart} />
    </button>
  );
});

export const CityChartCard = React.memo(function CityChartCard({
  chart,
  onOpen,
}: {
  chart: ChartCardMeta;
  onOpen: (chart: ChartCardMeta) => void;
}) {
  const [c0, c1, c2, c3] = chart.palette;

  return (
    <button
      type="button"
      onClick={() => onOpen(chart)}
      aria-label={`Buka ${chart.title}, ${chart.size} lagu`}
      data-testid="chart-card"
      className={`press group snap-start shrink-0 ${SQUARE_CARD_WIDTH} text-left rounded-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 cursor-pointer`}
    >
      <div
        className="relative aspect-square w-full overflow-hidden rounded-[14px] ring-1 ring-white/10 shadow-[0_10px_24px_rgba(0,0,0,0.38)] p-3 flex flex-col justify-between"
        style={{
          background: `linear-gradient(160deg, ${c0} 0%, ${c1} 48%, ${c2} 78%, ${c3} 100%)`,
        }}
      >
        {/* Layered skyline silhouette — pure CSS, zero network weight */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[46%] flex items-end justify-between gap-[3px] px-2 opacity-40"
        >
          {SKYLINE_HEIGHTS.map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className="flex-1 rounded-t-[2px] bg-black/60"
            />
          ))}
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent"
        />
        <ChartBrand />
        <ChartNumber chart={chart} />
      </div>
      <ChartCaption chart={chart} />
    </button>
  );
});

export const CuratedPlaylistCard = React.memo(function CuratedPlaylistCard({
  item,
  artworkUrl,
  onOpen,
}: {
  item: CuratedPlaylistMeta;
  artworkUrl?: string | null;
  onOpen: (item: CuratedPlaylistMeta) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onOpen(item)}
      className={`press group snap-start shrink-0 ${SQUARE_CARD_WIDTH} text-left rounded-[16px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/35 cursor-pointer`}
    >
      <div
        className={`relative aspect-square w-full overflow-hidden rounded-[14px] bg-gradient-to-br ${item.gradient} ring-1 ring-white/15 shadow-[0_10px_24px_rgba(0,0,0,0.38)] p-3 flex flex-col justify-between`}
      >
        <div
          aria-hidden="true"
          className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-white/15 pointer-events-none"
        />

        <div className="relative z-10 flex items-center justify-between gap-2">
          <span
            className="text-[10px] font-extrabold tracking-[0.14em] uppercase"
            style={{ color: item.accent }}
          >
            {item.displayLabel}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-white/85">
            <AudioLines className="w-3 h-3" aria-hidden="true" />
            GemaMusic
          </span>
        </div>

        <div className="relative z-10 flex items-end justify-between gap-2">
          <p className="text-[19px] sm:text-xl font-extrabold text-white tracking-[-0.03em] leading-[1.08] text-balance">
            {item.title}
          </p>
          {artworkUrl && (
            <div className="w-11 h-11 rounded-xl overflow-hidden shadow-lg ring-1 ring-white/25 shrink-0">
              <ArtworkImage
                src={artworkUrl}
                alt=""
                seed={item.id}
                sizes="48px"
                className="w-full h-full"
                roundedClassName="rounded-xl"
              />
            </div>
          )}
        </div>
      </div>

      <div className="mt-2 px-0.5">
        <p className="text-[14.5px] leading-tight font-medium text-white truncate">
          {item.title}
        </p>
        <p className="text-[13.5px] text-white/50 truncate mt-0.5">
          {item.subtitle}
        </p>
      </div>
    </button>
  );
});

/* -------------------------------------------------------------------------- */
/*  4-row track columns (Apple Music "Tambahkan Hit Viral Ini" style)          */
/* -------------------------------------------------------------------------- */

export const FourRowTrackColumn = React.memo(function FourRowTrackColumn({
  tracks,
  queueContext,
  columnOffset,
  currentTrackId,
  isPlaying,
  onPlayTrack,
  onTogglePlayPause,
  onOpenMenu,
}: {
  tracks: Track[];
  queueContext: Track[];
  columnOffset: number;
  currentTrackId: string | null;
  isPlaying: boolean;
  onPlayTrack: (track: Track, context: Track[], index: number) => void;
  onTogglePlayPause: () => void;
  onOpenMenu: (track: Track, anchor: HTMLElement) => void;
}) {
  return (
    <div className="snap-start shrink-0 w-[88vw] sm:w-[360px] lg:w-[380px] xl:w-[400px]">
      {tracks.map((track, idx) => {
        const globalIndex = columnOffset + idx;
        const active = currentTrackId === track.videoId;
        const isLast = idx === tracks.length - 1;
        return (
          <div
            key={`${track.videoId}-${globalIndex}`}
            className={`group relative flex items-center gap-1 h-[66px] ${
              isLast
                ? ''
                : 'after:absolute after:left-[68px] after:right-0 after:bottom-0 after:h-px after:bg-white/[0.09]'
            }`}
          >
            <button
              type="button"
              data-testid="four-row-track-item"
              onClick={() => {
                if (active) {
                  onTogglePlayPause();
                } else {
                  onPlayTrack(track, queueContext, globalIndex);
                }
              }}
              aria-label={
                active && isPlaying
                  ? `Jeda ${track.title}`
                  : `Putar ${track.title} oleh ${track.artist}`
              }
              className="flex items-center gap-3 min-w-0 flex-1 h-full text-left cursor-pointer rounded-lg active:bg-white/[0.07] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/30"
            >
              <div className="relative w-14 h-14 shrink-0 overflow-hidden rounded-[8px] bg-white/[0.06] ring-1 ring-white/10">
                <ArtworkImage
                  src={track.thumbnail}
                  alt={track.title}
                  seed={track.videoId}
                  sizes="56px"
                  className="w-full h-full"
                  roundedClassName="rounded-none"
                />
                <span
                  className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity duration-150 ${
                    active ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                  }`}
                >
                  {active && isPlaying ? (
                    <span aria-hidden="true" className="flex items-end gap-[3px] h-4">
                      <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
                      <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
                      <i className="eq-bar block w-[3px] h-full rounded-full bg-white" />
                    </span>
                  ) : (
                    <Play
                      className="w-4 h-4 text-white fill-current translate-x-[1px]"
                      aria-hidden="true"
                    />
                  )}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <p
                  className={`text-[15.5px] font-medium truncate leading-snug ${
                    active ? 'text-[#FA243C]' : 'text-white'
                  }`}
                >
                  {track.title}
                </p>
                <p className="text-[14px] text-white/50 truncate mt-0.5">
                  {track.artist}
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={(e) => onOpenMenu(track, e.currentTarget)}
              aria-label={`Opsi lainnya untuk ${track.title}`}
              className="w-10 h-10 flex items-center justify-center rounded-full text-white/45 hover:text-white hover:bg-white/[0.1] transition-colors shrink-0 cursor-pointer"
            >
              <MoreHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
});
