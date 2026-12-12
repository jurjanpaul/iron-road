import { test } from 'node:test';
import assert from 'node:assert/strict';
import { distance, nearest, tileIndex, tileIndexOf, tileX, tileY, tileXY } from '../src/grid.js';

test('distance in squares; the nearest, the first of equally near ones', () => {
  assert.equal(distance({ x: 0, y: 0 }, { x: 3, y: 4 }), 5);
  const east = { x: 1, y: 0 }, west = { x: -1, y: 0 }, far = { x: 5, y: 5 };
  assert.equal(nearest([far, east, west], { x: 0, y: 0 }), east);
  assert.equal(nearest([], { x: 0, y: 0 }), undefined);
});

test('a square’s index in the world’s arrays, and back', () => {
  const world = { w: 10, h: 4 };
  assert.equal(tileIndex(world, 0, 0), 0);
  assert.equal(tileIndex(world, 3, 2), 23);
  assert.equal(tileIndexOf(world, { x: 3, y: 2, name: 'a station' }), 23);
  assert.deepEqual(tileXY(world, 23), [3, 2]);
  assert.deepEqual([tileX(world, 23), tileY(world, 23)], [3, 2]);
  for (let i = 0; i < 40; i++) assert.equal(tileIndex(world, ...tileXY(world, i)), i);
});
