import test from 'node:test';
import assert from 'node:assert/strict';
import { ClientMemoryCache } from './client-cache';

test('ClientMemoryCache stores values and expires after TTL', () => {
  const cache = new ClientMemoryCache(10, 5000);
  cache.set('k1', { title: 'Hati-Hati di Jalan' }, 5000, 1000);

  assert.deepEqual(cache.get('k1', 4000), { title: 'Hati-Hati di Jalan' });
  assert.equal(cache.get('k1', 6001), null);
  assert.equal(cache.size, 0);
});

test('ClientMemoryCache evicts least-recently-used entry at capacity', () => {
  const cache = new ClientMemoryCache(2, 60_000);
  cache.set('a', 1, 60_000, 100);
  cache.set('b', 2, 60_000, 200);

  // Touch 'a' so 'b' becomes least-recently-used
  assert.equal(cache.get('a', 300), 1);

  cache.set('c', 3, 60_000, 400);
  assert.equal(cache.get('b', 500), null);
  assert.equal(cache.get('a', 500), 1);
  assert.equal(cache.get('c', 500), 3);
});
