import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addIndustry, addCity } from '../src/world.js';
import { createGame, placeStation } from '../src/game.js';
import { pickAt } from '../src/pick.js';

// A click selects what is on the clicked square, and nothing else.
function scene() {
  const w = flatWorld(30, 30);
  addCity(w, { name: 'Town', x: 14, y: 12, size: 2 });
  const mill = addIndustry(w, 'steelmill', 11, 10); // right next to the station
  const g = createGame({ world: w });
  const s = placeStation(g, 10, 10).station;
  return { g, s, mill };
}
const noTrain = () => null;

test('the station square selects the station', () => {
  const { g, s } = scene();
  assert.deepEqual(pickAt(g, 10, 10, noTrain), { kind: 'station', id: s.id });
});

test('an industry square selects the industry, even right beside a station', () => {
  const { g, mill } = scene();
  assert.deepEqual(pickAt(g, 11, 10, noTrain), { kind: 'industry', id: mill.id });
});

test('neighbouring squares are just themselves: no snapping', () => {
  const { g } = scene();
  for (const [x, y] of [[10, 11], [9, 11], [9, 9], [9, 10], [11, 9]])
    assert.deepEqual(pickAt(g, x, y, noTrain), { kind: 'tile', x, y }, `${x},${y}`);
});

test('a train is selected only on the square its engine is on, never over a station', () => {
  const { g, s } = scene();
  const engineAt = (x, y) => (x === 12 && y === 14 ? 3 : null);
  assert.deepEqual(pickAt(g, 12, 14, engineAt), { kind: 'train', id: 3 });
  assert.deepEqual(pickAt(g, 12, 15, engineAt), { kind: 'tile', x: 12, y: 15 });
  assert.deepEqual(pickAt(g, 10, 10, () => 3), { kind: 'station', id: s.id });
});
