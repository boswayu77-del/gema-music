import test from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { buildZipArchive, computeCrc32 } from './zip-builder';

test('computeCrc32 matches standard IEEE CRC-32 test vector', () => {
  const crc = computeCrc32(Buffer.from('123456789', 'utf8'));
  assert.equal(crc, 0xcbf43926);
});

test('buildZipArchive produces valid PKZIP headers and decompressible payload', () => {
  const sampleText = 'name: gema_dynamic_island_player\nversion: 1.0.0\n';
  const zip = buildZipArchive([
    { path: 'gema_dynamic_island_player/pubspec.yaml', content: sampleText },
    { path: 'gema_dynamic_island_player/README.md', content: '# Gema Plugin' },
  ]);

  // Verify local header signature PK\x03\x04
  assert.equal(zip.readUInt32LE(0), 0x04034b50);
  // Verify EOCD signature PK\x05\x06 at end
  assert.equal(zip.readUInt32LE(zip.length - 22), 0x06054b50);
  // Verify entry count in EOCD
  assert.equal(zip.readUInt16LE(zip.length - 12), 2);

  // Extract first file compressed payload and inflate to confirm lossless integrity
  const nameLen = zip.readUInt16LE(26);
  const compLen = zip.readUInt32LE(18);
  const compressedSlice = zip.subarray(30 + nameLen, 30 + nameLen + compLen);
  const inflated = zlib.inflateRawSync(compressedSlice).toString('utf8');
  assert.equal(inflated, sampleText);
});
