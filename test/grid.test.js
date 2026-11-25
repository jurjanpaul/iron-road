import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, nearest } from '../src/grid.js';

test('distance in squares; the nearest, the first of equally near ones', () => {
  assert.equal(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  const a = { x: 1, y: 0 }, b = { x: -1, y: 0 }, c = { x: 5, y: 5 };
  assert.equal(nearest([c, a, b], { x: 0, y: 0 }), a);
  assert.equal(nearest([], { x: 0, y: 0 }), undefined);
});
