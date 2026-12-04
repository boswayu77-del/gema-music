export interface ArtistRef {
  name: string;
  id?: string | null;
}

export interface AlbumRef {
  name: string;
  id?: string | null;
}

export interface Track {
  videoId: string;
  title: string;
  artist: string;
  artists?: ArtistRef[];
  album?: AlbumRef | null;
  duration?: string | null;
  durationSeconds?: number;
  thumbnail: string | null;
  plays?: string | null;
}

export interface BrowseCard {
  type: 'album' | 'artist' | 'playlist' | 'song' | 'video';
  title: string;
  subtitle?: string;
  videoId?: string | null;
  browseId?: string | null;
  thumbnail: string | null;
}

export interface TopResult {
  title: string;
  type: string;
  subtitle: string;
  videoId?: string | null;
  browseId?: string | null;
  thumbnail: string | null;
}

export interface SearchResponse {
  query: string;
  topResult: TopResult | null;
  songs: Track[];
  videos: Track[];
  albums: BrowseCard[];
  artists: BrowseCard[];
  playlists: BrowseCard[];
}

export interface LyricLine {
  id: string;
  time: number;
  endTime: number;
  text: string;
  isInterlude?: boolean;
}

export interface LyricsPayload {
  synced: boolean;
  lines: LyricLine[];
  plainText: string | null;
  source: string | null;
}

export interface TrackDetailResponse {
  videoId: string;
  title: string;
  artist: string;
  duration: string;
  durationSeconds: number;
  thumbnail: string | null;
  lyrics: LyricsPayload;
  queue: Track[];
}

export interface AlbumDetail {
  browseId: string;
  title: string;
  subtitle: string;
  secondSubtitle: string;
  thumbnail: string | null;
  description: string | null;
  totalTracks: number;
  tracks: Track[];
}

export interface PlaylistDetail {
  browseId: string;
  title: string;
  subtitle: string;
  secondSubtitle: string;
  thumbnail: string | null;
  description: string | null;
  totalTracks: number;
  tracks: Track[];
}

export interface ArtistDetail {
  browseId: string;
  name: string;
  description: string | null;
  thumbnail: string | null;
  topSongs: Track[];
  albums: BrowseCard[];
  singles: BrowseCard[];
  videos: BrowseCard[];
  similarArtists: BrowseCard[];
}

export interface ExploreCategory {
  title: string;
  items: BrowseCard[];
}

export interface TopArtistChart {
  rank: number;
  name: string;
  subscribers: string;
  browseId: string | null;
  thumbnail: string | null;
}

export interface HomeFeedData {
  featured: Track | null;
  quickPicks: Track[];
  trendingTracks: Track[];
  indonesianHits: Track[];
  topArtists: TopArtistChart[];
  exploreCategories: ExploreCategory[];
  source: 'live' | 'fallback';
}

export interface UserPlaylist {
  id: string;
  name: string;
  description: string;
  tracks: Track[];
  createdAt: number;
  updatedAt: number;
}

export interface RadioStation {
  id: string;
  title: string;
  subtitle: string;
  tagline: string;
  accent: string;
  tracks: Track[];
}

export type RepeatMode = 'off' | 'all' | 'one';

export type SleepTimerMode = 'off' | '15' | '30' | '45' | '60' | 'end_of_track';

export type PlaybackRate = 0.75 | 1 | 1.25 | 1.5;

export type EqPresetId =
  | 'flat'
  | 'bass'
  | 'vocal'
  | 'acoustic'
  | 'late_night'
  | 'electronic'
  | 'custom';

export type CrossfadeSeconds = 0 | 3 | 5 | 8 | 12;

export interface EqSettings {
  preset: EqPresetId;
  /** 5-band gains in dB (-12 to +12) for 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz */
  bands: [number, number, number, number, number];
}

export interface TrackPlayStat {
  track: Track;
  playCount: number;
  listenedSeconds: number;
  lastPlayedAt: number;
}

export interface ListeningStats {
  totalSeconds: number;
  totalPlays: number;
  tracks: Record<string, TrackPlayStat>;
}

export interface ArtistReplayStat {
  name: string;
  browseId?: string | null;
  playCount: number;
  listenedSeconds: number;
  thumbnail: string | null;
}

export interface ReplaySummary {
  totalSeconds: number;
  totalMinutes: number;
  totalPlays: number;
  uniqueTracks: number;
  uniqueArtists: number;
  topTracks: TrackPlayStat[];
  topArtists: ArtistReplayStat[];
}

export interface SharedPlaylistPayload {
  name: string;
  description: string;
  tracks: Track[];
}

export interface LibraryBackupPayload {
  version: 1;
  app: 'GemaMusic';
  exportedAt: string;
  playlists: UserPlaylist[];
  favorites: Track[];
  stats?: ListeningStats;
}

export type LyricsTranslationLang = 'id' | 'en';

export interface LyricsTranslationPayload {
  targetLang: LyricsTranslationLang;
  translations: Record<string, string>;
}

export type FullScreenPanel = 'lyrics' | 'queue' | 'related' | 'cover';

export type NavRoute =
  | { view: 'home' }
  | { view: 'explore' }
  | { view: 'radio' }
  | { view: 'search'; initialQuery?: string }
  | { view: 'playlists' }
  | { view: 'user-playlist'; playlistId: string }
  | { view: 'favorites' }
  | { view: 'replay' }
  | { view: 'chart'; chartId: string }
  | { view: 'flutter-plugin' }
  | { view: 'album'; browseId: string; title?: string }
  | { view: 'playlist'; browseId: string; title?: string }
  | { view: 'artist'; browseId: string; title?: string };
