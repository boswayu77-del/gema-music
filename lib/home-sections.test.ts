import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEditorialHeroCards,
  chunkTracksIntoColumns,
  CITY_TOP_25_CHARTS,
  CURATED_PLAYLIST_SHELF,
  DAILY_TOP_100_CHARTS,
  EXPLORE_MORE_LINKS,
  getChartCollectionById,
} from './home-sections';
import type { HomeFeedData, Track } from './types';

function makeTrack(id: string): Track {
  return {
    videoId: id,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    thumbnail: null,
  };
}

test('chunkTracksIntoColumns groups tracks into 4-row Apple Music swipe columns', () => {
  const tracks = Array.from({ length: 10 }, (_, i) => makeTrack(`t${i + 1}`));
  const cols = chunkTracksIntoColumns(tracks, 4);
  assert.equal(cols.length, 3);
  assert.equal(cols[0].length, 4);
  assert.equal(cols[1].length, 4);
  assert.equal(cols[2].length, 2);
  assert.deepEqual(chunkTracksIntoColumns([], 4), []);
});

test('buildEditorialHeroCards deduplicates featured, trending, and Indonesian hits cleanly', () => {
  const shared = makeTrack('v1');
  const data: HomeFeedData = {
    featured: shared,
    quickPicks: [shared, makeTrack('v2'), makeTrack('v3')],
    trendingTracks: [shared, makeTrack('v4'), makeTrack('v5')],
    indonesianHits: [shared, makeTrack('v6')],
    topArtists: [],
    exploreCategories: [],
    source: 'live',
  };
  const cards = buildEditorialHeroCards(data);
  assert.equal(cards.length, 4);
  const ids = new Set(cards.map((c) => c.track.videoId));
  assert.equal(ids.size, 4);
  assert.equal(cards[0].track.videoId, 'v1');
});

test('curated Top 100, Top 25 City charts, playlists, and directory links are complete and actionable', () => {
  assert.ok(DAILY_TOP_100_CHARTS.length >= 6);
  assert.ok(CITY_TOP_25_CHARTS.length >= 6);
  assert.ok(CURATED_PLAYLIST_SHELF.length >= 6);
  assert.ok(EXPLORE_MORE_LINKS.length >= 5);

  for (const chart of [...DAILY_TOP_100_CHARTS, ...CITY_TOP_25_CHARTS]) {
    assert.ok(chart.query.trim().length > 3);
    assert.equal(chart.palette.length, 4);
  }
});

test('every "Top N" chart declares N songs and enough queries to fill them', () => {
  for (const chart of DAILY_TOP_100_CHARTS) {
    assert.equal(chart.size, 100, chart.id);
    assert.match(chart.title, /^Top 100/);
    assert.ok(chart.queries.length >= 8, `${chart.id} needs >= 8 queries to reach 100 songs`);
    assert.equal(chart.queries[0], chart.query);
  }
  for (const chart of CITY_TOP_25_CHARTS) {
    assert.equal(chart.size, 25, chart.id);
    assert.match(chart.title, /^Top 25/);
    assert.ok(chart.queries.length >= 3, chart.id);
    assert.equal(chart.queries[0], chart.query);
  }
  for (const chart of [...DAILY_TOP_100_CHARTS, ...CITY_TOP_25_CHARTS]) {
    // badge and title numbers must agree with the declared size
    assert.equal(chart.badge, `Top ${chart.size}`);
    assert.equal(new Set(chart.queries).size, chart.queries.length, `${chart.id} has duplicate queries`);
  }
});

test('getChartCollectionById resolves Top 100, Top 25 City, and Curated Playlists', () => {
  const idTop100 = getChartCollectionById('top100-id');
  assert.ok(idTop100);
  assert.equal(idTop100.title, 'Top 100: Indonesia');
  assert.equal(idTop100.kind, 'top100');
  assert.equal(idTop100.palette.length, 4);
  assert.equal(idTop100.size, 100);
  assert.equal(idTop100.numbered, true);

  const cityJkt = getChartCollectionById('city-jakarta');
  assert.ok(cityJkt);
  assert.equal(cityJkt.title, 'Top 25: Jakarta');
  assert.equal(cityJkt.kind, 'city');
  assert.equal(cityJkt.size, 25);

  const curated = getChartCollectionById(CURATED_PLAYLIST_SHELF[0].id);
  assert.ok(curated);
  assert.equal(curated.kind, 'curated');
  assert.equal(curated.numbered, false);
  assert.ok(curated.size > 0);
  assert.ok(curated.description.length > 20);

  assert.equal(getChartCollectionById('non-existent-chart-id'), null);
});
