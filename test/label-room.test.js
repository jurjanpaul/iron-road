// Names on the map that would run through each other: the first in rank keeps its place, the other sits a line higher
// (close by) or waits for a closer look.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { roomForNames } from '../src/render/label-room.js';

// a name in letters of `size`, its middle at x and its foot at y
const name = (x, y, { size = 20, letters = 8 } = {}) => ({ x, y, size, width: letters * size * 0.55 });

test('names apart all stay in their place', () => assert.deepEqual(roomForNames([name(0, 0), name(200, 0), name(0, 40)]), [0, 0, 0]));
test('a name through one before it has no room', () => assert.deepEqual(roomForNames([name(0, 0), name(30, 5)]), [0, null]));
test('names that only just touch both stay: beside each other, and one above the other', () => {
  assert.deepEqual(roomForNames([name(0, 0), name(80, 8)]), [0, 0]);
  assert.deepEqual(roomForNames([name(0, 0), name(10, 18)]), [0, 0]);
});
test('a name that has gone is in no one’s way', () => assert.deepEqual(roomForNames([name(0, 0), name(60, 0), name(120, 0)]), [0, null, 0]));
test('close by, even names that only just touch are kept apart', () => assert.deepEqual(roomForNames([name(0, 0), name(78, 0)], { stack: true }), [0, 20]));
test('close by, it goes up a line instead, or two', () => {
  assert.deepEqual(roomForNames([name(0, 0), name(30, 0), name(-30, 0)], { stack: true }), [0, 20, 40]);
  assert.deepEqual(roomForNames([name(0, 0), name(200, 0)], { stack: true }), [0, 0]);
});
