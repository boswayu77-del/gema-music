import type { Track } from './types';
import { hasHdArtwork } from './artwork';

/** Normalizes a song title so "Song (Official Audio)" and "Song" collapse to one key. */
export function normalizeTrackKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[^a-z0-9À-￿]+/g, ' ')
    .trim();
}

/** Filters out mixes, compilations, sped-up edits, karaoke and covers from rankings. */
export function isGenuineSong(t: Track): boolean {
  if (!t?.videoId || !t.title) return false;
  if (t.durationSeconds && t.durationSeconds > 540) return false;
  const lower = t.title.toLowerCase();
  const artistLower = (t.artist || '').toLowerCase();
  if (
    lower.includes('best english songs') ||
    lower.includes('top hits 202') ||
    lower.includes('nonstop') ||
    lower.includes('full album') ||
    lower.includes('playlist edit') ||
    lower.includes('old old death') ||
    lower.includes('mysterion') ||
    lower.includes('folkefall') ||
    /\b(sped\s*up|slowed|reverb|nightcore|8d\s*audio|karaoke|instrumental|cover|live\s+in|live\s+at)\b/i.test(
      lower
    ) ||
    /\b(speed\s*radio|nightcore)\b/i.test(artistLower)
  ) {
    return false;
  }
  return true;
}

function primaryArtistKey(t: Track): string {
  const first = (t.artists && t.artists[0]?.name) || t.artist || '';
  return first
    .toLowerCase()
    .split(/[,&]/)[0]
    .replace(/[^a-z0-9À-￿]+/g, ' ')
    .trim();
}

/**
 * Merges several ranked result lists into ONE ranked list of at most `limit` unique songs.
 * Lists are interleaved round-robin so the top ranks mix the best hit of every source
 * instead of exhausting the first query before looking at the second one.
 */
export function mergeRankedTracks(sources: Track[][], limit: number): Track[] {
  const cap = Math.max(0, Math.floor(limit));
  if (cap === 0) return [];

  const seenIds = new Set<string>();
  const seenKeys = new Set<string>();
  const merged: Track[] = [];

  const longest = sources.reduce((m, s) => Math.max(m, s.length), 0);
  for (let i = 0; i < longest; i++) {
    for (const source of sources) {
      const t = source[i];
      if (!t || !isGenuineSong(t) || seenIds.has(t.videoId)) continue;
      const titleKey = normalizeTrackKey(t.title);
      const key = titleKey ? `${titleKey}|${primaryArtistKey(t)}` : '';
      if (key && seenKeys.has(key)) continue;
      seenIds.add(t.videoId);
      if (key) seenKeys.add(key);
      merged.push(t);
    }
  }

  // Photos-only policy: when there are enough songs with a real HD cover, drop the rest.
  const withArt = merged.filter((t) => hasHdArtwork(t));
  const pool = withArt.length >= cap ? withArt : merged;
  return pool.slice(0, cap);
}

/** Label such as "Top 100" / "Top 25"; shows the REAL count when a chart came up short. */
export function resolveChartNumberLabel(size: number, count: number): string {
  const safeSize = Math.max(1, Math.floor(size));
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0 || safeCount >= safeSize) return `Top ${safeSize}`;
  return `Top ${safeCount}`;
}

/** Replaces the number in a title like "Top 100: Indonesia" so it always matches the list. */
export function resolveChartTitle(title: string, size: number, count: number): string {
  const label = resolveChartNumberLabel(size, count);
  return title.replace(/^Top\s+\d+/i, label);
}
