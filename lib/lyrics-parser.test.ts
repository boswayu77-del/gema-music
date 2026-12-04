import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampLyricOffset,
  findActiveLyricIndex,
  formatLyricOffset,
  formatRemainingTime,
  formatTime,
  parseLrc,
  selectBestAlternateVideo,
  selectBestLrclibCandidate,
  synthesizeSyncedLyrics,
} from './lyrics-parser';

test('formatTime handles standard seconds, hours, and edge cases', () => {
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(244.9), '4:04');
  assert.equal(formatTime(3661), '1:01:01');
  assert.equal(formatTime(-5), '0:00');
  assert.equal(formatTime(Number.NaN), '0:00');
});

test('formatRemainingTime outputs Apple Music minus format', () => {
  assert.equal(formatRemainingTime(30, 150), '-2:00');
  assert.equal(formatRemainingTime(160, 150), '-0:00');
  assert.equal(formatRemainingTime(10, 0), '-0:00');
});

test('parseLrc parses timestamps, multi-tag lines, and sorts chronologically', () => {
  const sample = `
[ti:Test Song]
[00:12.50]Line two
[00:05.00][00:25.00]Repeated chorus
[00:18.250]Line three
`;
  const parsed = parseLrc(sample, 180);
  assert.equal(parsed.length, 4);
  assert.equal(parsed[0].text, 'Repeated chorus');
  assert.equal(parsed[0].time, 5);
  assert.equal(parsed[1].text, 'Line two');
  assert.equal(parsed[1].time, 12.5);
  assert.equal(parsed[2].text, 'Line three');
  assert.equal(parsed[2].time, 18.25);
  assert.equal(parsed[3].text, 'Repeated chorus');
  assert.equal(parsed[3].time, 25);
  assert.equal(parsed[3].endTime, 180);
});

test('parseLrc respects standard [offset:ms] metadata tag', () => {
  const delayed = `[offset:-1500]\n[00:10.00]First\n[00:20.00]Second`;
  const parsedDelayed = parseLrc(delayed, 60);
  assert.equal(parsedDelayed[0].time, 11.5);
  assert.equal(parsedDelayed[1].time, 21.5);

  const advanced = `[offset:+500]\n[00:10.00]First`;
  const parsedAdvanced = parseLrc(advanced, 60);
  assert.equal(parsedAdvanced[0].time, 9.5);
});

test('selectBestLrclibCandidate prefers duration-matched studio track over sped-up or wrong-duration edits', () => {
  const spedUpLrc = `[00:05.00]Line 1\n[00:40.00]Line 2\n[02:10.00]Line 3`;
  const studioLrc = `[00:12.00]Line 1\n[01:20.00]Line 2\n[03:40.00]Line 3`;
  const result = selectBestLrclibCandidate(
    [
      {
        trackName: 'Hati-Hati di Jalan (Sped Up)',
        artistName: 'Tulus',
        duration: 190,
        syncedLyrics: spedUpLrc,
      },
      {
        trackName: 'Hati-Hati di Jalan',
        artistName: 'Tulus',
        duration: 242,
        syncedLyrics: studioLrc,
      },
    ],
    'Hati-Hati di Jalan',
    'Tulus',
    242
  );
  assert.equal(result.syncedLyrics, studioLrc);
});

test('selectBestLrclibCandidate rejects synced lyrics when duration differs by more than 11s', () => {
  const wrongDurationLrc = `[00:05.00]A\n[00:30.00]B\n[02:20.00]C`;
  const result = selectBestLrclibCandidate(
    [
      {
        trackName: 'Blinding Lights',
        artistName: 'The Weeknd',
        duration: 165,
        syncedLyrics: wrongDurationLrc,
        plainLyrics: 'A\nB\nC',
      },
    ],
    'Blinding Lights',
    'The Weeknd',
    202
  );
  assert.equal(result.syncedLyrics, null);
  assert.equal(result.plainLyrics, 'A\nB\nC');
});

test('selectBestAlternateVideo prefers duration-matched official audio over official music video with intro', () => {
  const chosen = selectBestAlternateVideo(
    [
      {
        videoId: 'mvWithIntro1',
        title: 'The Weeknd - Blinding Lights (Official Music Video)',
        durationSeconds: 263,
      },
      {
        videoId: 'audioMatch01',
        title: 'The Weeknd - Blinding Lights (Official Audio)',
        durationSeconds: 202,
      },
    ],
    'origTrack001',
    200
  );
  assert.equal(chosen, 'audioMatch01');
});

test('clampLyricOffset and formatLyricOffset handle bounds and display formatting', () => {
  assert.equal(clampLyricOffset(0), 0);
  assert.equal(clampLyricOffset(-25), -15);
  assert.equal(clampLyricOffset(20), 15);
  assert.equal(clampLyricOffset(-0.0), 0);
  assert.equal(formatLyricOffset(0), 'Pas');
  assert.equal(formatLyricOffset(-1.5), '-1.5d');
  assert.equal(formatLyricOffset(0.5), '+0.5d');
});

test('synthesizeSyncedLyrics maps plain lyrics smoothly across song duration', () => {
  const plain = `[Verse 1]\nFirst line of song\nSecond longer line of the song here\n\n[Chorus]\nChorus line one\nChorus line two`;
  const lines = synthesizeSyncedLyrics(plain, 200);
  assert.equal(lines.length, 4);
  assert.ok(lines[0].time >= 4 && lines[0].time <= 14);
  for (let i = 1; i < lines.length; i++) {
    assert.ok(lines[i].time > lines[i - 1].time);
  }
  assert.ok(lines[lines.length - 1].endTime <= 200);
});

test('findActiveLyricIndex locates exact active lyric line with lead offset', () => {
  const lines = parseLrc(
    `[00:10.00]First\n[00:20.00]Second\n[00:35.00]Third`,
    60
  );
  assert.equal(findActiveLyricIndex(lines, 2, 0.05), -1);
  assert.equal(findActiveLyricIndex(lines, 9.7, 0.05), -1);
  assert.equal(findActiveLyricIndex(lines, 9.96, 0.05), 0);
  assert.equal(findActiveLyricIndex(lines, 19.5, 0.05), 0);
  assert.equal(findActiveLyricIndex(lines, 20.0, 0.05), 1);
  assert.equal(findActiveLyricIndex(lines, 50.0, 0.05), 2);
});

test('computeSyncedLyricState applies perceptual lead so lyrics never feel late and tracks lineProgress', async () => {
  const { computeSyncedLyricState, DEFAULT_LYRIC_LEAD_SECONDS } = await import(
    './lyrics-parser'
  );
  const lines = parseLrc(
    `[00:10.00]First line\n[00:20.00]Second line\n[00:30.00]Third line`,
    60
  );

  // During intro: activeIndex is -1 and introProgress smoothly climbs toward 1
  const intro = computeSyncedLyricState(lines, 5, 0, DEFAULT_LYRIC_LEAD_SECONDS);
  assert.equal(intro.activeIndex, -1);
  assert.ok(intro.introProgress > 0.5 && intro.introProgress < 0.6);

  // Just 0.25s before 10.00s, perceptual lead (0.32s) already activates line 0
  const earlyTrigger = computeSyncedLyricState(
    lines,
    9.75,
    0,
    DEFAULT_LYRIC_LEAD_SECONDS
  );
  assert.equal(earlyTrigger.activeIndex, 0);
  assert.ok(earlyTrigger.lineProgress >= 0 && earlyTrigger.lineProgress < 0.05);

  // Midway through line 1 (10s span from 20s to 30s)
  const mid = computeSyncedLyricState(lines, 25, 0, 0);
  assert.equal(mid.activeIndex, 1);
  assert.equal(mid.lineProgress, 0.5);
});
