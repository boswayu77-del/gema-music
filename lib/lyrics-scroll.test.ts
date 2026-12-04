import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLyricScrollTargetTop,
  resolveReopenPanel,
  shouldIgnoreScrollEvent,
} from './lyrics-scroll';

test('computeLyricScrollTargetTop places active line in upper-third Apple Music focal zone', () => {
  const target = computeLyricScrollTargetTop({
    containerTop: 100,
    containerHeight: 600,
    containerScrollTop: 120,
    elementTop: 500,
    elementHeight: 60,
    singMode: false,
  });
  // relativeTop = 500 - 100 + 120 = 520
  // 520 - 600*0.28 (168) + 30 = 382
  assert.equal(target, 382);

  // Sing mode centers slightly lower (0.36)
  const singTarget = computeLyricScrollTargetTop({
    containerTop: 100,
    containerHeight: 600,
    containerScrollTop: 120,
    elementTop: 500,
    elementHeight: 60,
    singMode: true,
  });
  // 520 - 216 + 30 = 334
  assert.equal(singTarget, 334);

  // Clamps to 0 near the top of the song
  const topClamped = computeLyricScrollTargetTop({
    containerTop: 100,
    containerHeight: 600,
    containerScrollTop: 0,
    elementTop: 140,
    elementHeight: 48,
    singMode: false,
  });
  assert.equal(topClamped, 0);
});

test('shouldIgnoreScrollEvent prevents programmatic smooth scrolls from locking manual scroll', () => {
  assert.equal(shouldIgnoreScrollEvent(1000, 1700), true);
  assert.equal(shouldIgnoreScrollEvent(1700, 1700), true);
  assert.equal(shouldIgnoreScrollEvent(1701, 1700), false);
  assert.equal(shouldIgnoreScrollEvent(1000, 0), false);
  // Even after grace window expires, arriving right at programmatic target stays ignored
  assert.equal(shouldIgnoreScrollEvent(2500, 1700, 480, 485), true);
  // Scrolling far away from programmatic target triggers manual scroll properly
  assert.equal(shouldIgnoreScrollEvent(2500, 1700, 0, 485), false);
});

test('resolveReopenPanel remembers Lyrics mode like Apple Music when re-entering player', () => {
  // Mobile user dismissed while on Lyrics -> tapping mini player returns directly to Lyrics
  assert.equal(resolveReopenPanel('lyrics', undefined, false), 'lyrics');
  // Mobile user dismissed while on Cover -> tapping mini player opens Cover
  assert.equal(resolveReopenPanel('cover', undefined, false), 'cover');
  // Mobile user dismissed while on Queue -> tapping mini player opens Cover cleanly
  assert.equal(resolveReopenPanel('queue', undefined, false), 'cover');
  // Desktop user always opens Lyrics side-by-side by default
  assert.equal(resolveReopenPanel('cover', undefined, true), 'lyrics');
  // Explicit panel override is always honored
  assert.equal(resolveReopenPanel('lyrics', 'queue', false), 'queue');
  assert.equal(resolveReopenPanel('cover', 'lyrics', false), 'lyrics');
});
