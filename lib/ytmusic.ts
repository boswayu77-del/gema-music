import {
  extractBrowseId,
  extractVideoId,
  isAllowedAudioHost,
  isValidBrowseId,
  isValidVideoId,
  parseDurationToSeconds,
  upgradeThumbnailUrl,
} from './ytmusic-validators';
import {
  parseLrc,
  selectBestLrclibCandidate,
  synthesizeSyncedLyrics,
  type LrcLibCandidate,
} from './lyrics-parser';
import { isGenuineSong, mergeRankedTracks, normalizeTrackKey } from './chart-builder';
import { toHdArtworkUrl } from './artwork';
import type {
  AlbumDetail,
  ArtistDetail,
  BrowseCard,
  ExploreCategory,
  HomeFeedData,
  LyricsPayload,
  PlaylistDetail,
  RadioStation,
  SearchResponse,
  TopArtistChart,
  Track,
  TrackDetailResponse,
} from './types';

const BASE_URL = 'https://music.youtube.com';

const FILTER_PARAMS: Record<string, string> = {
  songs: 'EgWKAQIIAWoSEAUQAxAJEAoQERAQEAQQDhAV',
  videos: 'EgWKAQIQAWoSEAUQAxAJEAoQERAQEAQQDhAV',
  albums: 'EgWKAQIYAWoSEAUQAxAJEAoQERAQEAQQDhAV',
  artists: 'EgWKAQIgAWoSEAUQAxAJEAoQERAQEAQQDhAV',
  playlists: 'EgeKAQQoADgBahIQBRADEAkQChAREBAQBBAOEBU%3D',
  community_playlists: 'EgeKAQQoAEABahIQBRADEAkQChAREBAQBBAOEBU%3D',
};

interface InnertubeConfig {
  apiKey: string;
  clientVersion: string;
  visitorData?: string;
  context: {
    client: {
      clientName: string;
      clientVersion: string;
      hl: string;
      gl: string;
      visitorData?: string;
    };
  };
}

export interface AudioStreamInfo {
  videoId: string;
  itag: number;
  format: string;
  mimeType: string;
  bitrate?: number;
  audioQuality?: string;
  contentLength: number | null;
  url: string;
}

// In-memory server caches
let cachedContext: InnertubeConfig | null = null;
let lastContextTime = 0;

const streamCache = new Map<string, { info: AudioStreamInfo; expiresAt: number }>();
let homeFeedCache: { data: HomeFeedData; expiresAt: number } | null = null;
let radioStationsCache: { data: RadioStation[]; expiresAt: number } | null = null;

function getOptionalCookieHeader(): string {
  const envCookie = process.env.YTMUSIC_COOKIE;
  if (envCookie && envCookie.includes('=')) {
    return envCookie.trim();
  }
  return '';
}

export async function getInnertubeConfig(): Promise<InnertubeConfig> {
  const now = Date.now();
  if (cachedContext && now - lastContextTime < 1800000) {
    return cachedContext;
  }

  const cookieHeader = getOptionalCookieHeader();
  const [musicHtml, visitorData] = await Promise.all([
    fetch(BASE_URL, {
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(cookieHeader ? { Cookie: cookieHeader } : {}),
      },
      signal: AbortSignal.timeout(10000),
    }).then((r) => r.text()),
    fetch('https://www.youtube.com/sw.js_data', {
      headers: cookieHeader ? { Cookie: cookieHeader } : {},
      signal: AbortSignal.timeout(8000),
    })
      .then((r) => r.text())
      .then((t) => {
        const parsed = JSON.parse(t.slice(5));
        return parsed?.[0]?.[2]?.[0]?.[0]?.[13] as string | undefined;
      })
      .catch(() => undefined),
  ]);

  const apiKey =
    musicHtml.match(/"INNERTUBE_API_KEY":\s*"([^"]+)"/)?.[1] || '';
  const clientVersion =
    musicHtml.match(/"INNERTUBE_CLIENT_VERSION":\s*"([^"]+)"/)?.[1] ||
    '1.20261011.16.00';

  if (!apiKey) {
    throw new Error('Failed to initialize YouTube Music API context');
  }

  cachedContext = {
    apiKey,
    clientVersion,
    visitorData,
    context: {
      client: {
        clientName: 'WEB_REMIX',
        clientVersion,
        hl: 'en',
        gl: 'ID',
        ...(visitorData ? { visitorData } : {}),
      },
    },
  };
  lastContextTime = now;
  return cachedContext;
}

async function apiRequest(
  endpoint: string,
  payload: Record<string, any>,
  extraQuery: string = ''
): Promise<any> {
  const cfg = await getInnertubeConfig();
  const cookieHeader = getOptionalCookieHeader();
  const url = `${BASE_URL}/youtubei/v1/${endpoint}?key=${encodeURIComponent(cfg.apiKey)}${extraQuery}`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: BASE_URL,
      Referer: `${BASE_URL}/`,
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      ...(cookieHeader ? { Cookie: cookieHeader } : {}),
    },
    body: JSON.stringify({
      context: cfg.context,
      ...payload,
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`YouTube Music API error: HTTP ${res.status}`);
  }
  return res.json();
}

function parseFlexColumn(item: any, index: number): any[] {
  return (
    item?.flexColumns?.[index]?.musicResponsiveListItemFlexColumnRenderer?.text
      ?.runs || []
  );
}

interface ParsedResponsiveItem {
  type: 'song' | 'video' | 'artist' | 'album' | 'playlist' | 'unknown';
  title: string;
  videoId: string | null;
  browseId: string | null;
  artists: Array<{ name: string; id?: string }>;
  artistText: string;
  album: { name: string; id?: string } | null;
  duration: string | null;
  plays: string | null;
  thumbnail: string | null;
}

function parseResponsiveItem(item: any): ParsedResponsiveItem | null {
  const ir = item?.musicResponsiveListItemRenderer;
  if (!ir) return null;

  const col0Runs = parseFlexColumn(ir, 0);
  const col1Runs = parseFlexColumn(ir, 1);
  const col2Runs = parseFlexColumn(ir, 2);

  const title: string = col0Runs[0]?.text || '';
  if (!title) return null;
  const firstCol1: string = col1Runs[0]?.text || '';

  const artists = col1Runs
    .filter((r: any) =>
      r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC')
    )
    .map((r: any) => ({
      name: String(r.text),
      id: r.navigationEndpoint?.browseEndpoint?.browseId as string,
    }));

  const albumRun =
    col1Runs.find((r: any) =>
      r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('MPREb_')
    ) ||
    col2Runs.find((r: any) =>
      r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('MPREb_')
    );
  const album = albumRun
    ? {
        name: String(albumRun.text),
        id: albumRun.navigationEndpoint?.browseEndpoint?.browseId as string,
      }
    : null;

  const durationRun =
    col1Runs.find((r: any) => /^\d+:\d+$/.test(r.text)) ||
    col2Runs.find((r: any) => /^\d+:\d+$/.test(r.text)) ||
    ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text
      ?.runs?.[0];
  const duration: string | null = durationRun?.text || null;

  const playsRun =
    col1Runs.find(
      (r: any) =>
        typeof r.text === 'string' &&
        (r.text.includes('plays') || r.text.includes('views'))
    ) ||
    col2Runs.find(
      (r: any) =>
        typeof r.text === 'string' &&
        (r.text.includes('plays') || r.text.includes('views'))
    );
  const plays: string | null = playsRun?.text || null;

  const videoId: string | null =
    ir.playlistItemData?.videoId ||
    ir.overlay?.musicItemThumbnailOverlayRenderer?.content
      ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
      ?.videoId ||
    col0Runs[0]?.navigationEndpoint?.watchEndpoint?.videoId ||
    null;

  const browseId: string | null =
    col0Runs[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
    ir.navigationEndpoint?.browseEndpoint?.browseId ||
    null;

  const thumbnails: Array<{ url: string }> =
    ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const rawThumb = thumbnails.length
    ? thumbnails[thumbnails.length - 1].url
    : null;
  // Photos-only policy: never fall back to a YouTube video frame (i.ytimg.com/vi/...).
  const thumbnail = toHdArtworkUrl(upgradeThumbnailUrl(rawThumb, 800), 800);

  let itemType: ParsedResponsiveItem['type'] = 'unknown';
  const lowerFirst = firstCol1.toLowerCase();
  if (lowerFirst.includes('song')) itemType = 'song';
  else if (lowerFirst.includes('video')) itemType = 'video';
  else if (lowerFirst.includes('artist')) itemType = 'artist';
  else if (lowerFirst.includes('album') || lowerFirst.includes('ep'))
    itemType = 'album';
  else if (lowerFirst.includes('playlist')) itemType = 'playlist';
  else if (videoId) itemType = 'song';
  else if (browseId?.startsWith('UC')) itemType = 'artist';
  else if (browseId?.startsWith('MPREb_')) itemType = 'album';
  else if (browseId?.startsWith('VL')) itemType = 'playlist';

  // Build readable artist text fallback when artist links aren't clickable
  const fallbackSubtitleParts = col1Runs
    .map((r: any) => String(r.text || '').trim())
    .filter(
      (t: string) =>
        t &&
        t !== '•' &&
        t !== '·' &&
        !/^(song|video|album|ep|single|playlist|artist)$/i.test(t) &&
        !/^\d+:\d+$/.test(t) &&
        !t.includes('plays') &&
        !t.includes('views')
    );

  const artistText =
    artists.length > 0
      ? artists.map((a) => a.name).join(', ')
      : fallbackSubtitleParts[0] || 'Unknown Artist';

  return {
    type: itemType,
    title,
    videoId,
    browseId,
    artists,
    artistText,
    album,
    duration,
    plays,
    thumbnail,
  };
}

function toTrack(parsed: ParsedResponsiveItem): Track | null {
  if (!parsed.videoId) return null;
  return {
    videoId: parsed.videoId,
    title: parsed.title,
    artist: parsed.artistText,
    artists: parsed.artists,
    album: parsed.album,
    duration: parsed.duration,
    durationSeconds: parseDurationToSeconds(parsed.duration),
    thumbnail: parsed.thumbnail,
    plays: parsed.plays,
  };
}

function toBrowseCard(parsed: ParsedResponsiveItem): BrowseCard {
  const subtitleParts = [parsed.artistText];
  if (parsed.album?.name && parsed.album.name !== parsed.artistText) {
    subtitleParts.push(parsed.album.name);
  }
  return {
    type:
      parsed.type === 'unknown'
        ? parsed.browseId?.startsWith('UC')
          ? 'artist'
          : parsed.browseId?.startsWith('VL')
            ? 'playlist'
            : 'album'
        : parsed.type,
    title: parsed.title,
    subtitle: subtitleParts.filter(Boolean).join(' · '),
    videoId: parsed.videoId,
    browseId: parsed.browseId,
    thumbnail: parsed.thumbnail,
  };
}

export async function searchMusic(
  query: string,
  filter: string = 'all'
): Promise<SearchResponse> {
  const cleanQuery = query.trim();
  if (!cleanQuery) {
    return {
      query: '',
      topResult: null,
      songs: [],
      videos: [],
      albums: [],
      artists: [],
      playlists: [],
    };
  }

  const normFilter = filter.toLowerCase();
  const payload: Record<string, any> = { query: cleanQuery };
  if (normFilter !== 'all' && FILTER_PARAMS[normFilter]) {
    payload.params = FILTER_PARAMS[normFilter];
  }

  const data = await apiRequest('search', payload);
  const sections =
    data.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents || [];

  const songs: Track[] = [];
  const videos: Track[] = [];
  const albums: BrowseCard[] = [];
  const artists: BrowseCard[] = [];
  const playlists: BrowseCard[] = [];

  if (normFilter !== 'all') {
    const shelf = sections.find((s: any) => s.musicShelfRenderer)
      ?.musicShelfRenderer;
    const contents = shelf?.contents || [];
    for (const item of contents) {
      const parsed = parseResponsiveItem(item);
      if (!parsed) continue;
      if (normFilter === 'songs') {
        const t = toTrack(parsed);
        if (t) songs.push(t);
      } else if (normFilter === 'videos') {
        const t = toTrack(parsed);
        if (t) videos.push(t);
      } else if (normFilter === 'albums') {
        albums.push({ ...toBrowseCard(parsed), type: 'album' });
      } else if (normFilter === 'artists') {
        artists.push({ ...toBrowseCard(parsed), type: 'artist' });
      } else if (normFilter === 'playlists') {
        playlists.push({ ...toBrowseCard(parsed), type: 'playlist' });
      }
    }
    return {
      query: cleanQuery,
      topResult: null,
      songs,
      videos,
      albums,
      artists,
      playlists,
    };
  }

  let topResult: SearchResponse['topResult'] = null;
  const topCard = sections.find((s: any) => s.musicCardShelfRenderer)
    ?.musicCardShelfRenderer;
  if (topCard) {
    const title = topCard.title?.runs?.[0]?.text || '';
    const subtitleRuns = topCard.subtitle?.runs || [];
    const fullSubtitle = subtitleRuns.map((r: any) => r.text).join('');
    const videoId =
      topCard.onTap?.watchEndpoint?.videoId ||
      topCard.buttons?.[0]?.buttonRenderer?.command?.watchEndpoint?.videoId ||
      null;
    const browseId = topCard.onTap?.browseEndpoint?.browseId || null;
    const thumbs =
      topCard.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
    const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;

    if (title) {
      topResult = {
        title,
        type: subtitleRuns[0]?.text || 'top',
        subtitle: fullSubtitle,
        videoId,
        browseId,
        thumbnail: upgradeThumbnailUrl(rawThumb, 600),
      };
    }
  }

  for (const s of sections) {
    if (s.itemSectionRenderer) {
      const items = s.itemSectionRenderer.contents || [];
      for (const it of items) {
        const parsed = parseResponsiveItem(it);
        if (!parsed) continue;
        if (parsed.type === 'song') {
          const t = toTrack(parsed);
          if (t) songs.push(t);
        } else if (parsed.type === 'video') {
          const t = toTrack(parsed);
          if (t) videos.push(t);
        } else if (parsed.type === 'album') albums.push(toBrowseCard(parsed));
        else if (parsed.type === 'artist') artists.push(toBrowseCard(parsed));
        else if (parsed.type === 'playlist')
          playlists.push(toBrowseCard(parsed));
      }
    } else if (s.musicShelfRenderer) {
      const shelfTitle = (
        s.musicShelfRenderer.title?.runs?.[0]?.text || ''
      ).toLowerCase();
      const items = s.musicShelfRenderer.contents || [];
      for (const it of items) {
        const parsed = parseResponsiveItem(it);
        if (!parsed) continue;
        if (shelfTitle.includes('song') || parsed.type === 'song') {
          const t = toTrack(parsed);
          if (t) songs.push(t);
        } else if (shelfTitle.includes('video')) {
          const t = toTrack(parsed);
          if (t) videos.push(t);
        } else if (shelfTitle.includes('album')) {
          albums.push({ ...toBrowseCard(parsed), type: 'album' });
        } else if (shelfTitle.includes('artist')) {
          artists.push({ ...toBrowseCard(parsed), type: 'artist' });
        } else if (shelfTitle.includes('playlist')) {
          playlists.push({ ...toBrowseCard(parsed), type: 'playlist' });
        }
      }
    }
  }

  return {
    query: cleanQuery,
    topResult,
    songs,
    videos,
    albums,
    artists,
    playlists,
  };
}

/**
 * Resolves a direct audio stream using the attached scraper's VISIONOS Innertube client
 * with resilient fallbacks (ANDROID_VR / IOS + oEmbed title rematching).
 */
export async function getAudioStream(
  videoIdOrUrl: string
): Promise<AudioStreamInfo | null> {
  const videoId = extractVideoId(videoIdOrUrl);
  if (!videoId || !isValidVideoId(videoId)) return null;

  const cached = streamCache.get(videoId);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.info;
  }

  const cfg = await getInnertubeConfig();
  const cookieHeader = getOptionalCookieHeader();

  const clientConfigs = [
    {
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
      client: {
        clientName: 'VISIONOS',
        clientVersion: '1.02',
        deviceMake: 'Apple',
        deviceModel: 'RealityDevice17,1',
        osName: 'visionOS',
        osVersion: '26.5.23O471',
        visitorData: cfg.visitorData,
        hl: 'en',
        gl: 'US',
      },
    },
    {
      userAgent:
        'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip',
      client: {
        clientName: 'ANDROID_VR',
        clientVersion: '1.60.19',
        deviceMake: 'Oculus',
        deviceModel: 'Quest 3',
        androidSdkVersion: 32,
        osName: 'Android',
        osVersion: '12L',
        visitorData: cfg.visitorData,
        hl: 'en',
        gl: 'US',
      },
    },
    {
      userAgent:
        'com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X;)',
      client: {
        clientName: 'IOS',
        clientVersion: '19.45.4',
        deviceMake: 'Apple',
        deviceModel: 'iPhone16,2',
        osName: 'iPhone',
        osVersion: '18.1.0.22B83',
        visitorData: cfg.visitorData,
        hl: 'en',
        gl: 'US',
      },
    },
  ];

  async function fetchStreamForId(id: string): Promise<AudioStreamInfo | null> {
    for (const profile of clientConfigs) {
      try {
        const res = await fetch(
          'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'User-Agent': profile.userAgent,
              ...(cookieHeader ? { Cookie: cookieHeader } : {}),
            },
            body: JSON.stringify({
              context: { client: profile.client },
              videoId: id,
            }),
            signal: AbortSignal.timeout(9000),
          }
        );

        if (!res.ok) continue;
        const data = await res.json();
        if (data.playabilityStatus?.status !== 'OK') continue;

        const afs: any[] = data.streamingData?.adaptiveFormats || [];
        const m4aTrack = afs.find((f) => f.itag === 140 && f.url);
        const webmTrack = afs.find((f) => f.itag === 251 && f.url);
        const bestAudio =
          m4aTrack ||
          webmTrack ||
          afs.find((f) => f.mimeType?.includes('audio') && f.url);

        if (!bestAudio?.url || !isAllowedAudioHost(bestAudio.url)) continue;

        const info: AudioStreamInfo = {
          videoId: id,
          itag: bestAudio.itag,
          format: bestAudio.mimeType?.includes('mp4')
            ? 'm4a (aac)'
            : 'webm (opus)',
          mimeType: bestAudio.mimeType?.split(';')[0] || 'audio/mp4',
          bitrate: bestAudio.bitrate,
          audioQuality: bestAudio.audioQuality,
          contentLength: bestAudio.contentLength
            ? Number.parseInt(bestAudio.contentLength, 10)
            : null,
          url: bestAudio.url,
        };

        return info;
      } catch {
        continue;
      }
    }
    return null;
  }

  let stream = await fetchStreamForId(videoId);
  if (stream) {
    streamCache.set(videoId, { info: stream, expiresAt: Date.now() + 15 * 60 * 1000 });
    return stream;
  }

  // Fallback via oEmbed search (matching the provided scraper's exact fallback strategy)
  try {
    const oembedRes = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&format=json`,
      { signal: AbortSignal.timeout(5000) }
    );
    if (oembedRes.ok) {
      const oembed = await oembedRes.json();
      const cleanAuthor = String(oembed.author_name || '')
        .replace(/\s*-\s*Topic/i, '')
        .trim();
      const query = `${cleanAuthor} ${oembed.title || ''}`.trim();
      if (query) {
        const sRes = await searchMusic(query, 'all');
        const altCandidates = [
          sRes.topResult?.videoId,
          ...sRes.songs.map((s) => s.videoId),
          ...sRes.videos.map((v) => v.videoId),
        ].filter((id): id is string => Boolean(id && id !== videoId));

        for (const altId of altCandidates.slice(0, 3)) {
          stream = await fetchStreamForId(altId);
          if (stream) {
            streamCache.set(videoId, {
              info: stream,
              expiresAt: Date.now() + 15 * 60 * 1000,
            });
            return stream;
          }
        }
      }
    }
  } catch {
    // Ignore fallback failure
  }

  return null;
}

export async function getYTMusicLyrics(
  videoId: string
): Promise<{ lyrics: string | null; source: string | null }> {
  if (!isValidVideoId(videoId)) return { lyrics: null, source: null };

  try {
    const nextData = await apiRequest('next', { videoId });
    const tabs =
      nextData.contents?.singleColumnMusicWatchNextResultsRenderer
        ?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs || [];
    const lyricsTab = tabs.find(
      (t: any) =>
        t.tabRenderer?.endpoint?.browseEndpoint
          ?.browseEndpointContextSupportedConfigs
          ?.browseEndpointContextMusicConfig?.pageType ===
        'MUSIC_PAGE_TYPE_TRACK_LYRICS'
    );

    const browseId = lyricsTab?.tabRenderer?.endpoint?.browseEndpoint?.browseId;
    if (!browseId) return { lyrics: null, source: null };

    const browseData = await apiRequest('browse', { browseId });
    const shelf =
      browseData.contents?.sectionListRenderer?.contents?.[0]
        ?.musicDescriptionShelfRenderer;

    const lyricsText =
      shelf?.description?.runs?.map((r: any) => r.text).join('') || null;
    const source =
      shelf?.footer?.runs?.map((r: any) => r.text).join('') || 'YouTube Music';

    return { lyrics: lyricsText, source };
  } catch {
    return { lyrics: null, source: null };
  }
}

async function fetchLrcLibLyrics(
  title: string,
  artist: string,
  durationSeconds: number
): Promise<{ syncedLyrics: string | null; plainLyrics: string | null }> {
  const cleanTitle = title
    .replace(/\s*\((?:Official|Lyric|Audio|Music|Video|Visualizer|Live)[^)]*\)/gi, '')
    .replace(/\s*\[(?:Official|Lyric|Audio|Music|Video|Visualizer|Live)[^\]]*\]/gi, '')
    .trim();
  const cleanArtist = artist
    .replace(/\s*-\s*Topic/i, '')
    .split(',')[0]
    .trim();

  if (!cleanTitle) return { syncedLyrics: null, plainLyrics: null };

  try {
    const params = new URLSearchParams({
      track_name: cleanTitle,
      artist_name: cleanArtist,
    });
    if (durationSeconds > 0) {
      params.set('duration', String(Math.round(durationSeconds)));
    }

    const res = await fetch(`https://lrclib.net/api/get?${params.toString()}`, {
      headers: { 'User-Agent': 'GemaMusic/1.0 (Music Streaming Web App)' },
      signal: AbortSignal.timeout(4500),
    });

    if (res.ok) {
      const data = (await res.json()) as LrcLibCandidate;
      const picked = selectBestLrclibCandidate(
        [data],
        cleanTitle,
        cleanArtist,
        durationSeconds
      );
      if (picked.syncedLyrics) {
        return picked;
      }
    }

    // Search fallback on LRCLIB with strict duration + variant scoring
    const searchParams = new URLSearchParams();
    if (cleanArtist) {
      searchParams.set('track_name', cleanTitle);
      searchParams.set('artist_name', cleanArtist);
    } else {
      searchParams.set('q', cleanTitle);
    }
    const searchRes = await fetch(
      `https://lrclib.net/api/search?${searchParams.toString()}`,
      {
        headers: { 'User-Agent': 'GemaMusic/1.0 (Music Streaming Web App)' },
        signal: AbortSignal.timeout(4500),
      }
    );
    if (searchRes.ok) {
      const items = (await searchRes.json()) as LrcLibCandidate[];
      if (Array.isArray(items) && items.length > 0) {
        const picked = selectBestLrclibCandidate(
          items,
          cleanTitle,
          cleanArtist,
          durationSeconds
        );
        if (picked.syncedLyrics || picked.plainLyrics) {
          return picked;
        }
      }
    }

    // Secondary broad q= search when track_name/artist_name was too restrictive
    if (cleanArtist) {
      const broadParams = new URLSearchParams({
        q: `${cleanArtist} ${cleanTitle}`.trim(),
      });
      const broadRes = await fetch(
        `https://lrclib.net/api/search?${broadParams.toString()}`,
        {
          headers: { 'User-Agent': 'GemaMusic/1.0 (Music Streaming Web App)' },
          signal: AbortSignal.timeout(4500),
        }
      );
      if (broadRes.ok) {
        const items = (await broadRes.json()) as LrcLibCandidate[];
        if (Array.isArray(items) && items.length > 0) {
          return selectBestLrclibCandidate(
            items,
            cleanTitle,
            cleanArtist,
            durationSeconds
          );
        }
      }
    }
  } catch {
    // Graceful fallback to YouTube Music lyrics
  }

  return { syncedLyrics: null, plainLyrics: null };
}

export async function getQueue(videoId: string): Promise<Track[]> {
  if (!isValidVideoId(videoId)) return [];

  try {
    const nextData = await apiRequest('next', {
      videoId,
      playlistId: `RDAMVM${videoId}`,
    });

    const tab0 =
      nextData.contents?.singleColumnMusicWatchNextResultsRenderer
        ?.tabbedRenderer?.watchNextTabbedResultsRenderer?.tabs?.[0];
    const queueList =
      tab0?.tabRenderer?.content?.musicQueueRenderer?.content
        ?.playlistPanelRenderer?.contents || [];

    const queue: Track[] = [];
    for (const item of queueList) {
      const ppr = item.playlistPanelVideoRenderer;
      if (!ppr?.videoId) continue;

      const title = ppr.title?.runs?.[0]?.text || 'Untitled';
      const vId = String(ppr.videoId);
      const runs = ppr.longBylineText?.runs || [];
      const artistName =
        runs
          .filter((r: any) =>
            r.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC')
          )
          .map((r: any) => r.text)
          .join(', ') ||
        runs[0]?.text ||
        'Unknown Artist';
      const duration = ppr.lengthText?.runs?.[0]?.text || null;
      const thumbs = ppr.thumbnail?.thumbnails || [];
      const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;

      queue.push({
        videoId: vId,
        title,
        artist: artistName,
        duration,
        durationSeconds: parseDurationToSeconds(duration),
        thumbnail: toHdArtworkUrl(upgradeThumbnailUrl(rawThumb, 800), 800),
      });
    }

    return queue;
  } catch {
    return [];
  }
}

export async function getTrackDetail(
  videoId: string,
  hints?: { title?: string | null; artist?: string | null; durationSeconds?: number }
): Promise<TrackDetailResponse> {
  if (!isValidVideoId(videoId)) {
    throw new Error('Invalid videoId');
  }

  const [playerData, ytLyrics, queue] = await Promise.all([
    apiRequest('player', { videoId }).catch(() => ({})),
    getYTMusicLyrics(videoId),
    getQueue(videoId),
  ]);

  const vd = playerData?.videoDetails || {};
  const hintedDuration =
    hints?.durationSeconds && Number.isFinite(hints.durationSeconds) && hints.durationSeconds > 0
      ? Math.round(hints.durationSeconds)
      : 0;
  const lengthSeconds =
    Number.parseInt(vd.lengthSeconds, 10) ||
    queue[0]?.durationSeconds ||
    hintedDuration ||
    0;
  const mins = Math.floor(lengthSeconds / 60);
  const secs = String(lengthSeconds % 60).padStart(2, '0');
  const durationText = lengthSeconds > 0 ? `${mins}:${secs}` : '0:00';

  const title = vd.title || hints?.title?.trim() || queue[0]?.title || 'Track';
  const artist =
    String(vd.author || hints?.artist?.trim() || queue[0]?.artist || 'Unknown Artist')
      .replace(/\s*-\s*Topic/i, '')
      .trim() || 'Unknown Artist';

  const thumbs = vd.thumbnail?.thumbnails || [];
  const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;
  // vd.thumbnail is the VIDEO frame; only keep it when it is real square album art.
  const thumbnail =
    toHdArtworkUrl(upgradeThumbnailUrl(rawThumb, 1000), 1000) ||
    toHdArtworkUrl(queue[0]?.thumbnail, 1000) ||
    null;

  // Attempt true time-synced lyrics via LRCLIB, falling back to YTMusic lyrics
  const lrcRes = await fetchLrcLibLyrics(title, artist, lengthSeconds);

  let lyrics: LyricsPayload;
  if (lrcRes.syncedLyrics) {
    const lines = parseLrc(lrcRes.syncedLyrics, lengthSeconds);
    lyrics = {
      synced: true,
      lines,
      plainText: lrcRes.plainLyrics || ytLyrics.lyrics || null,
      source: 'LRCLIB · Sinkronisasi Presisi',
    };
  } else if (ytLyrics.lyrics) {
    const lines = synthesizeSyncedLyrics(ytLyrics.lyrics, lengthSeconds || 210);
    lyrics = {
      synced: false,
      lines,
      plainText: ytLyrics.lyrics,
      source: ytLyrics.source || 'YouTube Music',
    };
  } else if (lrcRes.plainLyrics) {
    const lines = synthesizeSyncedLyrics(
      lrcRes.plainLyrics,
      lengthSeconds || 210
    );
    lyrics = {
      synced: false,
      lines,
      plainText: lrcRes.plainLyrics,
      source: 'LRCLIB',
    };
  } else {
    lyrics = {
      synced: false,
      lines: [],
      plainText: null,
      source: null,
    };
  }

  return {
    videoId,
    title,
    artist,
    duration: durationText,
    durationSeconds: lengthSeconds,
    thumbnail,
    lyrics,
    queue,
  };
}

export async function getAlbum(browseIdOrUrl: string): Promise<AlbumDetail> {
  const browseId = extractBrowseId(browseIdOrUrl);
  if (!browseId || !isValidBrowseId(browseId)) {
    throw new Error('Invalid album browseId');
  }

  const res = await apiRequest('browse', { browseId });
  const tc = res.contents?.twoColumnBrowseResultsRenderer;

  const tab0Hdr =
    tc?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]
      ?.musicResponsiveHeaderRenderer;
  const title = tab0Hdr?.title?.runs?.[0]?.text || 'Album';
  const subtitle =
    tab0Hdr?.subtitle?.runs?.map((r: any) => r.text).join('') || '';
  const secondSubtitle =
    tab0Hdr?.secondSubtitle?.runs?.map((r: any) => r.text).join('') || '';
  const thumbs =
    tab0Hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;
  const thumbnail = upgradeThumbnailUrl(rawThumb, 800);
  const description =
    tab0Hdr?.description?.musicDescriptionShelfRenderer?.description?.runs
      ?.map((r: any) => r.text)
      .join('') || null;

  const albumArtistFallback =
    tab0Hdr?.straplineTextOne?.runs?.map((r: any) => r.text).join('') ||
    subtitle.split('•')[1]?.trim() ||
    title;

  const secContents = tc?.secondaryContents?.sectionListRenderer?.contents || [];
  const shelf = secContents.find((c: any) => c.musicShelfRenderer)
    ?.musicShelfRenderer;
  const trackItems = shelf?.contents || [];

  const tracks: Track[] = [];
  for (const item of trackItems) {
    const ir = item.musicResponsiveListItemRenderer;
    if (!ir) continue;
    const trackTitle =
      ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
        ?.runs?.[0]?.text;
    const duration =
      ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text
        ?.runs?.[0]?.text || null;
    const videoId =
      ir.playlistItemData?.videoId ||
      ir.overlay?.musicItemThumbnailOverlayRenderer?.content
        ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
        ?.videoId;
    if (!videoId || !trackTitle) continue;

    const artists =
      ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
        ?.filter((r: any) => r.navigationEndpoint?.browseEndpoint?.browseId)
        ?.map((r: any) => ({
          name: String(r.text),
          id: r.navigationEndpoint?.browseEndpoint?.browseId as string,
        })) || [];

    tracks.push({
      videoId,
      title: trackTitle,
      artist:
        artists.length > 0
          ? artists.map((a: any) => a.name).join(', ')
          : albumArtistFallback,
      artists,
      album: { name: title, id: browseId },
      duration,
      durationSeconds: parseDurationToSeconds(duration),
      thumbnail: toHdArtworkUrl(thumbnail, 800),
    });
  }

  return {
    browseId,
    title,
    subtitle,
    secondSubtitle,
    thumbnail,
    description,
    totalTracks: tracks.length,
    tracks,
  };
}

export async function getArtist(browseIdOrUrl: string): Promise<ArtistDetail> {
  const browseId = extractBrowseId(browseIdOrUrl);
  if (!browseId || !isValidBrowseId(browseId)) {
    throw new Error('Invalid artist browseId');
  }

  const res = await apiRequest('browse', { browseId });
  const hdr = res.header?.musicImmersiveHeaderRenderer;
  const name = hdr?.title?.runs?.[0]?.text || 'Artis';
  const description =
    hdr?.description?.runs?.map((r: any) => r.text).join('') || null;
  const thumbs =
    hdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;
  const thumbnail = upgradeThumbnailUrl(rawThumb, 1000);

  const sections =
    res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
      ?.content?.sectionListRenderer?.contents || [];

  const topSongs: Track[] = [];
  const albums: BrowseCard[] = [];
  const singles: BrowseCard[] = [];
  const videos: BrowseCard[] = [];
  const similarArtists: BrowseCard[] = [];

  for (const s of sections) {
    if (s.musicShelfRenderer) {
      const items = s.musicShelfRenderer.contents || [];
      for (const it of items) {
        const parsed = parseResponsiveItem(it);
        if (!parsed) continue;
        const t = toTrack(parsed);
        if (t) {
          if (t.artist === 'Unknown Artist') t.artist = name;
          topSongs.push(t);
        }
      }
    } else if (s.musicCarouselShelfRenderer) {
      const title = (
        s.musicCarouselShelfRenderer.header
          ?.musicCarouselShelfBasicHeaderRenderer?.title?.runs
          ?.map((r: any) => r.text)
          .join('') || ''
      ).toLowerCase();
      const items = s.musicCarouselShelfRenderer.contents || [];

      for (const it of items) {
        const twoRow = it.musicTwoRowItemRenderer;
        if (!twoRow) continue;

        const itTitle = twoRow.title?.runs?.[0]?.text || '';
        const itSubtitle =
          twoRow.subtitle?.runs?.map((r: any) => r.text).join('') || '';
        const bId = twoRow.navigationEndpoint?.browseEndpoint?.browseId || null;
        const vId = twoRow.navigationEndpoint?.watchEndpoint?.videoId || null;
        const itThumbs =
          twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail
            ?.thumbnails || [];
        const rawItThumb = itThumbs.length
          ? itThumbs[itThumbs.length - 1].url
          : null;

        const obj: BrowseCard = {
          type: 'album',
          title: itTitle,
          subtitle: itSubtitle,
          browseId: bId,
          videoId: vId,
          thumbnail: upgradeThumbnailUrl(rawItThumb, 600),
        };

        if (title.includes('album')) albums.push({ ...obj, type: 'album' });
        else if (title.includes('single') || title.includes('ep'))
          singles.push({ ...obj, type: 'album' });
        else if (title.includes('video')) videos.push({ ...obj, type: 'video' });
        else if (title.includes('fans might') || title.includes('similar'))
          similarArtists.push({ ...obj, type: 'artist' });
      }
    }
  }

  return {
    browseId,
    name,
    description,
    thumbnail,
    topSongs,
    albums,
    singles,
    videos,
    similarArtists,
  };
}

export async function getPlaylist(
  browseIdOrUrl: string
): Promise<PlaylistDetail> {
  const browseId = extractBrowseId(browseIdOrUrl);
  if (!browseId || !isValidBrowseId(browseId)) {
    throw new Error('Invalid playlist browseId');
  }

  const res = await apiRequest('browse', { browseId });
  const tc = res.contents?.twoColumnBrowseResultsRenderer;

  const tabHdr =
    tc?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents?.[0]
      ?.musicResponsiveHeaderRenderer;
  const title = tabHdr?.title?.runs?.[0]?.text || 'Playlist';
  const subtitle =
    tabHdr?.subtitle?.runs?.map((r: any) => r.text).join('') || '';
  const secondSubtitle =
    tabHdr?.secondSubtitle?.runs?.map((r: any) => r.text).join('') || '';
  const description =
    tabHdr?.description?.musicDescriptionShelfRenderer?.description?.runs
      ?.map((r: any) => r.text)
      .join('') || null;
  const thumbs =
    tabHdr?.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
  const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;
  const thumbnail = upgradeThumbnailUrl(rawThumb, 800);

  const rawTracks =
    tc?.secondaryContents?.sectionListRenderer?.contents?.[0]
      ?.musicPlaylistShelfRenderer?.contents || [];

  const tracks: Track[] = [];
  for (const item of rawTracks) {
    const ir = item.musicResponsiveListItemRenderer;
    if (!ir) continue;
    const trackTitle =
      ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
        ?.runs?.[0]?.text;
    const videoId =
      ir.playlistItemData?.videoId ||
      ir.overlay?.musicItemThumbnailOverlayRenderer?.content
        ?.musicPlayButtonRenderer?.playNavigationEndpoint?.watchEndpoint
        ?.videoId;
    if (!videoId || !trackTitle) continue;

    const col1Runs =
      ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text
        ?.runs || [];
    const artists = col1Runs
      .filter((r: any) => r.navigationEndpoint?.browseEndpoint?.browseId)
      .map((r: any) => ({
        name: String(r.text),
        id: r.navigationEndpoint?.browseEndpoint?.browseId as string,
      }));
    const duration =
      ir.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text
        ?.runs?.[0]?.text || null;
    const itThumbs =
      ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
    const rawItThumb = itThumbs.length
      ? itThumbs[itThumbs.length - 1].url
      : null;

    tracks.push({
      videoId,
      title: trackTitle,
      artist:
        artists.length > 0
          ? artists.map((a: any) => a.name).join(', ')
          : col1Runs[0]?.text || 'Unknown Artist',
      artists,
      duration,
      durationSeconds: parseDurationToSeconds(duration),
      thumbnail: toHdArtworkUrl(upgradeThumbnailUrl(rawItThumb, 800), 800),
    });
  }

  return {
    browseId,
    title,
    subtitle,
    secondSubtitle,
    description,
    thumbnail,
    totalTracks: tracks.length,
    tracks,
  };
}

export async function getCharts(): Promise<TopArtistChart[]> {
  try {
    const res = await apiRequest('browse', { browseId: 'FEmusic_charts' });
    const sections =
      res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents || [];

    const topArtists: TopArtistChart[] = [];

    for (const s of sections) {
      const carousel = s.musicCarouselShelfRenderer;
      if (!carousel) continue;
      const title = (
        carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs
          ?.map((r: any) => r.text)
          .join('') || ''
      ).toLowerCase();
      if (!title.includes('artist')) continue;
      const items = carousel.contents || [];

      items.forEach((it: any, idx: number) => {
        const twoRow = it.musicTwoRowItemRenderer;
        const ir = it.musicResponsiveListItemRenderer;

        if (twoRow) {
          const itemTitle = twoRow.title?.runs?.[0]?.text;
          const itemSubtitle =
            twoRow.subtitle?.runs?.map((r: any) => r.text).join('') || '';
          const bId =
            twoRow.navigationEndpoint?.browseEndpoint?.browseId || null;
          const thumbs =
            twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail
              ?.thumbnails || [];
          const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;

          if (itemTitle) {
            topArtists.push({
              rank: idx + 1,
              name: itemTitle,
              subscribers: itemSubtitle,
              browseId: bId,
              thumbnail: upgradeThumbnailUrl(rawThumb, 600),
            });
          }
        } else if (ir) {
          const itemTitle =
            ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
              ?.runs?.[0]?.text;
          const itemSubtitle =
            ir.flexColumns?.[1]?.musicResponsiveListItemFlexColumnRenderer?.text?.runs
              ?.map((r: any) => r.text)
              .join('') || '';
          const bId =
            ir.navigationEndpoint?.browseEndpoint?.browseId ||
            ir.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
              ?.runs?.[0]?.navigationEndpoint?.browseEndpoint?.browseId ||
            null;
          const thumbs =
            ir.thumbnail?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
          const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;

          if (itemTitle) {
            topArtists.push({
              rank: idx + 1,
              name: itemTitle,
              subscribers: itemSubtitle,
              browseId: bId,
              thumbnail: upgradeThumbnailUrl(rawThumb, 600),
            });
          }
        }
      });
    }

    return topArtists.slice(0, 12);
  } catch {
    return [];
  }
}

export async function getExplore(): Promise<ExploreCategory[]> {
  try {
    const res = await apiRequest('browse', { browseId: 'FEmusic_explore' });
    const sections =
      res.contents?.singleColumnBrowseResultsRenderer?.tabs?.[0]?.tabRenderer
        ?.content?.sectionListRenderer?.contents || [];

    const categories: ExploreCategory[] = [];
    for (const s of sections) {
      const carousel = s.musicCarouselShelfRenderer;
      if (!carousel) continue;
      const title =
        carousel.header?.musicCarouselShelfBasicHeaderRenderer?.title?.runs
          ?.map((r: any) => r.text)
          .join('') || '';
      const items = carousel.contents || [];

      const parsedItems: BrowseCard[] = [];
      for (const it of items) {
        const twoRow = it.musicTwoRowItemRenderer;
        if (!twoRow) continue;
        const itTitle = twoRow.title?.runs?.[0]?.text || '';
        const itSubtitle =
          twoRow.subtitle?.runs?.map((r: any) => r.text).join('') || '';
        const bId = twoRow.navigationEndpoint?.browseEndpoint?.browseId || null;
        const vId = twoRow.navigationEndpoint?.watchEndpoint?.videoId || null;
        const thumbs =
          twoRow.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail
            ?.thumbnails || [];
        const rawThumb = thumbs.length ? thumbs[thumbs.length - 1].url : null;

        if (!itTitle) continue;
        const cardType: BrowseCard['type'] = vId
          ? 'song'
          : bId?.startsWith('UC')
            ? 'artist'
            : bId?.startsWith('VL')
              ? 'playlist'
              : 'album';

        parsedItems.push({
          type: cardType,
          title: itTitle,
          subtitle: itSubtitle,
          browseId: bId,
          videoId: vId,
          thumbnail: toHdArtworkUrl(upgradeThumbnailUrl(rawThumb, 800), 800),
        });
      }

      if (title && parsedItems.length > 0) {
        categories.push({ title, items: parsedItems.slice(0, 12) });
      }
    }

    return categories;
  } catch {
    return [];
  }
}

export async function getHomeFeed(): Promise<HomeFeedData> {
  if (homeFeedCache && homeFeedCache.expiresAt > Date.now()) {
    return homeFeedCache.data;
  }

  try {
    const [
      exploreCategories,
      topArtists,
      indoPrimary,
      indoSecondary,
      globalPrimary,
      globalSecondary,
    ] = await Promise.all([
      getExplore(),
      getCharts(),
      searchMusic('Bernadya Satu Bulan', 'songs').catch(() => null),
      searchMusic('Sal Priadi Gala Bunga Matahari Tulus Juicy Luicy', 'songs').catch(
        () => null
      ),
      searchMusic('Lady Gaga Bruno Mars Die With A Smile', 'songs').catch(
        () => null
      ),
      searchMusic('Billie Eilish Birds of a Feather SZA The Weeknd', 'songs').catch(
        () => null
      ),
    ]);

    const seenIds = new Set<string>();
    const seenTitles = new Set<string>();

    const dedupe = (list: Track[]) =>
      list.filter((t) => {
        if (!isGenuineSong(t) || seenIds.has(t.videoId)) return false;
        const titleKey = normalizeTrackKey(t.title);
        if (titleKey && seenTitles.has(titleKey)) return false;
        seenIds.add(t.videoId);
        if (titleKey) seenTitles.add(titleKey);
        return true;
      });

    const uniqueIndo = dedupe([
      ...(indoPrimary?.songs || []).slice(0, 6),
      ...(indoSecondary?.songs || []).slice(0, 8),
    ]);
    const uniqueGlobal = dedupe([
      ...(globalPrimary?.songs || []).slice(0, 6),
      ...(globalSecondary?.songs || []).slice(0, 8),
    ]);

    const featured = uniqueIndo[0] || uniqueGlobal[0] || null;
    const quickPicks = [...uniqueIndo.slice(0, 5), ...uniqueGlobal.slice(0, 4)].slice(
      0,
      9
    );

    const data: HomeFeedData = {
      featured,
      quickPicks,
      trendingTracks: uniqueGlobal.slice(0, 10),
      indonesianHits: uniqueIndo.slice(0, 10),
      topArtists,
      exploreCategories: exploreCategories.slice(0, 4),
      source: 'live',
    };

    if (featured || quickPicks.length > 0 || exploreCategories.length > 0) {
      homeFeedCache = { data, expiresAt: Date.now() + 10 * 60 * 1000 };
    }

    return data;
  } catch {
    return {
      featured: null,
      quickPicks: [],
      trendingTracks: [],
      indonesianHits: [],
      topArtists: [],
      exploreCategories: [],
      source: 'fallback',
    };
  }
}

export async function getSearchSuggestions(query: string): Promise<string[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const results: string[] = [];
  const seen = new Set<string>();
  const pushUnique = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    results.push(trimmed);
  };

  try {
    const data = await apiRequest('music/get_search_suggestions', {
      input: clean,
    });
    const sections = data?.contents || [];
    for (const section of sections) {
      const contents =
        section?.searchSuggestionsSectionRenderer?.contents || [];
      for (const item of contents) {
        const ssr = item?.searchSuggestionRenderer;
        if (ssr) {
          const text =
            ssr.suggestion?.runs?.map((r: any) => r.text).join('') ||
            ssr.navigationEndpoint?.searchEndpoint?.query ||
            '';
          pushUnique(text);
          continue;
        }
        const mrl = item?.musicResponsiveListItemRenderer;
        if (mrl) {
          const title =
            mrl.flexColumns?.[0]?.musicResponsiveListItemFlexColumnRenderer?.text
              ?.runs?.[0]?.text || '';
          pushUnique(title);
        }
      }
    }
  } catch {
    // Fall through to lightweight YouTube suggestion fallback
  }

  if (results.length > 0) {
    return results.slice(0, 8);
  }

  try {
    const res = await fetch(
      `https://suggestqueries-clients6.youtube.com/complete/search?client=firefox&ds=yt&q=${encodeURIComponent(clean)}`,
      { signal: AbortSignal.timeout(4000) }
    );
    if (res.ok) {
      const parsed = await res.json();
      const list = Array.isArray(parsed?.[1]) ? parsed[1] : [];
      for (const entry of list) {
        if (typeof entry === 'string') pushUnique(entry);
      }
    }
  } catch {
    // Graceful empty return
  }

  return results.slice(0, 8);
}

const RADIO_STATION_DEFS: Array<{
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  accent: string;
  query: string;
}> = [
  {
    id: 'gemahits-1',
    title: 'GemaHits 1',
    subtitle: 'Pop Indonesia & Balada Pilihan',
    tagline: 'Stasiun Utama · Indonesia',
    accent: 'from-[#8E1B31] via-[#3A121D] to-[#121016]',
    query: 'Bernadya Tulus Sal Priadi Juicy Luicy Mahalini',
  },
  {
    id: 'gemaglobal',
    title: 'GemaGlobal',
    subtitle: 'Top Hits Dunia & Rilis Terkini',
    tagline: 'Tangga Global · Nonstop',
    accent: 'from-[#1F3A68] via-[#15203B] to-[#101218]',
    query: 'Billie Eilish The Weeknd Bruno Mars Sabrina Carpenter',
  },
  {
    id: 'gemachill',
    title: 'GemaChill',
    subtitle: 'R&B Tengah Malam & Lo-Fi Halus',
    tagline: 'Suasana Santai · Larut Malam',
    accent: 'from-[#3B2667] via-[#1E1736] to-[#101016]',
    query: 'Frank Ocean SZA Daniel Caesar Keshi Joji',
  },
  {
    id: 'gemaindie',
    title: 'GemaIndie',
    subtitle: 'Indie Nusantara, Senja & Folk',
    tagline: 'Kurasi Alternatif · Indonesia',
    accent: 'from-[#194B43] via-[#112A27] to-[#0E1314]',
    query: 'Hindia Nadin Amizah Reality Club Feast Fourtwnty',
  },
  {
    id: 'gemaacoustic',
    title: 'GemaAkustik',
    subtitle: 'Gitar Akustik, Kopi & Fokus',
    tagline: 'Akustik Hangat · Sepanjang Hari',
    accent: 'from-[#5E3A1E] via-[#2B1C12] to-[#12100E]',
    query: 'John Mayer Ed Sheeran Acoustic Pamungkas',
  },
  {
    id: 'gemajpop',
    title: 'GemaTokyo',
    subtitle: 'J-Pop, City Pop & Anime Hits',
    tagline: 'Stasiun Asia · Pilihan Editor',
    accent: 'from-[#6B2358] via-[#2D132B] to-[#120F16]',
    query: 'Fujii Kaze YOASOBI Kenshi Yonezu Ado',
  },
];

export async function getRadioStations(): Promise<RadioStation[]> {
  if (radioStationsCache && radioStationsCache.expiresAt > Date.now()) {
    return radioStationsCache.data;
  }

  const results = await Promise.all(
    RADIO_STATION_DEFS.map(async (def) => {
      try {
        const res = await searchMusic(def.query, 'songs');
        const seen = new Set<string>();
        const tracks = (res.songs || [])
          .filter((t) => {
            if (!t.videoId || seen.has(t.videoId)) return false;
            if (t.durationSeconds && t.durationSeconds > 540) return false;
            seen.add(t.videoId);
            return true;
          })
          .slice(0, 12);
        return {
          id: def.id,
          title: def.title,
          subtitle: def.subtitle,
          tagline: def.tagline,
          accent: def.accent,
          tracks,
        } satisfies RadioStation;
      } catch {
        return {
          id: def.id,
          title: def.title,
          subtitle: def.subtitle,
          tagline: def.tagline,
          accent: def.accent,
          tracks: [],
        } satisfies RadioStation;
      }
    })
  );

  const nonEmpty = results.filter((st) => st.tracks.length > 0);
  if (nonEmpty.length > 0) {
    radioStationsCache = {
      data: nonEmpty,
      expiresAt: Date.now() + 15 * 60 * 1000,
    };
  }
  return nonEmpty;
}

export async function getStationTracks(seedVideoId: string): Promise<Track[]> {
  if (!isValidVideoId(seedVideoId)) return [];
  const queue = await getQueue(seedVideoId);
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const track of queue) {
    if (!track.videoId || seen.has(track.videoId)) continue;
    seen.add(track.videoId);
    out.push(track);
  }
  return out.slice(0, 24);
}



/* -------------------------------------------------------------------------- */
/*  Ranked charts (Top 100 / Top 25) — always exactly `size` songs when possible */
/* -------------------------------------------------------------------------- */

function extractShelfContinuationToken(shelf: any): string | null {
  return (
    shelf?.continuations?.[0]?.nextContinuationData?.continuation ||
    shelf?.contents
      ?.map((c: any) => c?.continuationItemRenderer)
      .find(Boolean)?.continuationEndpoint?.continuationCommand?.token ||
    null
  );
}

function parseSongItems(items: any[]): Track[] {
  const out: Track[] = [];
  for (const item of items || []) {
    const parsed = parseResponsiveItem(item);
    if (!parsed) continue;
    const t = toTrack(parsed);
    if (t) out.push(t);
  }
  return out;
}

/**
 * Searches songs and follows the continuation token so one query yields ~40 songs
 * instead of ~20. Any failure after the first page simply returns what was collected.
 */
export async function searchSongsPaged(
  query: string,
  pages: number = 2
): Promise<Track[]> {
  const clean = query.trim();
  if (!clean) return [];

  const first = await apiRequest('search', {
    query: clean,
    params: FILTER_PARAMS.songs,
  });
  const sections =
    first.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content
      ?.sectionListRenderer?.contents || [];
  const shelf = sections.find((s: any) => s.musicShelfRenderer)?.musicShelfRenderer;
  const songs: Track[] = parseSongItems(shelf?.contents || []);

  let token = extractShelfContinuationToken(shelf);
  for (let page = 1; page < pages && token; page++) {
    try {
      const encoded = encodeURIComponent(token);
      const next = await apiRequest(
        'search',
        {},
        `&ctoken=${encoded}&continuation=${encoded}&type=next`
      );
      const cont = next.continuationContents?.musicShelfContinuation;
      const appended =
        next.onResponseReceivedActions?.[0]?.appendContinuationItemsAction
          ?.continuationItems;
      const items = cont?.contents || appended || [];
      songs.push(...parseSongItems(items));
      token =
        cont?.continuations?.[0]?.nextContinuationData?.continuation ||
        items
          .map((c: any) => c?.continuationItemRenderer)
          .find(Boolean)?.continuationEndpoint?.continuationCommand?.token ||
        null;
    } catch {
      break;
    }
  }
  return songs;
}

const chartSongsCache = new Map<
  string,
  { value: { tracks: Track[]; complete: boolean }; expiresAt: number }
>();
const CHART_CACHE_TTL_MS = 30 * 60 * 1000;

/**
 * Builds a ranked chart of exactly `size` unique songs with real square cover art:
 * every query is fetched in parallel (2 pages each), results are interleaved round-robin
 * and de-duplicated. `complete` is false only if the catalog could not supply `size` songs.
 */
export async function getChartSongs(
  cacheKey: string,
  queries: string[],
  size: number
): Promise<{ tracks: Track[]; complete: boolean }> {
  const cached = chartSongsCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  const pages = size > 50 ? 3 : 2;
  const settled = await Promise.allSettled(
    queries.map((q) => searchSongsPaged(q, pages))
  );
  const sources = settled
    .filter((r): r is PromiseFulfilledResult<Track[]> => r.status === 'fulfilled')
    .map((r) => r.value);

  const tracks = mergeRankedTracks(sources, size);
  const value = { tracks, complete: tracks.length >= size };

  // Only cache useful results so a transient upstream failure is retried quickly.
  if (tracks.length > 0) {
    if (chartSongsCache.size > 40) {
      const oldest = chartSongsCache.keys().next().value;
      if (oldest !== undefined) chartSongsCache.delete(oldest);
    }
    chartSongsCache.set(cacheKey, {
      value,
      expiresAt: Date.now() + (value.complete ? CHART_CACHE_TTL_MS : 3 * 60 * 1000),
    });
  }
  return value;
}

const artworkLookupCache = new Map<
  string,
  { thumbnail: string | null; expiresAt: number }
>();

/**
 * Finds the real square album cover for a track whose own thumbnail was only a video frame.
 * One lightweight songs-only search; cached for 6 hours.
 */
export async function resolveSongArtwork(
  videoId: string,
  title: string,
  artist: string
): Promise<string | null> {
  const key = `${videoId}|${title.toLowerCase()}|${artist.toLowerCase()}`;
  const cached = artworkLookupCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.thumbnail;

  let thumbnail: string | null = null;
  const cleanTitle = title.trim();
  if (cleanTitle) {
    try {
      const res = await searchMusic(`${cleanTitle} ${artist}`.trim(), 'songs');
      const wanted = normalizeTrackKey(cleanTitle);
      const artistKey = artist.toLowerCase().split(/[,&]/)[0].trim();
      const withArt = res.songs.filter((t) => toHdArtworkUrl(t.thumbnail));
      const best =
        withArt.find((t) => t.videoId === videoId) ||
        withArt.find(
          (t) =>
            normalizeTrackKey(t.title) === wanted &&
            (!artistKey || t.artist.toLowerCase().includes(artistKey))
        ) ||
        withArt.find((t) => normalizeTrackKey(t.title) === wanted);
      thumbnail = toHdArtworkUrl(best?.thumbnail, 1000);
    } catch {
      thumbnail = null;
    }
  }

  if (artworkLookupCache.size > 300) {
    const oldest = artworkLookupCache.keys().next().value;
    if (oldest !== undefined) artworkLookupCache.delete(oldest);
  }
  artworkLookupCache.set(key, {
    thumbnail,
    expiresAt: Date.now() + (thumbnail ? 6 * 60 * 60 * 1000 : 20 * 60 * 1000),
  });
  return thumbnail;
}
