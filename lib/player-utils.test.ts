import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendPlayLast,
  buildShareTrackUrl,
  clearUpcomingQueue,
  dedupeTracks,
  formatSleepTimerRemaining,
  getNextTrackIndex,
  getPrevTrackIndex,
  insertPlayNext,
  pushRecentTrack,
  removeQueueItem,
  reorderQueueItem,
  toggleFavoriteTrack,
} from './player-utils';
import type { Track } from './types';

const makeTrack = (id: string): Track => ({
  videoId: id,
  title: `Track ${id}`,
  artist: 'Artist',
  thumbnail: null,
});

test('dedupeTracks removes duplicate videoIds preserving order', () => {
  const result = dedupeTracks([makeTrack('a'), makeTrack('b'), makeTrack('a')]);
  assert.deepEqual(
    result.map((t) => t.videoId),
    ['a', 'b']
  );
});

test('getNextTrackIndex respects repeat modes and shuffle', () => {
  assert.equal(getNextTrackIndex(0, 3, 'off', false), 1);
  assert.equal(getNextTrackIndex(2, 3, 'off', false), -1);
  assert.equal(getNextTrackIndex(2, 3, 'all', false), 0);
  assert.equal(getNextTrackIndex(1, 3, 'one', false), 1);
  assert.equal(
    getNextTrackIndex(1, 3, 'off', true, () => 0.4),
    2
  );
});

test('getPrevTrackIndex wraps on repeat all and clamps on repeat off', () => {
  assert.equal(getPrevTrackIndex(2, 3, 'off'), 1);
  assert.equal(getPrevTrackIndex(0, 3, 'off'), 0);
  assert.equal(getPrevTrackIndex(0, 3, 'all'), 2);
});

test('toggleFavoriteTrack adds and removes tracks cleanly', () => {
  const t1 = makeTrack('1');
  const t2 = makeTrack('2');
  const added = toggleFavoriteTrack([t1], t2);
  assert.equal(added.isNowFavorite, true);
  assert.deepEqual(
    added.nextFavorites.map((t) => t.videoId),
    ['2', '1']
  );

  const removed = toggleFavoriteTrack(added.nextFavorites, t2);
  assert.equal(removed.isNowFavorite, false);
  assert.deepEqual(
    removed.nextFavorites.map((t) => t.videoId),
    ['1']
  );
});

test('pushRecentTrack moves played track to top and enforces cap', () => {
  const initial = [makeTrack('1'), makeTrack('2'), makeTrack('3')];
  const updated = pushRecentTrack(initial, makeTrack('2'), 3);
  assert.deepEqual(
    updated.map((t) => t.videoId),
    ['2', '1', '3']
  );
  const capped = pushRecentTrack(updated, makeTrack('4'), 3);
  assert.deepEqual(
    capped.map((t) => t.videoId),
    ['4', '2', '1']
  );
});

test('insertPlayNext inserts right after currentIndex and deduplicates cleanly', () => {
  const q = [makeTrack('a'), makeTrack('b'), makeTrack('c')];
  const inserted = insertPlayNext(q, 0, makeTrack('d'));
  assert.equal(inserted.currentIndex, 0);
  assert.deepEqual(
    inserted.queue.map((t) => t.videoId),
    ['a', 'd', 'b', 'c']
  );

  // Moving an earlier track into Play Next keeps currentIndex locked on 'c'
  const moved = insertPlayNext(q, 2, makeTrack('a'));
  assert.equal(moved.currentIndex, 1);
  assert.deepEqual(
    moved.queue.map((t) => t.videoId),
    ['b', 'c', 'a']
  );
});

test('appendPlayLast moves or appends track to end without shifting active song', () => {
  const q = [makeTrack('a'), makeTrack('b'), makeTrack('c')];
  const appended = appendPlayLast(q, 1, makeTrack('d'));
  assert.equal(appended.currentIndex, 1);
  assert.deepEqual(
    appended.queue.map((t) => t.videoId),
    ['a', 'b', 'c', 'd']
  );

  const movedToEnd = appendPlayLast(q, 1, makeTrack('a'));
  assert.equal(movedToEnd.currentIndex, 0);
  assert.deepEqual(
    movedToEnd.queue.map((t) => t.videoId),
    ['b', 'c', 'a']
  );
});

test('removeQueueItem, reorderQueueItem, and clearUpcomingQueue keep active index safe', () => {
  const q = [makeTrack('a'), makeTrack('b'), makeTrack('c'), makeTrack('d')];

  const removedBefore = removeQueueItem(q, 2, 0);
  assert.equal(removedBefore.currentIndex, 1);
  assert.deepEqual(
    removedBefore.queue.map((t) => t.videoId),
    ['b', 'c', 'd']
  );

  const reordered = reorderQueueItem(q, 1, 3, 2);
  assert.equal(reordered.currentIndex, 1);
  assert.deepEqual(
    reordered.queue.map((t) => t.videoId),
    ['a', 'b', 'd', 'c']
  );

  const cleared = clearUpcomingQueue(q, 1);
  assert.equal(cleared.currentIndex, 1);
  assert.deepEqual(
    cleared.queue.map((t) => t.videoId),
    ['a', 'b']
  );
});

test('formatSleepTimerRemaining and buildShareTrackUrl produce crisp output', () => {
  assert.equal(formatSleepTimerRemaining(0), '0:00');
  assert.equal(formatSleepTimerRemaining(65_000), '1:05');
  assert.equal(formatSleepTimerRemaining(3_661_000), '1:01:01');
  assert.equal(
    buildShareTrackUrl('https://gemamusic.app/', 'dQw4w9WgXcQ'),
    'https://gemamusic.app/?play=dQw4w9WgXcQ'
  );
});
