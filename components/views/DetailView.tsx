'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ListPlus, Play, Shuffle } from 'lucide-react';
import type {
  AlbumDetail,
  ArtistDetail,
  NavRoute,
  PlaylistDetail,
  Track,
} from '@/lib/types';
import { musicClientCache } from '@/lib/client-cache';
import { usePlayer } from '../PlayerContext';
import ArtworkImage from '../ArtworkImage';
import TrackRow from '../TrackRow';

interface DetailViewProps {
  kind: 'album' | 'playlist' | 'artist';
  browseId: string;
  initialTitle?: string;
  onBack: () => void;
  onNavigate: (route: NavRoute) => void;
}

export default function DetailView({
  kind,
  browseId,
  initialTitle,
  onBack,
  onNavigate,
}: DetailViewProps) {
  const { playQueue, createPlaylist } = usePlayer();
  const routeKey = `${kind}:${browseId}`;
  const cacheKey = `detail:${routeKey}`;
  const cachedDetail = musicClientCache.get<
    AlbumDetail | PlaylistDetail | ArtistDetail
  >(cacheKey);

  const [fetched, setFetched] = useState<{
    key: string;
    album: AlbumDetail | null;
    playlist: PlaylistDetail | null;
    artist: ArtistDetail | null;
    error: string | null;
  }>({
    key: '',
    album: null,
    playlist: null,
    artist: null,
    error: null,
  });

  useEffect(() => {
    if (musicClientCache.get(cacheKey)) return;

    const controller = new AbortController();

    fetch(`/api/music/${kind}/${encodeURIComponent(browseId)}`, {
      signal: controller.signal,
    })
      .then((res) => {
        if (!res.ok) throw new Error('Gagal memuat konten.');
        return res.json();
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        musicClientCache.set(cacheKey, data);
        setFetched({
          key: routeKey,
          album: kind === 'album' ? (data as AlbumDetail) : null,
          playlist: kind === 'playlist' ? (data as PlaylistDetail) : null,
          artist: kind === 'artist' ? (data as ArtistDetail) : null,
          error: null,
        });
      })
      .catch((err) => {
        if ((err as Error)?.name !== 'AbortError') {
          setFetched({
            key: routeKey,
            album: null,
            playlist: null,
            artist: null,
            error: 'Konten ini sementara tidak dapat dimuat.',
          });
        }
      });

    return () => controller.abort();
  }, [kind, browseId, routeKey, cacheKey]);

  const loading = !cachedDetail && fetched.key !== routeKey;
  const album = cachedDetail
    ? kind === 'album'
      ? (cachedDetail as AlbumDetail)
      : null
    : loading
      ? null
      : fetched.album;
  const playlist = cachedDetail
    ? kind === 'playlist'
      ? (cachedDetail as PlaylistDetail)
      : null
    : loading
      ? null
      : fetched.playlist;
  const artist = cachedDetail
    ? kind === 'artist'
      ? (cachedDetail as ArtistDetail)
      : null
    : loading
      ? null
      : fetched.artist;
  const error = cachedDetail || loading ? null : fetched.error;

  const title =
    album?.title || playlist?.title || artist?.name || initialTitle || 'Detail';
  const thumbnail = album?.thumbnail || playlist?.thumbnail || artist?.thumbnail;
  const tracks: Track[] =
    album?.tracks || playlist?.tracks || artist?.topSongs || [];
  const subtitle =
    album?.subtitle ||
    playlist?.subtitle ||
    (kind === 'artist' ? 'Profil Artis' : '');
  const secondSubtitle = album?.secondSubtitle || playlist?.secondSubtitle || '';
  const description =
    album?.description || playlist?.description || artist?.description || null;

  return (
    <div className="space-y-10">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-xs font-semibold text-white/85 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        Kembali
      </button>

      {loading ? (
        <div className="space-y-6 animate-pulse">
          <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-end">
            <div className="w-48 h-48 rounded-2xl bg-white/[0.07]" />
            <div className="space-y-3 flex-1">
              <div className="h-8 w-64 rounded bg-white/[0.07]" />
              <div className="h-4 w-40 rounded bg-white/[0.05]" />
            </div>
          </div>
          <div className="space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-14 rounded-xl bg-white/[0.05]" />
            ))}
          </div>
        </div>
      ) : error ? (
        <div className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-8 text-center">
          <p className="text-sm text-white/75">{error}</p>
        </div>
      ) : (
        <>
          {/* Glass Detail Header */}
          <section className="rounded-3xl bg-gradient-to-br from-white/[0.07] via-white/[0.045] to-white/[0.025] border border-white/[0.08] p-5 sm:p-8 flex flex-col sm:flex-row items-center sm:items-end gap-5 sm:gap-8 text-center sm:text-left">
            <ArtworkImage
              src={thumbnail}
              alt={title}
              seed={browseId}
              sizes="220px"
              priority
              className="w-40 h-40 sm:w-52 sm:h-52 shrink-0 shadow-[0_20px_56px_rgba(0,0,0,0.55)]"
              roundedClassName={kind === 'artist' ? 'rounded-full' : 'rounded-2xl'}
            />
            <div className="min-w-0 w-full flex-1 space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-white/55">
                <span>
                  {kind === 'album'
                    ? 'Album'
                    : kind === 'playlist'
                      ? 'Playlist'
                      : 'Artis'}
                </span>
                {subtitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{subtitle}</span>
                  </>
                )}
                {secondSubtitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{secondSubtitle}</span>
                  </>
                )}
              </div>

              <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight text-balance">
                {title}
              </h1>

              {description && (
                <p className="text-sm text-white/60 line-clamp-3 max-w-2xl leading-relaxed">
                  {description}
                </p>
              )}

              {tracks.length > 0 && (
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => playQueue(tracks, 0, false)}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#FA243C] hover:bg-[#FF374F] text-sm font-semibold text-white shadow-[0_8px_24px_rgba(250,36,60,0.35)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    Putar Semua
                  </button>
                  <button
                    type="button"
                    onClick={() => playQueue(tracks, 0, true)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-sm font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Shuffle className="w-4 h-4" aria-hidden="true" />
                    Acak
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const created = createPlaylist(
                        title,
                        subtitle || '',
                        tracks
                      );
                      if (created) {
                        onNavigate({
                          view: 'user-playlist',
                          playlistId: created.id,
                        });
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.09] text-sm font-semibold text-white/90 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ListPlus className="w-4 h-4" aria-hidden="true" />
                    Simpan ke Playlist
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Tracklist */}
          {tracks.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-white tracking-tight">
                {kind === 'artist' ? 'Lagu Terpopuler' : 'Daftar Lagu'}
              </h2>
              <div className="bg-white/[0.04] border border-white/[0.06] rounded-2xl p-2 sm:p-3 space-y-1">
                {tracks.map((track, idx) => (
                  <TrackRow
                    key={`${track.videoId}-${idx}`}
                    track={track}
                    index={idx}
                    showIndex
                    queueContext={tracks}
                    onArtistClick={(id, name) =>
                      onNavigate({ view: 'artist', browseId: id, title: name })
                    }
                  />
                ))}
              </div>
            </section>
          )}

          {/* Artist Albums & Singles */}
          {artist && (artist.albums.length > 0 || artist.singles.length > 0) && (
            <section className="space-y-4 cv-auto">
              <h2 className="text-xl font-bold text-white tracking-tight">
                Diskografi
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 sm:gap-5">
                {[...artist.albums, ...artist.singles].slice(0, 10).map((item, idx) => (
                  <button
                    key={`${item.browseId || item.title}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (item.browseId) {
                        onNavigate({
                          view: 'album',
                          browseId: item.browseId,
                          title: item.title,
                        });
                      }
                    }}
                    className="group text-left space-y-2.5 cursor-pointer"
                  >
                    <ArtworkImage
                      src={item.thumbnail}
                      alt={item.title}
                      seed={item.title}
                      sizes="210px"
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
          )}
        </>
      )}
    </div>
  );
}
