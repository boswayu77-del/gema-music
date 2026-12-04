import type { LyricLine } from './types';

const LRC_TIMESTAMP_RE = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_OFFSET_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

const VARIANT_KEYWORDS = [
  'sped up',
  'speed up',
  'slowed',
  'reverb',
  'nightcore',
  '8d',
  'karaoke',
  'instrumental',
  'live',
  'acoustic',
  'remix',
  'cover',
  'radio edit',
  'extended',
  'mix',
];

/**
 * Formats seconds into mm:ss (or h:mm:ss for long tracks).
 */
export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats remaining time with Apple Music minus prefix (e.g. "-2:14").
 */
export function formatRemainingTime(currentTime: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '-0:00';
  const remaining = Math.max(0, duration - Math.max(0, currentTime));
  return `-${formatTime(remaining)}`;
}

/**
 * Parses standard LRC synchronized lyrics (including [offset:ms] metadata tags)
 * into chronologically sorted LyricLine entries.
 */
export function parseLrc(lrcText: string, totalDuration: number = 0): LyricLine[] {
  if (!lrcText || !lrcText.trim()) return [];

  const rawEntries: Array<{ time: number; text: string }> = [];
  const rows = lrcText.split(/\r?\n/);
  let offsetMs = 0;

  for (const row of rows) {
    const trimmed = row.trim();
    if (!trimmed) continue;

    // Respect standard LRC [offset:+/-ms] tag: positive shifts lyrics earlier, negative delays them
    const offsetMatch = LRC_OFFSET_RE.exec(trimmed);
    if (offsetMatch) {
      const parsedOffset = Number.parseInt(offsetMatch[1], 10);
      if (Number.isFinite(parsedOffset) && Math.abs(parsedOffset) <= 30000) {
        offsetMs = parsedOffset;
      }
      continue;
    }

    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    LRC_TIMESTAMP_RE.lastIndex = 0;

    while ((match = LRC_TIMESTAMP_RE.exec(trimmed)) !== null) {
      const minutes = Number.parseInt(match[1], 10);
      const seconds = Number.parseInt(match[2], 10);
      const fractionStr = match[3] || '0';
      const fraction =
        fractionStr.length === 3
          ? Number.parseInt(fractionStr, 10) / 1000
          : fractionStr.length === 2
            ? Number.parseInt(fractionStr, 10) / 100
            : Number.parseInt(fractionStr, 10) / 10;

      timestamps.push(minutes * 60 + seconds + fraction);
    }

    if (timestamps.length === 0) continue;

    const text = trimmed.replace(LRC_TIMESTAMP_RE, '').trim();
    for (const rawTime of timestamps) {
      const adjustedTime = Math.max(0, rawTime - offsetMs / 1000);
      rawEntries.push({
        time: Number(adjustedTime.toFixed(3)),
        text,
      });
    }
  }

  rawEntries.sort((a, b) => a.time - b.time);

  // Filter out consecutive empty interlude lines while keeping meaningful vocal gaps
  const cleaned = rawEntries.filter((entry, idx) => {
    if (entry.text.length > 0) return true;
    const prev = rawEntries[idx - 1];
    return Boolean(prev && prev.text.length > 0);
  });

  return cleaned.map((entry, idx) => {
    const next = cleaned[idx + 1];
    const fallbackEnd =
      totalDuration > entry.time ? totalDuration : entry.time + 5;
    const endTime = next ? next.time : fallbackEnd;
    return {
      id: `lrc-${idx}-${Math.round(entry.time * 100)}`,
      time: entry.time,
      endTime,
      text: entry.text,
      isInterlude: entry.text.length === 0,
    };
  });
}

function normalizeForMatch(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenOverlapRatio(a: string, b: string): number {
  const tokensA = new Set(normalizeForMatch(a).split(' ').filter(Boolean));
  const tokensB = new Set(normalizeForMatch(b).split(' ').filter(Boolean));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;
  let shared = 0;
  for (const token of tokensA) {
    if (tokensB.has(token)) shared++;
  }
  return shared / Math.max(tokensA.size, tokensB.size);
}

export interface LrcLibCandidate {
  trackName?: string | null;
  artistName?: string | null;
  albumName?: string | null;
  duration?: number | null;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

/**
 * Selects the most timing-accurate LRCLIB candidate by verifying duration proximity,
 * title/artist match, variant keywords (rejecting sped-up/slowed/live/remix mismatches),
 * and LRC timestamp coverage so synced lyrics stay locked to the actual studio audio.
 */
export function selectBestLrclibCandidate(
  candidates: LrcLibCandidate[],
  targetTitle: string,
  targetArtist: string,
  targetDurationSeconds: number
): { syncedLyrics: string | null; plainLyrics: string | null } {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return { syncedLyrics: null, plainLyrics: null };
  }

  const normTargetTitle = normalizeForMatch(targetTitle);
  const normTargetArtist = normalizeForMatch(targetArtist);
  const hasTargetDuration =
    Number.isFinite(targetDurationSeconds) && targetDurationSeconds > 20;

  let bestSynced: { candidate: LrcLibCandidate; score: number } | null = null;
  let bestPlain: { candidate: LrcLibCandidate; score: number } | null = null;

  for (const item of candidates) {
    if (!item || (!item.syncedLyrics && !item.plainLyrics)) continue;

    const candTitle = String(item.trackName || '');
    const candArtist = String(item.artistName || '');
    const candMeta = `${candTitle} ${item.albumName || ''}`.toLowerCase();
    const candDuration =
      typeof item.duration === 'number' && Number.isFinite(item.duration)
        ? item.duration
        : 0;

    let baseScore = 0;

    // Title and artist similarity
    const titleOverlap = tokenOverlapRatio(targetTitle, candTitle);
    const artistOverlap = normTargetArtist
      ? tokenOverlapRatio(targetArtist, candArtist)
      : 0.5;

    baseScore += titleOverlap * 40;
    baseScore += artistOverlap * 30;

    if (normTargetTitle && normalizeForMatch(candTitle) === normTargetTitle) {
      baseScore += 18;
    }
    if (normTargetArtist && normalizeForMatch(candArtist).includes(normTargetArtist)) {
      baseScore += 12;
    }

    // Penalize unwanted remix/sped-up/live/acoustic variants not requested by target title
    for (const keyword of VARIANT_KEYWORDS) {
      const inCandidate = candMeta.includes(keyword);
      const inTarget = normTargetTitle.includes(keyword);
      if (inCandidate && !inTarget) {
        baseScore -= 45;
      }
    }

    // Track plain lyrics fallback score
    if (item.plainLyrics && (!bestPlain || baseScore > bestPlain.score)) {
      bestPlain = { candidate: item, score: baseScore };
    }

    if (!item.syncedLyrics) continue;

    const parsed = parseLrc(item.syncedLyrics, candDuration || targetDurationSeconds);
    const nonEmptyLines = parsed.filter((l) => l.text.length > 0);
    if (nonEmptyLines.length < 3) continue;

    let syncedScore = baseScore + 25;

    // Strict duration validation: mismatched durations cause synced lyrics to race or lag
    if (hasTargetDuration && candDuration > 0) {
      const diff = Math.abs(candDuration - targetDurationSeconds);
      if (diff <= 2) {
        syncedScore += 60;
      } else if (diff <= 4) {
        syncedScore += 42;
      } else if (diff <= 7) {
        syncedScore += 20;
      } else if (diff <= 11) {
        syncedScore -= 15;
      } else {
        // Duration differs by >11s — synced timestamps will drift badly, skip as synced
        continue;
      }
    }

    // Verify timestamps span realistically within the song's duration
    if (hasTargetDuration) {
      const lastTimestamp = nonEmptyLines[nonEmptyLines.length - 1].time;
      if (lastTimestamp > targetDurationSeconds + 12) {
        continue;
      }
      if (lastTimestamp < targetDurationSeconds * 0.42) {
        syncedScore -= 40;
      }
    }

    if (!bestSynced || syncedScore > bestSynced.score) {
      bestSynced = { candidate: item, score: syncedScore };
    }
  }

  if (bestSynced && bestSynced.score >= 25) {
    return {
      syncedLyrics: bestSynced.candidate.syncedLyrics || null,
      plainLyrics:
        bestSynced.candidate.plainLyrics || bestPlain?.candidate.plainLyrics || null,
    };
  }

  if (bestPlain && bestPlain.score >= 15) {
    return {
      syncedLyrics: null,
      plainLyrics: bestPlain.candidate.plainLyrics || null,
    };
  }

  return { syncedLyrics: null, plainLyrics: null };
}

export interface AlternateVideoCandidate {
  videoId: string;
  title?: string | null;
  durationSeconds?: number | null;
}

/**
 * Picks the best embeddable fallback YouTube video that closely matches studio audio
 * timing (preferring Official Audio / Lyric videos with matching duration over
 * Official Music Videos that often add 10-30s cinematic intros).
 */
export function selectBestAlternateVideo(
  videos: AlternateVideoCandidate[],
  originalVideoId: string,
  targetDurationSeconds: number = 0
): string | null {
  if (!Array.isArray(videos) || videos.length === 0) return null;

  const hasTarget =
    Number.isFinite(targetDurationSeconds) && targetDurationSeconds > 20;

  let bestId: string | null = null;
  let bestScore = -Infinity;

  for (const v of videos) {
    if (!v?.videoId || v.videoId === originalVideoId) continue;

    const title = String(v.title || '').toLowerCase();
    const dur =
      typeof v.durationSeconds === 'number' && Number.isFinite(v.durationSeconds)
        ? v.durationSeconds
        : 0;

    let score = 0;

    if (title.includes('official audio') || title.includes('audio')) score += 35;
    if (title.includes('lyric') || title.includes('lirik')) score += 28;
    if (title.includes('official music video') || /\bmv\b/.test(title)) score -= 24;
    if (
      title.includes('live') ||
      title.includes('concert') ||
      title.includes('karaoke') ||
      title.includes('sped up') ||
      title.includes('slowed') ||
      title.includes('remix') ||
      title.includes('cover')
    ) {
      score -= 40;
    }

    if (hasTarget && dur > 0) {
      const diff = Math.abs(dur - targetDurationSeconds);
      if (diff <= 2) score += 55;
      else if (diff <= 5) score += 35;
      else if (diff <= 10) score += 10;
      else score -= Math.min(80, diff * 2);
    }

    if (score > bestScore) {
      bestScore = score;
      bestId = v.videoId;
    }
  }

  return bestId;
}

/**
 * Clamps manual lyric sync offset (in seconds) to [-15, 15] rounded to 0.1s precision.
 */
export function clampLyricOffset(offsetSeconds: number): number {
  if (!Number.isFinite(offsetSeconds)) return 0;
  const clamped = Math.max(-15, Math.min(15, offsetSeconds));
  const rounded = Math.round(clamped * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Formats manual lyric sync offset for compact UI display (e.g. "Pas", "-1.0d", "+0.5d").
 */
export function formatLyricOffset(offsetSeconds: number): string {
  const safe = clampLyricOffset(offsetSeconds);
  if (safe === 0) return 'Pas';
  const sign = safe > 0 ? '+' : '';
  return `${sign}${safe.toFixed(1)}d`;
}

/**
 * Generates smooth, naturally paced timed lyric lines from plain lyrics
 * (such as YouTube Music's getLyrics output) based on song duration and
 * line weight + stanza breaks so Apple Music-style synced scrolling works
 * even when exact LRC timestamps are unavailable.
 */
export function synthesizeSyncedLyrics(
  plainText: string,
  durationSeconds: number = 210
): LyricLine[] {
  if (!plainText || !plainText.trim()) return [];

  const safeDuration =
    Number.isFinite(durationSeconds) && durationSeconds > 20
      ? durationSeconds
      : 210;

  // Leave realistic intro (7% up to 14s) and outro (8% up to 16s)
  const introOffset = Math.min(14, Math.max(5, safeDuration * 0.07));
  const outroMargin = Math.min(16, Math.max(5, safeDuration * 0.08));
  const activeSpan = Math.max(10, safeDuration - introOffset - outroMargin);

  const rawLines = plainText.split(/\r?\n/);
  const items: Array<{ text: string; weight: number; isBreakAfter: boolean }> = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line) {
      if (items.length > 0) {
        items[items.length - 1].isBreakAfter = true;
      }
      continue;
    }
    // Skip bracketed structural tags like [Chorus] or [Verse 1] as standalone sung lines
    if (/^\[[^\]]+\]$/.test(line)) {
      if (items.length > 0) {
        items[items.length - 1].isBreakAfter = true;
      }
      continue;
    }
    // Weight each line by baseline pacing + character length
    const weight = 1.45 + Math.min(line.length, 65) / 26;
    items.push({ text: line, weight, isBreakAfter: false });
  }

  if (items.length === 0) return [];

  const totalWeight = items.reduce(
    (sum, item) => sum + item.weight + (item.isBreakAfter ? 1.1 : 0),
    0
  );

  let cursor = introOffset;
  return items.map((item, idx) => {
    const start = Number(cursor.toFixed(2));
    const lineDuration = (item.weight / totalWeight) * activeSpan;
    const pauseDuration = item.isBreakAfter
      ? (1.1 / totalWeight) * activeSpan
      : 0;
    cursor += lineDuration + pauseDuration;
    const end = Number(
      Math.min(safeDuration, start + lineDuration + pauseDuration).toFixed(2)
    );

    return {
      id: `est-${idx}`,
      time: start,
      endTime: end,
      text: item.text,
      isInterlude: false,
    };
  });
}

/**
 * Perceptual visual lead time (seconds) so lyrics trigger right as the vocal
 * lands instead of feeling delayed by audio output latency and eye travel.
 */
export const DEFAULT_LYRIC_LEAD_SECONDS = 0.32;

/**
 * Finds the active lyric line index for a given playback time.
 * Returns -1 if playback is still before the first lyric line.
 */
export function findActiveLyricIndex(
  lines: LyricLine[],
  currentTime: number,
  leadOffsetSeconds: number = DEFAULT_LYRIC_LEAD_SECONDS
): number {
  if (!lines.length || !Number.isFinite(currentTime)) return -1;
  const target = currentTime + leadOffsetSeconds;
  if (target < lines[0].time) return -1;

  let low = 0;
  let high = lines.length - 1;
  let result = 0;

  while (low <= high) {
    const mid = (low + high) >> 1;
    if (lines[mid].time <= target) {
      result = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }

  return result;
}

export interface SyncedLyricState {
  activeIndex: number;
  /** 0..1 progress across the active lyric line for smooth karaoke highlight */
  lineProgress: number;
  /** 0..1 progress before the very first vocal line starts */
  introProgress: number;
}

/**
 * Computes active lyric index plus smooth 0..1 line & intro progress
 * with perceptual lead compensation so lyrics never feel late.
 */
export function computeSyncedLyricState(
  lines: LyricLine[],
  currentTime: number,
  manualOffsetSeconds: number = 0,
  leadSeconds: number = DEFAULT_LYRIC_LEAD_SECONDS
): SyncedLyricState {
  if (!lines.length || !Number.isFinite(currentTime)) {
    return { activeIndex: -1, lineProgress: 0, introProgress: 0 };
  }

  const effectiveTime = currentTime + manualOffsetSeconds;
  const target = effectiveTime + leadSeconds;
  const firstStart = lines[0].time;

  if (target < firstStart) {
    const introProgress =
      firstStart > 0 ? Math.max(0, Math.min(1, target / firstStart)) : 0;
    return { activeIndex: -1, lineProgress: 0, introProgress };
  }

  const activeIndex = findActiveLyricIndex(lines, effectiveTime, leadSeconds);
  if (activeIndex < 0) {
    return { activeIndex: -1, lineProgress: 0, introProgress: 0 };
  }

  const line = lines[activeIndex];
  const nextLine = lines[activeIndex + 1];
  const spanEnd = nextLine ? Math.min(line.endTime, nextLine.time) : line.endTime;
  const span = Math.max(0.4, spanEnd - line.time);
  const rawProgress = (target - line.time) / span;
  const lineProgress = Math.max(0, Math.min(1, rawProgress));

  return { activeIndex, lineProgress, introProgress: 1 };
}
