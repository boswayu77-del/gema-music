import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEqPreset,
  clampEqGain,
  computeCrossfadeGain,
  DEFAULT_EQ_SETTINGS,
  isEqActive,
  sanitizeCrossfade,
  sanitizeEqSettings,
  updateEqBand,
} from './audio-eq';

test('clampEqGain bounds values between -12 and +12 in 0.5dB increments', () => {
  assert.equal(clampEqGain(18), 12);
  assert.equal(clampEqGain(-20), -12);
  assert.equal(clampEqGain(3.3), 3.5);
  assert.equal(clampEqGain(Number.NaN), 0);
});

test('applyEqPreset & updateEqBand transition cleanly to custom mode', () => {
  const bass = applyEqPreset('bass');
  assert.equal(bass.preset, 'bass');
  assert.equal(isEqActive(bass), true);

  const custom = updateEqBand(bass, 2, 4);
  assert.equal(custom.preset, 'custom');
  assert.equal(custom.bands[2], 4);

  assert.equal(isEqActive(DEFAULT_EQ_SETTINGS), false);
});

test('sanitizeEqSettings and sanitizeCrossfade reject invalid persisted data', () => {
  const cleanEq = sanitizeEqSettings({ preset: 'unknown', bands: [99, -99, 1, 2, 3] });
  assert.equal(cleanEq.preset, 'custom');
  assert.deepEqual(cleanEq.bands, [12, -12, 1, 2, 3]);

  assert.deepEqual(sanitizeEqSettings({ bands: [1, 2] }), DEFAULT_EQ_SETTINGS);
  assert.equal(sanitizeCrossfade(5), 5);
  assert.equal(sanitizeCrossfade(99), 0);
});

test('computeCrossfadeGain ramps in smoothly and fades out near track end', () => {
  assert.equal(computeCrossfadeGain(0, 180, 0), 1);
  // Start of track with 5s crossfade should ramp in (< 1)
  const startGain = computeCrossfadeGain(0.5, 180, 5);
  assert.ok(startGain >= 0.15 && startGain < 0.8);
  // Mid-track should stay at full unity volume
  assert.equal(computeCrossfadeGain(90, 180, 5), 1);
  // 1s remaining with 5s crossfade should fade down cleanly
  const endGain = computeCrossfadeGain(179, 180, 5);
  assert.ok(endGain >= 0.06 && endGain < 0.5);
});
