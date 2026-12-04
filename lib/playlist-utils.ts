import type { Track, UserPlaylist } from './types';
import { dedupeTracks } from './player-utils';
import { parseDurationToSeconds } from './ytmusic-validators';

export const MAX_PLAYLIST_NAME_LENGTH = 60;
export const MAX_PLAYLIST_DESCRIPTION_LENGTH = 160;

export function validatePlaylistName(raw: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) {
    return {
      valid: false,
      trimmed: '',
      error: 'Nama playlist tidak boleh kosong.',
    };
  }
  if (trimmed.length > MAX_PLAYLIST_NAME_LENGTH) {
    return {
      valid: false,
      trimmed: trimmed.slice(0, MAX_PLAYLIST_NAME_LENGTH),
      error: `Nama playlist maksimal ${MAX_PLAYLIST_NAME_LENGTH} karakter.`,
    };
  }
  return { valid: true, trimmed };
}

export function sanitizePlaylistDescription(raw?: string): string {
  if (!raw) return '';
  return raw.trim().slice(0, MAX_PLAYLIST_DESCRIPTION_LENGTH);
}

export function generatePlaylistId(now: number = Date.now()): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `pl_${now.toString(36)}_${rand}`;
}

export function createUserPlaylist(
  playlists: UserPlaylist[],
  name: string,
  description: string = '',
  initialTracks: Track[] = [],
  now: number = Date.now(),
  id?: string
): {
  nextPlaylists: UserPlaylist[];
  created: UserPlaylist | null;
  error?: string;
} {
  const validation = validatePlaylistName(name);
  if (!validation.valid) {
    return { nextPlaylists: playlists, created: null, error: validation.error };
  }

  const created: UserPlaylist = {
    id: id || generatePlaylistId(now),
    name: validation.trimmed,
    description: sanitizePlaylistDescription(description),
    tracks: dedupeTracks(initialTracks),
    createdAt: now,
    updatedAt: now,
  };

  return {
    nextPlaylists: [created, ...playlists],
    created,
  };
}

export function updateUserPlaylistMeta(
  playlists: UserPlaylist[],
  playlistId: string,
  name: string,
  description: string = '',
  now: number = Date.now()
): { nextPlaylists: UserPlaylist[]; updated: boolean; error?: string } {
  const validation = validatePlaylistName(name);
  if (!validation.valid) {
    return { nextPlaylists: playlists, updated: false, error: validation.error };
  }

  let found = false;
  const nextPlaylists = playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    found = true;
    return {
      ...pl,
      name: validation.trimmed,
      description: sanitizePlaylistDescription(description),
      updatedAt: now,
    };
  });

  return { nextPlaylists, updated: found };
}

export function deleteUserPlaylist(
  playlists: UserPlaylist[],
  playlistId: string
): UserPlaylist[] {
  return playlists.filter((pl) => pl.id !== playlistId);
}

export function isTrackInPlaylist(
  playlist: UserPlaylist,
  videoId: string
): boolean {
  return playlist.tracks.some((t) => t.videoId === videoId);
}

export function addTrackToUserPlaylist(
  playlists: UserPlaylist[],
  playlistId: string,
  track: Track,
  now: number = Date.now()
): { nextPlaylists: UserPlaylist[]; added: boolean } {
  if (!track?.videoId) return { nextPlaylists: playlists, added: false };

  let added = false;
  const nextPlaylists = playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    if (pl.tracks.some((t) => t.videoId === track.videoId)) {
      return pl;
    }
    added = true;
    return {
      ...pl,
      tracks: [...pl.tracks, track],
      updatedAt: now,
    };
  });

  return { nextPlaylists, added };
}

export function removeTrackFromUserPlaylist(
  playlists: UserPlaylist[],
  playlistId: string,
  videoId: string,
  now: number = Date.now()
): UserPlaylist[] {
  return playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    const filtered = pl.tracks.filter((t) => t.videoId !== videoId);
    if (filtered.length === pl.tracks.length) return pl;
    return {
      ...pl,
      tracks: filtered,
      updatedAt: now,
    };
  });
}

export function toggleTrackInUserPlaylist(
  playlists: UserPlaylist[],
  playlistId: string,
  track: Track,
  now: number = Date.now()
): { nextPlaylists: UserPlaylist[]; isInPlaylist: boolean } {
  const target = playlists.find((pl) => pl.id === playlistId);
  if (!target || !track?.videoId) {
    return { nextPlaylists: playlists, isInPlaylist: false };
  }

  if (isTrackInPlaylist(target, track.videoId)) {
    return {
      nextPlaylists: removeTrackFromUserPlaylist(
        playlists,
        playlistId,
        track.videoId,
        now
      ),
      isInPlaylist: false,
    };
  }

  const res = addTrackToUserPlaylist(playlists, playlistId, track, now);
  return {
    nextPlaylists: res.nextPlaylists,
    isInPlaylist: res.added,
  };
}

export function reorderUserPlaylistTracks(
  playlists: UserPlaylist[],
  playlistId: string,
  fromIndex: number,
  toIndex: number,
  now: number = Date.now()
): UserPlaylist[] {
  return playlists.map((pl) => {
    if (pl.id !== playlistId) return pl;
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= pl.tracks.length ||
      toIndex >= pl.tracks.length ||
      fromIndex === toIndex
    ) {
      return pl;
    }
    const nextTracks = [...pl.tracks];
    const [moved] = nextTracks.splice(fromIndex, 1);
    nextTracks.splice(toIndex, 0, moved);
    return {
      ...pl,
      tracks: nextTracks,
      updatedAt: now,
    };
  });
}

export function getPlaylistCoverArtworks(tracks: Track[]): string[] {
  const seen = new Set<string>();
  const covers: string[] = [];
  for (const track of tracks) {
    if (!track.thumbnail || seen.has(track.thumbnail)) continue;
    seen.add(track.thumbnail);
    covers.push(track.thumbnail);
    if (covers.length === 4) break;
  }
  return covers;
}

export function formatPlaylistTotalDuration(tracks: Track[]): string {
  let totalSec = 0;
  for (const track of tracks) {
    if (typeof track.durationSeconds === 'number' && track.durationSeconds > 0) {
      totalSec += track.durationSeconds;
    } else if (track.duration) {
      totalSec += parseDurationToSeconds(track.duration);
    }
  }
  if (totalSec <= 0) return '';
  const totalMinutes = Math.max(1, Math.round(totalSec / 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} mnt`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} jam ${mins} mnt` : `${hours} jam`;
}
