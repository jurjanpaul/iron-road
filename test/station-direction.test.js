// A station keeps the direction it was built in, whatever track is laid through it later.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack } from '../src/game.js';

const deg = radians => Math.round((radians * 180) / Math.PI);

function newGame() {
  const world = flatWorld(60, 40);
  for (const [name, x, y] of [['Ash', 10, 10], ['Birch', 30, 10], ['Cedar', 10, 30]]) addCity(world, { name, x, y, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  return game;
}

test('a station takes the direction of its track when built', () => {
  const game = newGame();
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(game, 30, 10);
  assert.equal(deg(game.stations[1].angle), 0, 'built on east-west track');
});

test('later track through a station does not turn it', () => {
  const game = newGame();
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(game, 30, 10);
  const [first, second] = game.stations;
  const before = [first.angle, second.angle];
  assert.ok(before.every(Number.isFinite));
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 10, y: 30 }));
  layTrack(game, findBuildPath(game.world, { x: 30, y: 10 }, { x: 30, y: 30 }));
  assert.deepEqual([first.angle, second.angle], before);
});

test('a first station built on bare ground turns once, to its first track, and then stays', () => {
  const game = newGame();
  placeStation(game, 10, 10);
  const [first] = game.stations;
  assert.equal(first.angle, null, 'no track yet: no direction settled');
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 10, y: 30 }));
  assert.equal(deg(first.angle), 90, 'follows the first track: north-south');
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  assert.equal(deg(first.angle), 90, 'and keeps it');
});
