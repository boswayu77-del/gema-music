import type {
  ArtistReplayStat,
  LibraryBackupPayload,
  ListeningStats,
  ReplaySummary,
  SharedPlaylistPayload,
  Track,
  TrackPlayStat,
  UserPlaylist,
} from './types';

export const EMPTY_LISTENING_STATS: ListeningStats = {
  totalSeconds: 0,
  totalPlays: 0,
  tracks: {},
};

const MAX_SHARED_TRACKS = 30;
const MAX_STAT_TRACKS = 200;

interface CompactSharedTrack {
  v: string;
  t: string;
  a: string;
  d?: string | null;
  s?: number;
  th?: string | null;
}

interface CompactSharedPlaylist {
  n: string;
  desc?: string;
  tr: CompactSharedTrack[];
}

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const b64 =
    typeof btoa === 'function'
      ? btoa(binary)
      : Buffer.from(bytes).toString('base64');
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(encoded: string): string {
  const normalized = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + '='.repeat(padLen);

  if (typeof atob === 'function') {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder().decode(bytes);
  }
  return Buffer.from(padded, 'base64').toString('utf-8');
}

function isSafeThumbnailUrl(url: unknown): string | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return null;
}

function sanitizeTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<Track>;
  const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!videoId || !title || videoId.length > 32) return null;

  return {
    videoId,
    title: title.slice(0, 140),
    artist:
      typeof obj.artist === 'string' && obj.artist.trim()
        ? obj.artist.trim().slice(0, 120)
        : 'Artis',
    duration: typeof obj.duration === 'string' ? obj.duration.slice(0, 16) : null,
    durationSeconds:
      typeof obj.durationSeconds === 'number' && Number.isFinite(obj.durationSeconds)
        ? Math.max(0, Math.round(obj.durationSeconds))
        : undefined,
    thumbnail: isSafeThumbnailUrl(obj.thumbnail),
    artists: Array.isArray(obj.artists)
      ? obj.artists
          .filter((a) => a && typeof a.name === 'string' && a.name.trim())
          .slice(0, 4)
          .map((a) => ({
            name: a.name.trim().slice(0, 80),
            id: typeof a.id === 'string' ? a.id : null,
          }))
      : undefined,
    album:
      obj.album && typeof obj.album.name === 'string'
        ? {
            name: obj.album.name.trim().slice(0, 120),
            id: typeof obj.album.id === 'string' ? obj.album.id : null,
          }
        : null,
  };
}

export function encodeSharedPlaylist(
  playlist: Pick<UserPlaylist, 'name' | 'description' | 'tracks'>
): string {
  const compact: CompactSharedPlaylist = {
    n: playlist.name.trim().slice(0, 80) || 'Playlist GemaMusic',
    desc: playlist.description?.trim().slice(0, 180) || undefined,
    tr: playlist.tracks.slice(0, MAX_SHARED_TRACKS).map((track) => ({
      v: track.videoId,
      t: track.title.slice(0, 100),
      a: track.artist.slice(0, 80),
      ...(track.duration ? { d: track.duration } : {}),
      ...(track.durationSeconds ? { s: Math.round(track.durationSeconds) } : {}),
      ...(track.thumbnail ? { th: track.thumbnail } : {}),
    })),
  };
  return toBase64Url(JSON.stringify(compact));
}

export function decodeSharedPlaylist(encoded: string): SharedPlaylistPayload | null {
  if (!encoded || typeof encoded !== 'string' || encoded.length > 24000) {
    return null;
  }
  try {
    const json = fromBase64Url(encoded);
    const parsed = JSON.parse(json) as Partial<CompactSharedPlaylist>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.tr)) {
      return null;
    }

    const name =
      typeof parsed.n === 'string' && parsed.n.trim()
        ? parsed.n.trim().slice(0, 80)
        : 'Playlist Bersama';
    const description =
      typeof parsed.desc === 'string' ? parsed.desc.trim().slice(0, 180) : '';

    const seen = new Set<string>();
    const tracks: Track[] = [];
    for (const item of parsed.tr.slice(0, MAX_SHARED_TRACKS)) {
      if (!item || typeof item.v !== 'string' || typeof item.t !== 'string') {
        continue;
      }
      const videoId = item.v.trim();
      const title = item.t.trim();
      if (!videoId || !title || seen.has(videoId)) continue;
      seen.add(videoId);
      tracks.push({
        videoId,
        title: title.slice(0, 140),
        artist:
          typeof item.a === 'string' && item.a.trim()
            ? item.a.trim().slice(0, 120)
            : 'Artis',
        duration: typeof item.d === 'string' ? item.d : null,
        durationSeconds:
          typeof item.s === 'number' && Number.isFinite(item.s)
            ? Math.max(0, Math.round(item.s))
            : undefined,
        thumbnail: isSafeThumbnailUrl(item.th),
      });
    }

    if (tracks.length === 0) return null;
    return { name, description, tracks };
  } catch {
    return null;
  }
}

export function buildSharePlaylistUrl(
  origin: string,
  playlist: Pick<UserPlaylist, 'name' | 'description' | 'tracks'>
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const payload = encodeSharedPlaylist(playlist);
  return `${cleanOrigin}/?pl=${encodeURIComponent(payload)}`;
}

export function exportLibraryBackup(data: {
  playlists: UserPlaylist[];
  favorites: Track[];
  stats: ListeningStats;
}): LibraryBackupPayload {
  return {
    version: 1,
    app: 'GemaMusic',
    exportedAt: new Date().toISOString(),
    playlists: data.playlists,
    favorites: data.favorites,
    stats: data.stats,
  };
}

export interface LibraryImportResult {
  ok: boolean;
  error?: string;
  playlists?: UserPlaylist[];
  favorites?: Track[];
  stats?: ListeningStats;
  addedPlaylists?: number;
  addedFavorites?: number;
}

export function parseAndMergeLibraryBackup(
  rawJson: string,
  current: {
    playlists: UserPlaylist[];
    favorites: Track[];
    stats: ListeningStats;
  }
): LibraryImportResult {
  if (!rawJson || typeof rawJson !== 'string' || rawJson.length > 2_000_000) {
    return { ok: false, error: 'File cadangan tidak valid atau terlalu besar.' };
  }

  let parsed: Partial<LibraryBackupPayload>;
  try {
    parsed = JSON.parse(rawJson) as Partial<LibraryBackupPayload>;
  } catch {
    return { ok: false, error: 'Format JSON tidak dapat dibaca.' };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Struktur cadangan tidak dikenali.' };
  }

  const incomingFavoritesRaw = Array.isArray(parsed.favorites)
    ? parsed.favorites
    : [];
  const incomingPlaylistsRaw = Array.isArray(parsed.playlists)
    ? parsed.playlists
    : [];

  if (
    !Array.isArray(parsed.playlists) &&
    !Array.isArray(parsed.favorites) &&
    !parsed.stats
  ) {
    return {
      ok: false,
      error: 'File tidak berisi data playlist, favorit, atau statistik GemaMusic.',
    };
  }

  // Merge favorites without duplicates
  const existingFavIds = new Set(current.favorites.map((t) => t.videoId));
  const mergedFavorites: Track[] = [...current.favorites];
  let addedFavorites = 0;

  for (const rawTrack of incomingFavoritesRaw) {
    const clean = sanitizeTrack(rawTrack);
    if (!clean || existingFavIds.has(clean.videoId)) continue;
    existingFavIds.add(clean.videoId);
    mergedFavorites.push(clean);
    addedFavorites += 1;
  }

  // Merge playlists safely (matching ID or exact name+count skipped; new ones imported)
  const existingPlIds = new Set(current.playlists.map((p) => p.id));
  const mergedPlaylists: UserPlaylist[] = [...current.playlists];
  let addedPlaylists = 0;
  const now = Date.now();

  for (const rawPl of incomingPlaylistsRaw) {
    if (!rawPl || typeof rawPl !== 'object') continue;
    const plObj = rawPl as Partial<UserPlaylist>;
    const name =
      typeof plObj.name === 'string' && plObj.name.trim()
        ? plObj.name.trim().slice(0, 80)
        : '';
    if (!name) continue;

    const rawTracks = Array.isArray(plObj.tracks) ? plObj.tracks : [];
    const seenTrackIds = new Set<string>();
    const cleanTracks: Track[] = [];
    for (const rt of rawTracks) {
      const ct = sanitizeTrack(rt);
      if (!ct || seenTrackIds.has(ct.videoId)) continue;
      seenTrackIds.add(ct.videoId);
      cleanTracks.push(ct);
    }

    const baseId =
      typeof plObj.id === 'string' && plObj.id.trim()
        ? plObj.id.trim().slice(0, 64)
        : `pl_imp_${now}_${addedPlaylists}`;
    const finalId = existingPlIds.has(baseId)
      ? `${baseId}_imp_${addedPlaylists + 1}`
      : baseId;

    // Skip if an identical playlist (same ID + same track count) already exists
    const sameExisting = current.playlists.find(
      (existing) =>
        existing.id === baseId && existing.tracks.length === cleanTracks.length
    );
    if (sameExisting) continue;

    existingPlIds.add(finalId);
    mergedPlaylists.unshift({
      id: finalId,
      name,
      description:
        typeof plObj.description === 'string'
          ? plObj.description.trim().slice(0, 180)
          : '',
      tracks: cleanTracks,
      createdAt:
        typeof plObj.createdAt === 'number' && Number.isFinite(plObj.createdAt)
          ? plObj.createdAt
          : now,
      updatedAt: now,
    });
    addedPlaylists += 1;
  }

  // Merge listening stats (take higher counts per track so restores never double-count)
  const mergedStats = mergeListeningStats(current.stats, parsed.stats);

  return {
    ok: true,
    playlists: mergedPlaylists,
    favorites: mergedFavorites,
    stats: mergedStats,
    addedPlaylists,
    addedFavorites,
  };
}

function mergeListeningStats(
  current: ListeningStats,
  incoming?: ListeningStats
): ListeningStats {
  if (!incoming || typeof incoming !== 'object' || !incoming.tracks) {
    return current;
  }

  const nextTracks: Record<string, TrackPlayStat> = { ...current.tracks };
  for (const [videoId, stat] of Object.entries(incoming.tracks)) {
    if (!stat || typeof stat !== 'object') continue;
    const cleanTrack = sanitizeTrack(stat.track);
    if (!cleanTrack) continue;
    const prev = nextTracks[videoId];
    const inPlays = Math.max(0, Math.round(Number(stat.playCount) || 0));
    const inSecs = Math.max(0, Math.round(Number(stat.listenedSeconds) || 0));
    const inLast = Number(stat.lastPlayedAt) || Date.now();

    if (!prev) {
      nextTracks[videoId] = {
        track: cleanTrack,
        playCount: inPlays,
        listenedSeconds: inSecs,
        lastPlayedAt: inLast,
      };
    } else {
      nextTracks[videoId] = {
        track: prev.track,
        playCount: Math.max(prev.playCount, inPlays),
        listenedSeconds: Math.max(prev.listenedSeconds, inSecs),
        lastPlayedAt: Math.max(prev.lastPlayedAt, inLast),
      };
    }
  }

  let totalPlays = 0;
  let totalSeconds = 0;
  for (const entry of Object.values(nextTracks)) {
    totalPlays += entry.playCount;
    totalSeconds += entry.listenedSeconds;
  }

  return {
    totalPlays: Math.max(current.totalPlays, totalPlays),
    totalSeconds: Math.max(current.totalSeconds, totalSeconds),
    tracks: pruneStatsMap(nextTracks),
  };
}

function pruneStatsMap(
  tracks: Record<string, TrackPlayStat>
): Record<string, TrackPlayStat> {
  const entries = Object.entries(tracks);
  if (entries.length <= MAX_STAT_TRACKS) return tracks;

  entries.sort(
    (a, b) =>
      b[1].playCount - a[1].playCount ||
      b[1].listenedSeconds - a[1].listenedSeconds ||
      b[1].lastPlayedAt - a[1].lastPlayedAt
  );

  const trimmed: Record<string, TrackPlayStat> = {};
  for (const [key, val] of entries.slice(0, MAX_STAT_TRACKS)) {
    trimmed[key] = val;
  }
  return trimmed;
}

export function sanitizeListeningStats(raw: unknown): ListeningStats {
  if (!raw || typeof raw !== 'object') return EMPTY_LISTENING_STATS;
  const obj = raw as Partial<ListeningStats>;
  const tracksObj =
    obj.tracks && typeof obj.tracks === 'object' ? obj.tracks : {};
  const cleanTracks: Record<string, TrackPlayStat> = {};

  for (const [id, entry] of Object.entries(tracksObj)) {
    if (!entry || typeof entry !== 'object') continue;
    const track = sanitizeTrack((entry as TrackPlayStat).track);
    if (!track) continue;
    cleanTracks[id] = {
      track,
      playCount: Math.max(0, Math.round(Number(entry.playCount) || 0)),
      listenedSeconds: Math.max(
        0,
        Math.round(Number(entry.listenedSeconds) || 0)
      ),
      lastPlayedAt: Number(entry.lastPlayedAt) || Date.now(),
    };
  }

  return {
    totalPlays: Math.max(0, Math.round(Number(obj.totalPlays) || 0)),
    totalSeconds: Math.max(0, Math.round(Number(obj.totalSeconds) || 0)),
    tracks: pruneStatsMap(cleanTracks),
  };
}

export function recordTrackPlayStat(
  stats: ListeningStats,
  track: Track,
  now: number = Date.now()
): ListeningStats {
  if (!track?.videoId) return stats;
  const prev = stats.tracks[track.videoId];
  const nextTracks: Record<string, TrackPlayStat> = {
    ...stats.tracks,
    [track.videoId]: {
      track,
      playCount: (prev?.playCount || 0) + 1,
      listenedSeconds: prev?.listenedSeconds || 0,
      lastPlayedAt: now,
    },
  };

  return {
    totalPlays: stats.totalPlays + 1,
    totalSeconds: stats.totalSeconds,
    tracks: pruneStatsMap(nextTracks),
  };
}

export function addListeningSeconds(
  stats: ListeningStats,
  track: Track,
  deltaSeconds: number,
  now: number = Date.now()
): ListeningStats {
  if (!track?.videoId || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return stats;
  }
  const inc = Math.round(deltaSeconds);
  if (inc <= 0) return stats;

  const prev = stats.tracks[track.videoId];
  const nextTracks: Record<string, TrackPlayStat> = {
    ...stats.tracks,
    [track.videoId]: {
      track: prev?.track || track,
      playCount: prev?.playCount || 1,
      listenedSeconds: (prev?.listenedSeconds || 0) + inc,
      lastPlayedAt: now,
    },
  };

  return {
    totalPlays: prev ? stats.totalPlays : stats.totalPlays + 1,
    totalSeconds: stats.totalSeconds + inc,
    tracks: pruneStatsMap(nextTracks),
  };
}

export function computeReplaySummary(stats: ListeningStats): ReplaySummary {
  const trackEntries = Object.values(stats.tracks).filter(
    (item) => item.playCount > 0 || item.listenedSeconds > 0
  );

  const topTracks = [...trackEntries]
    .sort(
      (a, b) =>
        b.playCount - a.playCount ||
        b.listenedSeconds - a.listenedSeconds ||
        b.lastPlayedAt - a.lastPlayedAt
    )
    .slice(0, 15);

  const artistMap = new Map<string, ArtistReplayStat>();
  for (const item of trackEntries) {
    const primaryArtistName =
      item.track.artists?.[0]?.name ||
      item.track.artist.split(/,|&|feat\.|ft\./i)[0]?.trim() ||
      item.track.artist ||
      'Artis';
    const key = primaryArtistName.toLowerCase();
    const existing = artistMap.get(key);
    if (!existing) {
      artistMap.set(key, {
        name: primaryArtistName,
        browseId: item.track.artists?.[0]?.id || null,
        playCount: item.playCount,
        listenedSeconds: item.listenedSeconds,
        thumbnail: item.track.thumbnail,
      });
    } else {
      existing.playCount += item.playCount;
      existing.listenedSeconds += item.listenedSeconds;
      if (!existing.thumbnail && item.track.thumbnail) {
        existing.thumbnail = item.track.thumbnail;
      }
      if (!existing.browseId && item.track.artists?.[0]?.id) {
        existing.browseId = item.track.artists[0].id;
      }
    }
  }

  const topArtists = Array.from(artistMap.values())
    .sort(
      (a, b) =>
        b.playCount - a.playCount || b.listenedSeconds - a.listenedSeconds
    )
    .slice(0, 10);

  return {
    totalSeconds: stats.totalSeconds,
    totalMinutes: Math.max(
      stats.totalSeconds > 0 ? 1 : 0,
      Math.round(stats.totalSeconds / 60)
    ),
    totalPlays: stats.totalPlays,
    uniqueTracks: trackEntries.length,
    uniqueArtists: artistMap.size,
    topTracks,
    topArtists,
  };
}
