import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track, UserPlaylist } from './types';
import {
  addListeningSeconds,
  buildSharePlaylistUrl,
  computeReplaySummary,
  decodeSharedPlaylist,
  EMPTY_LISTENING_STATS,
  encodeSharedPlaylist,
  exportLibraryBackup,
  parseAndMergeLibraryBackup,
  recordTrackPlayStat,
} from './library-transfer';

const sampleTracks: Track[] = [
  {
    videoId: 'abc12345678',
    title: 'Hati-Hati di Jalan',
    artist: 'Tulus',
    artists: [{ name: 'Tulus', id: 'UC_tulus' }],
    duration: '4:02',
    durationSeconds: 242,
    thumbnail: 'https://lh3.googleusercontent.com/tulus.jpg',
  },
  {
    videoId: 'xyz98765432',
    title: 'Sial',
    artist: 'Mahalini',
    artists: [{ name: 'Mahalini', id: 'UC_mahalini' }],
    duration: '4:03',
    durationSeconds: 243,
    thumbnail: 'https://lh3.googleusercontent.com/mahalini.jpg',
  },
];

test('encodeSharedPlaylist / decodeSharedPlaylist roundtrips Unicode playlists safely', () => {
  const playlist: UserPlaylist = {
    id: 'pl_1',
    name: 'Malam Hujan & Kopi ☕',
    description: 'Lagu santai buat begadang',
    tracks: sampleTracks,
    createdAt: 1000,
    updatedAt: 2000,
  };

  const encoded = encodeSharedPlaylist(playlist);
  const decoded = decodeSharedPlaylist(encoded);
  assert.ok(decoded);
  assert.equal(decoded.name, 'Malam Hujan & Kopi ☕');
  assert.equal(decoded.description, 'Lagu santai buat begadang');
  assert.equal(decoded.tracks.length, 2);
  assert.equal(decoded.tracks[0].videoId, 'abc12345678');

  const url = buildSharePlaylistUrl('https://gemamusic.app/', playlist);
  assert.ok(url.startsWith('https://gemamusic.app/?pl='));
  assert.equal(decodeSharedPlaylist('invalid!!!'), null);
});

test('exportLibraryBackup & parseAndMergeLibraryBackup merge cleanly without duplicates', () => {
  const existingPlaylist: UserPlaylist = {
    id: 'pl_existing',
    name: 'Lagu Favorit',
    description: '',
    tracks: [sampleTracks[0]],
    createdAt: 1000,
    updatedAt: 1000,
  };

  const backup = exportLibraryBackup({
    playlists: [
      existingPlaylist,
      {
        id: 'pl_new',
        name: 'Roadtrip',
        description: 'Buat di jalan',
        tracks: sampleTracks,
        createdAt: 1000,
        updatedAt: 2000,
      },
    ],
    favorites: sampleTracks,
    stats: recordTrackPlayStat(EMPTY_LISTENING_STATS, sampleTracks[0]),
  });

  const merged = parseAndMergeLibraryBackup(JSON.stringify(backup), {
    playlists: [existingPlaylist],
    favorites: [sampleTracks[0]],
    stats: EMPTY_LISTENING_STATS,
  });

  assert.equal(merged.ok, true);
  assert.equal(merged.addedPlaylists, 1);
  assert.equal(merged.addedFavorites, 1);
  assert.equal(merged.playlists?.length, 2);
  assert.equal(merged.favorites?.length, 2);
  assert.equal(merged.stats?.totalPlays, 1);

  const invalid = parseAndMergeLibraryBackup('{not json', {
    playlists: [],
    favorites: [],
    stats: EMPTY_LISTENING_STATS,
  });
  assert.equal(invalid.ok, false);
});

test('Listening stats & computeReplaySummary rank top tracks and top artists', () => {
  let stats = recordTrackPlayStat(EMPTY_LISTENING_STATS, sampleTracks[0], 100);
  stats = recordTrackPlayStat(stats, sampleTracks[0], 200);
  stats = addListeningSeconds(stats, sampleTracks[0], 185, 250);
  stats = recordTrackPlayStat(stats, sampleTracks[1], 300);
  stats = addListeningSeconds(stats, sampleTracks[1], 95, 350);

  const summary = computeReplaySummary(stats);
  assert.equal(summary.totalPlays, 3);
  assert.equal(summary.totalSeconds, 280);
  assert.equal(summary.totalMinutes, 5);
  assert.equal(summary.uniqueTracks, 2);
  assert.equal(summary.uniqueArtists, 2);
  assert.equal(summary.topTracks[0].track.videoId, 'abc12345678');
  assert.equal(summary.topArtists[0].name, 'Tulus');
});
