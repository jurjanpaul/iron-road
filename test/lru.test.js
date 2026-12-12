// The game's own LRU cache, in place of the tiny-lru package that PixiJS uses for text measurements (the build points
// PixiJS at it). PixiJS asks only lru(max) and has, get and set; all of it is synchronous, so no call can interleave
// with another (JavaScript runs one thing at a time, and nothing here waits).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lru } from '../src/lru.js';

test('keeps what was set, and says what it has', () => {
  const cache = lru(3);
  cache.set('a', 1).set('b', 2);
  assert.equal(cache.get('a'), 1); assert.equal(cache.get('b'), 2); assert.equal(cache.get('z'), undefined);
  assert.ok(cache.has('a')); assert.ok(!cache.has('z'));
  cache.set('a', 10);
  assert.equal(cache.get('a'), 10, 'set again: the new value');
  assert.equal(cache.size, 2);
});

test('full: the least recently used goes first; a get or a set counts as use, a has does not', () => {
  const cache = lru(3);
  cache.set('a', 1); cache.set('b', 2); cache.set('c', 3);
  cache.get('a'); // (a used: b is now the oldest)
  cache.has('b'); // (asking does not count)
  cache.set('d', 4);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(key => cache.has(key)), [true, false, true, true]);
  cache.set('c', 30); // (c used)
  cache.set('e', 5);
  assert.deepEqual(['a', 'c', 'd', 'e'].map(key => cache.has(key)), [false, true, true, true]);
  assert.equal(cache.size, 3);
});

test('a value that is undefined or null is kept as such, and has says so', () => {
  const cache = lru(2);
  cache.set('u', undefined); cache.set('n', null);
  assert.ok(cache.has('u')); assert.equal(cache.get('n'), null);
});

test('no limit (0) keeps everything; a negative or non-number limit is refused', () => {
  const cache = lru(0);
  for (let k = 0; k < 5000; k++) cache.set(k, k);
  assert.equal(cache.size, 5000);
  assert.throws(() => lru(-1), TypeError); assert.throws(() => lru('many'), TypeError);
});

test('clear and delete', () => {
  const cache = lru(3);
  cache.set('a', 1); cache.set('b', 2);
  cache.delete('a');
  assert.ok(!cache.has('a')); assert.equal(cache.size, 1);
  cache.clear();
  assert.equal(cache.size, 0);
});

test('the built game carries no tiny-lru (nor its licence notice)', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  assert.ok(!/tiny-lru/.test(html));
});
