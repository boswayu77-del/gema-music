import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePlayerLayout } from './player-layout';

test('desktop and ultrawide monitors use expansive split layout with large artwork', () => {
  const qhd = resolvePlayerLayout(2560, 1440);
  assert.equal(qhd.isSplit, true);
  assert.equal(qhd.density, 'regular');
  assert.equal(qhd.showInlineUtilityStrip, true);
  assert.equal(qhd.showVolumeSlider, true);
  assert.ok(qhd.artworkSizePx >= 380 && qhd.artworkSizePx <= 420);

  const fhd = resolvePlayerLayout(1920, 1080);
  assert.equal(fhd.isSplit, true);
  assert.equal(fhd.density, 'regular');
  assert.ok(fhd.artworkSizePx >= 380 && fhd.artworkSizePx <= 420);

  const macbook = resolvePlayerLayout(1440, 900);
  assert.equal(macbook.isSplit, true);
  assert.equal(macbook.density, 'regular');
  assert.ok(macbook.artworkSizePx >= 340 && macbook.artworkSizePx <= 390);
});

test('standard and short laptops scale artwork down cleanly without clipping controls', () => {
  // 1366x768 Windows laptop inside Chrome (~650px inner height)
  const laptop = resolvePlayerLayout(1366, 650);
  assert.equal(laptop.isSplit, true);
  assert.equal(laptop.density, 'compact');
  assert.equal(laptop.showInlineUtilityStrip, true);
  assert.ok(laptop.artworkSizePx <= 290 && laptop.artworkSizePx >= 220);
  // Artwork + compact chrome (~368px) must never exceed viewport height
  assert.ok(laptop.artworkSizePx + 368 <= 650);

  // Short wide desktop window / Chrome Desktop mode (1280x480)
  const shortDesktop = resolvePlayerLayout(1280, 480);
  assert.equal(shortDesktop.isSplit, true);
  assert.equal(shortDesktop.density, 'ultra-compact');
  assert.equal(shortDesktop.showVolumeSlider, true);
  assert.ok(shortDesktop.artworkSizePx <= 210 && shortDesktop.artworkSizePx >= 112);
});

test('tablet landscape uses split layout while tablet portrait uses spacious single-column sheet', () => {
  const ipadLandscape = resolvePlayerLayout(1024, 768);
  assert.equal(ipadLandscape.isSplit, true);
  assert.equal(ipadLandscape.density, 'regular');
  assert.ok(ipadLandscape.artworkSizePx >= 300 && ipadLandscape.artworkSizePx <= 360);

  const ipadPortrait = resolvePlayerLayout(768, 1024);
  assert.equal(ipadPortrait.isSplit, false);
  assert.equal(ipadPortrait.density, 'regular');
  assert.ok(ipadPortrait.artworkSizePx >= 340 && ipadPortrait.artworkSizePx <= 380);
});

test('smartphones portrait and landscape adapt cleanly without vertical clipping', () => {
  const iphone = resolvePlayerLayout(390, 844);
  assert.equal(iphone.isSplit, false);
  assert.equal(iphone.density, 'regular');
  assert.ok(iphone.artworkSizePx >= 260 && iphone.artworkSizePx <= 310);

  const compactAndroid = resolvePlayerLayout(360, 640);
  assert.equal(compactAndroid.isSplit, false);
  assert.equal(compactAndroid.density, 'compact');
  assert.ok(compactAndroid.artworkSizePx + 356 <= 640);

  // Landscape phone switches to ultra-compact split view so lyrics & controls stay usable
  const landscapePhone = resolvePlayerLayout(844, 390);
  assert.equal(landscapePhone.isSplit, true);
  assert.equal(landscapePhone.density, 'ultra-compact');
  assert.equal(landscapePhone.showInlineUtilityStrip, false);
  assert.ok(landscapePhone.artworkSizePx >= 84 && landscapePhone.artworkSizePx <= 160);
});
