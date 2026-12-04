import test from 'node:test';
import assert from 'node:assert/strict';
import type { Track, UserPlaylist } from './types';
import {
  addTrackToUserPlaylist,
  createUserPlaylist,
  deleteUserPlaylist,
  formatPlaylistTotalDuration,
  getPlaylistCoverArtworks,
  removeTrackFromUserPlaylist,
  reorderUserPlaylistTracks,
  toggleTrackInUserPlaylist,
  updateUserPlaylistMeta,
  validatePlaylistName,
} from './playlist-utils';

const trackA: Track = {
  videoId: 'aaaaaaaaaaa',
  title: 'Hati-Hati di Jalan',
  artist: 'Tulus',
  duration: '4:02',
  durationSeconds: 242,
  thumbnail: 'https://lh3.googleusercontent.com/coverA',
};

const trackB: Track = {
  videoId: 'bbbbbbbbbbb',
  title: 'Sial',
  artist: 'Mahalini',
  duration: '4:03',
  durationSeconds: 243,
  thumbnail: 'https://lh3.googleusercontent.com/coverB',
};

const trackC: Track = {
  videoId: 'ccccccccccc',
  title: 'Komang',
  artist: 'Raim Laode',
  duration: '3:42',
  durationSeconds: 222,
  thumbnail: 'https://lh3.googleusercontent.com/coverC',
};

const trackD: Track = {
  videoId: 'ddddddddddd',
  title: 'Monokrom',
  artist: 'Tulus',
  duration: '3:35',
  durationSeconds: 215,
  thumbnail: 'https://lh3.googleusercontent.com/coverD',
};

test('validatePlaylistName rejects empty whitespace and trims valid names', () => {
  assert.equal(validatePlaylistName('   ').valid, false);
  assert.equal(validatePlaylistName('a'.repeat(65)).valid, false);
  const res = validatePlaylistName('  Malam   Santai  ');
  assert.equal(res.valid, true);
  assert.equal(res.trimmed, 'Malam Santai');
});

test('createUserPlaylist creates playlist with deduped initial tracks', () => {
  const { nextPlaylists, created } = createUserPlaylist(
    [],
    'Favorit Malam',
    'Lagu tenang sebelum tidur',
    [trackA, trackA, trackB],
    1000,
    'pl_test'
  );
  assert.ok(created);
  assert.equal(created.id, 'pl_test');
  assert.equal(created.tracks.length, 2);
  assert.equal(nextPlaylists.length, 1);
});

test('add, toggle, remove, and reorder tracks inside playlist', () => {
  const seed: UserPlaylist[] = [
    {
      id: 'pl_1',
      name: 'Santai',
      description: '',
      tracks: [trackA],
      createdAt: 100,
      updatedAt: 100,
    },
  ];

  // Duplicate add should be ignored
  const dup = addTrackToUserPlaylist(seed, 'pl_1', trackA, 200);
  assert.equal(dup.added, false);
  assert.equal(dup.nextPlaylists[0].tracks.length, 1);

  // Add new track
  const added = addTrackToUserPlaylist(seed, 'pl_1', trackB, 200);
  assert.equal(added.added, true);
  assert.equal(added.nextPlaylists[0].tracks.length, 2);

  // Reorder tracks
  const reordered = reorderUserPlaylistTracks(
    added.nextPlaylists,
    'pl_1',
    1,
    0,
    300
  );
  assert.equal(reordered[0].tracks[0].videoId, trackB.videoId);
  assert.equal(reordered[0].tracks[1].videoId, trackA.videoId);

  // Toggle removes existing track
  const toggledOff = toggleTrackInUserPlaylist(reordered, 'pl_1', trackA, 400);
  assert.equal(toggledOff.isInPlaylist, false);
  assert.equal(toggledOff.nextPlaylists[0].tracks.length, 1);

  // Explicit remove
  const empty = removeTrackFromUserPlaylist(
    toggledOff.nextPlaylists,
    'pl_1',
    trackB.videoId,
    500
  );
  assert.equal(empty[0].tracks.length, 0);
});

test('updateUserPlaylistMeta and deleteUserPlaylist work cleanly', () => {
  const { nextPlaylists } = createUserPlaylist([], 'Awal', '', [], 100, 'pl_edit');
  const invalid = updateUserPlaylistMeta(nextPlaylists, 'pl_edit', '   ', '');
  assert.equal(invalid.updated, false);

  const renamed = updateUserPlaylistMeta(
    nextPlaylists,
    'pl_edit',
    'Kopi Pagi',
    'Akustik ringan',
    200
  );
  assert.equal(renamed.updated, true);
  assert.equal(renamed.nextPlaylists[0].name, 'Kopi Pagi');
  assert.equal(renamed.nextPlaylists[0].description, 'Akustik ringan');

  const afterDelete = deleteUserPlaylist(renamed.nextPlaylists, 'pl_edit');
  assert.equal(afterDelete.length, 0);
});

test('getPlaylistCoverArtworks and formatPlaylistTotalDuration produce accurate metadata', () => {
  const covers = getPlaylistCoverArtworks([trackA, trackB, trackA, trackC, trackD]);
  assert.equal(covers.length, 4);
  assert.equal(formatPlaylistTotalDuration([trackA, trackB, trackC]), '12 mnt');

  const longTracks: Track[] = Array.from({ length: 20 }, (_, i) => ({
    ...trackA,
    videoId: `vid_${i}`,
    durationSeconds: 240,
  }));
  assert.equal(formatPlaylistTotalDuration(longTracks), '1 jam 20 mnt');
});
