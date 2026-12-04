import type { RepeatMode, Track } from './types';

export function dedupeTracks(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const track of tracks) {
    if (!track?.videoId || seen.has(track.videoId)) continue;
    seen.add(track.videoId);
    out.push(track);
  }
  return out;
}

export function getNextTrackIndex(
  currentIndex: number,
  queueLength: number,
  repeatMode: RepeatMode,
  shuffle: boolean,
  randomFn: () => number = Math.random
): number {
  if (queueLength <= 0) return -1;
  if (repeatMode === 'one') return Math.max(0, currentIndex);

  if (shuffle && queueLength > 1) {
    let next = Math.floor(randomFn() * queueLength);
    if (next === currentIndex) {
      next = (currentIndex + 1) % queueLength;
    }
    return next;
  }

  if (currentIndex + 1 < queueLength) {
    return currentIndex + 1;
  }

  return repeatMode === 'all' ? 0 : -1;
}

export function getPrevTrackIndex(
  currentIndex: number,
  queueLength: number,
  repeatMode: RepeatMode
): number {
  if (queueLength <= 0) return -1;
  if (currentIndex > 0) return currentIndex - 1;
  if (repeatMode === 'all') return queueLength - 1;
  return 0;
}

export function toggleFavoriteTrack(
  favorites: Track[],
  track: Track
): { nextFavorites: Track[]; isNowFavorite: boolean } {
  const exists = favorites.some((item) => item.videoId === track.videoId);
  if (exists) {
    return {
      nextFavorites: favorites.filter((item) => item.videoId !== track.videoId),
      isNowFavorite: false,
    };
  }
  return {
    nextFavorites: [track, ...favorites],
    isNowFavorite: true,
  };
}

export function pushRecentTrack(
  recent: Track[],
  track: Track,
  maxItems: number = 24
): Track[] {
  const filtered = recent.filter((item) => item.videoId !== track.videoId);
  return [track, ...filtered].slice(0, maxItems);
}

/**
 * Generates a deterministic warm/rich fallback ambient gradient from any track string.
 */
export function getDeterministicArtworkGradient(seed: string): string {
  const palettes = [
    'from-[#3B1D38] via-[#1C1629] to-[#0D0D12]',
    'from-[#1E2F4D] via-[#151D30] to-[#0B0D14]',
    'from-[#472124] via-[#241419] to-[#0E0B0E]',
    'from-[#1E3B36] via-[#132221] to-[#0B0E10]',
    'from-[#3E2C1A] via-[#211A13] to-[#0E0C0B]',
    'from-[#2D244A] via-[#19162B] to-[#0C0B12]',
  ];
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  }
  const index = Math.abs(hash) % palettes.length;
  return palettes[index];
}

export interface QueueMutationResult {
  queue: Track[];
  currentIndex: number;
}

/**
 * Inserts a track immediately after currentIndex (Apple Music "Play Next").
 * If the track already exists elsewhere in the queue (and isn't the active track),
 * moves it into the Play Next slot while preserving currentIndex accurately.
 */
export function insertPlayNext(
  queue: Track[],
  currentIndex: number,
  track: Track
): QueueMutationResult {
  if (!track?.videoId) return { queue, currentIndex };
  if (queue.length === 0 || currentIndex < 0) {
    return { queue: [track], currentIndex: 0 };
  }

  const activeTrack = queue[currentIndex];
  if (activeTrack?.videoId === track.videoId) {
    return { queue, currentIndex };
  }

  const existingIdx = queue.findIndex((item) => item.videoId === track.videoId);
  const nextQueue = [...queue];
  let nextCurrentIndex = currentIndex;

  if (existingIdx !== -1) {
    nextQueue.splice(existingIdx, 1);
    if (existingIdx < nextCurrentIndex) {
      nextCurrentIndex -= 1;
    }
  }

  const insertPos = Math.min(nextCurrentIndex + 1, nextQueue.length);
  nextQueue.splice(insertPos, 0, track);
  return { queue: nextQueue, currentIndex: nextCurrentIndex };
}

/**
 * Appends a track to the end of the queue (Apple Music "Play Last").
 */
export function appendPlayLast(
  queue: Track[],
  currentIndex: number,
  track: Track
): QueueMutationResult {
  if (!track?.videoId) return { queue, currentIndex };
  if (queue.length === 0 || currentIndex < 0) {
    return { queue: [track], currentIndex: 0 };
  }

  const activeTrack = queue[currentIndex];
  if (activeTrack?.videoId === track.videoId) {
    return { queue, currentIndex };
  }

  const existingIdx = queue.findIndex((item) => item.videoId === track.videoId);
  const nextQueue = [...queue];
  let nextCurrentIndex = currentIndex;

  if (existingIdx !== -1) {
    nextQueue.splice(existingIdx, 1);
    if (existingIdx < nextCurrentIndex) {
      nextCurrentIndex -= 1;
    }
  }

  nextQueue.push(track);
  return { queue: nextQueue, currentIndex: nextCurrentIndex };
}

/**
 * Removes an item from the queue while keeping currentIndex pointing at the active track.
 */
export function removeQueueItem(
  queue: Track[],
  currentIndex: number,
  removeIndex: number
): QueueMutationResult {
  if (removeIndex < 0 || removeIndex >= queue.length) {
    return { queue, currentIndex };
  }
  const nextQueue = queue.filter((_, idx) => idx !== removeIndex);
  if (nextQueue.length === 0) {
    return { queue: [], currentIndex: -1 };
  }
  if (removeIndex < currentIndex) {
    return { queue: nextQueue, currentIndex: currentIndex - 1 };
  }
  if (removeIndex === currentIndex) {
    return {
      queue: nextQueue,
      currentIndex: Math.min(currentIndex, nextQueue.length - 1),
    };
  }
  return { queue: nextQueue, currentIndex };
}

/**
 * Moves a queue item from fromIndex to toIndex while keeping currentIndex tracking the same song.
 */
export function reorderQueueItem(
  queue: Track[],
  currentIndex: number,
  fromIndex: number,
  toIndex: number
): QueueMutationResult {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= queue.length ||
    toIndex >= queue.length ||
    fromIndex === toIndex
  ) {
    return { queue, currentIndex };
  }

  const activeId = queue[currentIndex]?.videoId;
  const nextQueue = [...queue];
  const [moved] = nextQueue.splice(fromIndex, 1);
  nextQueue.splice(toIndex, 0, moved);

  const nextCurrentIndex = activeId
    ? nextQueue.findIndex((item) => item.videoId === activeId)
    : currentIndex;

  return {
    queue: nextQueue,
    currentIndex: nextCurrentIndex >= 0 ? nextCurrentIndex : currentIndex,
  };
}

/**
 * Clears all tracks after currentIndex (Apple Music "Clear Up Next").
 */
export function clearUpcomingQueue(
  queue: Track[],
  currentIndex: number
): QueueMutationResult {
  if (queue.length === 0 || currentIndex < 0) {
    return { queue: [], currentIndex: -1 };
  }
  return {
    queue: queue.slice(0, currentIndex + 1),
    currentIndex,
  };
}

/**
 * Formats remaining milliseconds of a sleep timer into compact Indonesian readout.
 */
export function formatSleepTimerRemaining(remainingMs: number): string {
  if (!Number.isFinite(remainingMs) || remainingMs <= 0) return '0:00';
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Builds a clean shareable deep-link URL for a track.
 */
export function buildShareTrackUrl(origin: string, videoId: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return `${cleanOrigin}/?play=${encodeURIComponent(videoId)}`;
}
