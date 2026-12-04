import test from 'node:test';
import assert from 'node:assert/strict';
import { hasHdArtwork, isVideoFrameUrl, toHdArtworkUrl } from './artwork';

test('isVideoFrameUrl flags YouTube video snapshots but not album art', () => {
  assert.equal(isVideoFrameUrl('https://i.ytimg.com/vi/abc123/hqdefault.jpg'), true);
  assert.equal(isVideoFrameUrl('https://i.ytimg.com/vi_webp/abc123/maxresdefault.webp'), true);
  assert.equal(isVideoFrameUrl('https://img.youtube.com/vi/abc123/0.jpg'), true);
  assert.equal(isVideoFrameUrl('https://lh3.googleusercontent.com/abc=w544-h544-l90-rj'), false);
  assert.equal(isVideoFrameUrl('https://yt3.ggpht.com/artist=s176-c-k'), false);
  assert.equal(isVideoFrameUrl(null), false);
  assert.equal(isVideoFrameUrl('not a url'), false);
});

test('toHdArtworkUrl upgrades Google covers to square HD and rejects video frames', () => {
  assert.equal(
    toHdArtworkUrl('https://lh3.googleusercontent.com/abc=w226-h226-l90-rj', 1000),
    'https://lh3.googleusercontent.com/abc=w1000-h1000-l90-rj'
  );
  assert.equal(
    toHdArtworkUrl('https://yt3.ggpht.com/xyz=s88-c-k-c0x00ffffff-no-rj', 800),
    'https://yt3.ggpht.com/xyz=s800-c-k-c0x00ffffff-no-rj'
  );
  assert.equal(toHdArtworkUrl('https://i.ytimg.com/vi/abc/hqdefault.jpg'), null);
  assert.equal(toHdArtworkUrl('http://lh3.googleusercontent.com/abc=w226-h226'), null);
  assert.equal(toHdArtworkUrl('javascript:alert(1)'), null);
  assert.equal(toHdArtworkUrl(undefined), null);
  assert.equal(toHdArtworkUrl('https://picsum.photos/seed/x/600/600'), 'https://picsum.photos/seed/x/600/600');
});

test('hasHdArtwork is false for video frames and missing thumbnails', () => {
  assert.equal(hasHdArtwork({ thumbnail: 'https://lh3.googleusercontent.com/a=w60-h60' }), true);
  assert.equal(hasHdArtwork({ thumbnail: 'https://i.ytimg.com/vi/a/hqdefault.jpg' }), false);
  assert.equal(hasHdArtwork({ thumbnail: null }), false);
  assert.equal(hasHdArtwork(null), false);
});
