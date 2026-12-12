import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addIndustry, addCity } from '../src/world.js';
import { createGame, placeStation } from '../src/game.js';
import { pickAt } from '../src/pick.js';

// A click selects what is on the clicked square, and nothing else.
function scene() {
  const world = flatWorld(30, 30);
  addCity(world, { name: 'Town', x: 14, y: 12, size: 2 });
  const mill = addIndustry(world, 'steelmill', 11, 10); // right next to the station
  const game = createGame({ world });
  const station = placeStation(game, 10, 10).station;
  return { game, station, mill };
}
const noTrain = () => null;

test('the station square selects the station', () => {
  const { game, station } = scene();
  assert.deepEqual(pickAt(game, 10, 10, noTrain), { kind: 'station', id: station.id });
});

test('an industry square selects the industry, even right beside a station', () => {
  const { game, mill } = scene();
  assert.deepEqual(pickAt(game, 11, 10, noTrain), { kind: 'industry', id: mill.id });
});

test('neighbouring squares are just themselves: no snapping', () => {
  const { game } = scene();
  for (const [x, y] of [[10, 11], [9, 11], [9, 9], [9, 10], [11, 9]])
    assert.deepEqual(pickAt(game, x, y, noTrain), { kind: 'tile', x, y }, `${x},${y}`);
});

test('a train is selected only on the square its engine is on, never over a station', () => {
  const { game, station } = scene();
  const engineAt = (x, y) => (x === 12 && y === 14 ? 3 : null);
  assert.deepEqual(pickAt(game, 12, 14, engineAt), { kind: 'train', id: 3 });
  assert.deepEqual(pickAt(game, 12, 15, engineAt), { kind: 'tile', x: 12, y: 15 });
  assert.deepEqual(pickAt(game, 10, 10, () => 3), { kind: 'station', id: station.id });
});
