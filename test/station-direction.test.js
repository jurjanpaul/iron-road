// A station keeps the direction it was built in, whatever track is laid through it later.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack } from '../src/game.js';

const deg = a => Math.round((a * 180) / Math.PI);

function game() {
  const w = flatWorld(60, 40);
  for (const [name, x, y] of [['Ash', 10, 10], ['Birch', 30, 10], ['Cedar', 10, 30]]) addCity(w, { name, x, y, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  return g;
}

test('a station takes the direction of its track when built', () => {
  const g = game();
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(g, 30, 10);
  assert.equal(deg(g.stations[1].angle), 0, 'built on east-west track');
});

test('later track through a station does not turn it', () => {
  const g = game();
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(g, 30, 10);
  const [A, B] = g.stations;
  const before = [A.angle, B.angle];
  assert.ok(before.every(Number.isFinite));
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 10, y: 30 }));
  layTrack(g, findBuildPath(g.world, { x: 30, y: 10 }, { x: 30, y: 30 }));
  assert.deepEqual([A.angle, B.angle], before);
});

test('a first station built on bare ground turns once, to its first track, and then stays', () => {
  const g = game();
  placeStation(g, 10, 10);
  const [A] = g.stations;
  assert.equal(A.angle, null, 'no track yet: no direction settled');
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 10, y: 30 }));
  assert.equal(deg(A.angle), 90, 'follows the first track: north-south');
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  assert.equal(deg(A.angle), 90, 'and keeps it');
});
