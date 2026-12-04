import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isGenuineSong,
  mergeRankedTracks,
  normalizeTrackKey,
  resolveChartNumberLabel,
  resolveChartTitle,
} from './chart-builder';
import type { Track } from './types';

const ART = 'https://lh3.googleusercontent.com/cover=w544-h544-l90-rj';

function song(id: string, title = `Song ${id}`, artist = `Artist ${id}`, thumbnail: string | null = ART): Track {
  return { videoId: id, title, artist, thumbnail };
}

function batch(prefix: string, n: number): Track[] {
  return Array.from({ length: n }, (_, i) => song(`${prefix}${i + 1}`));
}

test('mergeRankedTracks returns exactly `limit` unique songs when enough exist', () => {
  const sources = [batch('a', 40), batch('b', 40), batch('c', 40)];
  const top = mergeRankedTracks(sources, 100);
  assert.equal(top.length, 100);
  assert.equal(new Set(top.map((t) => t.videoId)).size, 100);
  assert.equal(mergeRankedTracks(sources, 25).length, 25);
});

test('mergeRankedTracks interleaves sources so rank 1..3 come from different queries', () => {
  const top = mergeRankedTracks([batch('a', 5), batch('b', 5), batch('c', 5)], 6);
  assert.deepEqual(top.map((t) => t.videoId), ['a1', 'b1', 'c1', 'a2', 'b2', 'c2']);
});

test('mergeRankedTracks removes duplicate ids and same-title/same-artist repeats', () => {
  const a = [song('x1', 'Hello (Official Audio)', 'Adele'), song('x2', 'Other', 'Zed')];
  const b = [song('y1', 'Hello', 'Adele'), song('x1', 'Hello again', 'Adele'), song('y3', 'Third', 'Q')];
  const top = mergeRankedTracks([a, b], 10);
  assert.deepEqual(top.map((t) => t.videoId), ['x1', 'x2', 'y3']);
});

test('mergeRankedTracks keeps different artists with the same title', () => {
  const top = mergeRankedTracks([[song('1', 'Stuck', 'LANY'), song('2', 'Stuck', 'Someone Else')]], 5);
  assert.equal(top.length, 2);
});

test('mergeRankedTracks drops sped-up / karaoke / mix junk', () => {
  const top = mergeRankedTracks(
    [[song('1', 'Real Song'), song('2', 'Real Song (Sped Up)', 'Other'), song('3', 'Karaoke Night', 'K'), song('4', 'Top Hits 2025 Nonstop')]],
    10
  );
  assert.deepEqual(top.map((t) => t.videoId), ['1']);
});

test('mergeRankedTracks prefers songs with real HD covers when there are enough of them', () => {
  const withArt = batch('a', 30);
  const noArt = [song('n1', 'No Art', 'X', 'https://i.ytimg.com/vi/n1/hqdefault.jpg')];
  const top = mergeRankedTracks([noArt, withArt], 25);
  assert.equal(top.length, 25);
  assert.ok(top.every((t) => t.thumbnail === ART));
});

test('mergeRankedTracks keeps art-less songs only when needed to reach the size', () => {
  const noArt = song('n1', 'No Art', 'X', null);
  const top = mergeRankedTracks([[noArt], batch('a', 3)], 10);
  assert.equal(top.length, 4);
});

test('mergeRankedTracks reports short charts honestly and never exceeds limit', () => {
  assert.equal(mergeRankedTracks([batch('a', 7)], 100).length, 7);
  assert.equal(mergeRankedTracks([batch('a', 7)], 0).length, 0);
  assert.equal(mergeRankedTracks([], 25).length, 0);
});

test('resolveChartNumberLabel / resolveChartTitle keep the number in sync with the list', () => {
  assert.equal(resolveChartNumberLabel(100, 100), 'Top 100');
  assert.equal(resolveChartNumberLabel(100, 87), 'Top 87');
  assert.equal(resolveChartNumberLabel(25, 0), 'Top 25');
  assert.equal(resolveChartNumberLabel(25, 40), 'Top 25');
  assert.equal(resolveChartTitle('Top 100: Indonesia', 100, 62), 'Top 62: Indonesia');
  assert.equal(resolveChartTitle('Top 25: Jakarta', 25, 25), 'Top 25: Jakarta');
  assert.equal(resolveChartTitle("Today's Hits", 30, 30), "Today's Hits");
});

test('normalizeTrackKey collapses brackets and keeps non-latin titles', () => {
  assert.equal(normalizeTrackKey('Hello (Official Audio) [HD]'), 'hello');
  assert.equal(normalizeTrackKey('香港'), '香港');
});

test('isGenuineSong rejects over-long compilations', () => {
  assert.equal(isGenuineSong({ ...song('1'), durationSeconds: 3600 }), false);
  assert.equal(isGenuineSong(song('2')), true);
});
