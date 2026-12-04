import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractBrowseId,
  extractVideoId,
  isAllowedAudioHost,
  isValidBrowseId,
  isValidRangeHeader,
  isValidVideoId,
  parseDurationToSeconds,
  upgradeThumbnailUrl,
} from './ytmusic-validators';

test('extractVideoId and isValidVideoId handle URLs, raw IDs, and reject browse IDs', () => {
  assert.equal(extractVideoId('dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(
    extractVideoId('https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=RD123'),
    'dQw4w9WgXcQ'
  );
  assert.equal(extractVideoId('https://youtu.be/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(extractVideoId('MPREb_123456'), null);
  assert.equal(extractVideoId('UC1234567890'), null);
  assert.equal(isValidVideoId('dQw4w9WgXcQ'), true);
  assert.equal(isValidVideoId('../etc/passwd'), false);
});

test('extractBrowseId and isValidBrowseId validate albums, artists, and playlists', () => {
  assert.equal(extractBrowseId('MPREb_abc123'), 'MPREb_abc123');
  assert.equal(
    extractBrowseId('https://music.youtube.com/playlist?list=PLxyz123'),
    'VLPLxyz123'
  );
  assert.equal(isValidBrowseId('UC_x5XG1OV2P6uZZ5FSM9Ttw'), true);
  assert.equal(isValidBrowseId('../../secret'), false);
});

test('isAllowedAudioHost enforces strict googlevideo.com HTTPS allowlist', () => {
  assert.equal(
    isAllowedAudioHost('https://rr3---sn-abc123.googlevideo.com/videoplayback?expire=1'),
    true
  );
  assert.equal(isAllowedAudioHost('http://rr3.googlevideo.com/videoplayback'), false);
  assert.equal(isAllowedAudioHost('https://127.0.0.1/videoplayback'), false);
  assert.equal(isAllowedAudioHost('https://169.254.169.254/latest/meta-data'), false);
  assert.equal(isAllowedAudioHost('https://evil.com/googlevideo.com'), false);
});

test('isValidRangeHeader validates safe byte ranges only', () => {
  assert.equal(isValidRangeHeader('bytes=0-'), true);
  assert.equal(isValidRangeHeader('bytes=1024-65535'), true);
  assert.equal(isValidRangeHeader('bytes=0-100, 200-300'), false);
  assert.equal(isValidRangeHeader('invalid'), false);
});

test('upgradeThumbnailUrl upgrades Google artwork resolution cleanly', () => {
  assert.equal(
    upgradeThumbnailUrl(
      'https://lh3.googleusercontent.com/abc123=w60-h60-l90-rj',
      800
    ),
    'https://lh3.googleusercontent.com/abc123=w800-h800-l90-rj'
  );
  assert.equal(upgradeThumbnailUrl('javascript:alert(1)'), null);
});

test('parseDurationToSeconds parses mm:ss and h:mm:ss', () => {
  assert.equal(parseDurationToSeconds('3:45'), 225);
  assert.equal(parseDurationToSeconds('1:02:03'), 3723);
  assert.equal(parseDurationToSeconds(null), 0);
});
