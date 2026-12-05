// The game's own LRU cache, in place of the tiny-lru package that PixiJS uses for text measurements (the build points
// PixiJS at it). PixiJS asks only lru(max) and has, get and set; all of it is synchronous, so no call can interleave
// with another (JavaScript runs one thing at a time, and nothing here waits).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lru } from '../src/lru.js';

test('keeps what was set, and says what it has', () => {
  const c = lru(3);
  c.set('a', 1).set('b', 2);
  assert.equal(c.get('a'), 1); assert.equal(c.get('b'), 2); assert.equal(c.get('z'), undefined);
  assert.ok(c.has('a')); assert.ok(!c.has('z'));
  c.set('a', 10);
  assert.equal(c.get('a'), 10, 'set again: the new value');
  assert.equal(c.size, 2);
});

test('full: the least recently used goes first; a get or a set counts as use, a has does not', () => {
  const c = lru(3);
  c.set('a', 1); c.set('b', 2); c.set('c', 3);
  c.get('a'); // (a used: b is now the oldest)
  c.has('b'); // (asking does not count)
  c.set('d', 4);
  assert.deepEqual(['a', 'b', 'c', 'd'].map(k => c.has(k)), [true, false, true, true]);
  c.set('c', 30); // (c used)
  c.set('e', 5);
  assert.deepEqual(['a', 'c', 'd', 'e'].map(k => c.has(k)), [false, true, true, true]);
  assert.equal(c.size, 3);
});

test('a value that is undefined or null is kept as such, and has says so', () => {
  const c = lru(2);
  c.set('u', undefined); c.set('n', null);
  assert.ok(c.has('u')); assert.equal(c.get('n'), null);
});

test('no limit (0) keeps everything; a negative or non-number limit is refused', () => {
  const c = lru(0);
  for (let k = 0; k < 5000; k++) c.set(k, k);
  assert.equal(c.size, 5000);
  assert.throws(() => lru(-1), TypeError); assert.throws(() => lru('many'), TypeError);
});

test('clear and delete', () => {
  const c = lru(3);
  c.set('a', 1); c.set('b', 2);
  c.delete('a');
  assert.ok(!c.has('a')); assert.equal(c.size, 1);
  c.clear();
  assert.equal(c.size, 0);
});

test('the built game carries no tiny-lru (nor its licence notice)', () => {
  const html = readFileSync('dist/index.html', 'utf8');
  assert.ok(!/tiny-lru/.test(html));
});
