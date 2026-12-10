// Engine shops, as in the original: trains are built only there; the first station gets one free.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity, T } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, buyImprovement, advance, availableLocos, IMPROVEMENTS, stopStation } from '../src/game.js';
import { addRival } from '../src/rivals.js';
import { DIRS, opposite } from '../src/dirs.js';
import { tileIndex } from '../src/grid.js';

// A line Ash (10) — Birch (24) — Cedar (38), all on y = 10; and a separate Dale with no track to them.
function line() {
  const w = flatWorld(60, 30);
  for (const [name, x, y] of [['Ash', 10, 10], ['Birch', 24, 10], ['Cedar', 38, 10], ['Dale', 30, 24]]) addCity(w, { name, x, y, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 38, y: 10 }));
  placeStation(g, 24, 10);
  placeStation(g, 38, 10);
  const [A, B, C] = g.stations;
  return { g, A, B, C };
}
const loco = g => availableLocos(g)[0].id;

test('an Engine Shop is a station improvement; the first station gets one free', () => {
  const { g, A, B, C } = line();
  assert.ok(IMPROVEMENTS.engineshop);
  assert.deepEqual(A.improvements, ['engineshop']);
  assert.deepEqual([B.improvements, C.improvements], [[], []]);
  const cash = g.cash;
  assert.ok(buyImprovement(g, B.id, 'engineshop').ok);
  assert.equal(cash - g.cash, IMPROVEMENTS.engineshop.cost);
  assert.ok(B.improvements.includes('engineshop'));
});

test("a rival's first station gets one too (so taking it over can bring you a shop)", () => {
  const { g } = line();
  const r = addRival(g);
  placeStation(g, 30, 24, r.id);
  assert.deepEqual(g.stations.at(-1).improvements, ['engineshop']);
});

test('a new train is built at the engine shop closest along the track to its first stop (on the flat), and runs there first', () => {
  const { g, A, B, C } = line();
  const t = buyTrain(g, loco(g), ['passengers'], [C.id, B.id]).train;
  assert.equal(t.builtAt, A.id, 'the only shop: Ash');
  assert.equal(t.state, 'shop');
  // it leaves the shop for Cedar, the first stop, passing Birch on the way
  const visits = [];
  for (let d = 0; d < 400 && visits.length < 3; d++) { const before = t.stopIdx + ':' + t.state; advance(g, 1); if (t.state === 'loading' && !before.endsWith('loading')) visits.push(g.stations[stopStation(t, t.stopIdx)].name); }
  assert.deepEqual(visits.slice(0, 2), ['Cedar', 'Birch'], 'then its route');
  // with a shop in Birch too, Birch is closer to Cedar
  buyImprovement(g, B.id, 'engineshop');
  const t2 = buyTrain(g, loco(g), ['passengers'], [C.id, A.id]).train;
  assert.equal(t2.builtAt, B.id);
});

// Ash (10) — Birch (26) — Cedar (38), each with an engine shop but Birch: Cedar nearer to Birch along the track
// (12 squares to Ash's 16), but over mountains (laid there before them, as it were): Ash's is the quicker
test('a new train is built at the engine shop quickest to reach its first stop along the track, not the nearest', () => {
  const w = flatWorld(60, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 26], ['Cedar', 38]]) addCity(w, { name, x, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 38, y: 10 }));
  placeStation(g, 26, 10); placeStation(g, 38, 10);
  const [A, B, C] = g.stations;
  buyImprovement(g, C.id, 'engineshop');
  assert.equal(buyTrain(g, loco(g), ['passengers'], [B.id, C.id]).train.builtAt, C.id, 'on the flat: the nearest, Cedar');
  for (let x = 27; x <= 37; x++) w.terrain[tileIndex(w, x, 10)] = T.MOUNTAINS;
  g.trackVersion++;
  assert.equal(buyTrain(g, loco(g), ['passengers'], [B.id, A.id]).train.builtAt, A.id, 'over mountains Cedar is slower to reach: Ash');
});

test('a train whose first stop has a shop starts right there', () => {
  const { g, A, B } = line();
  const t = buyTrain(g, loco(g), ['passengers'], [A.id, B.id]).train;
  assert.equal(t.builtAt, A.id);
  assert.equal(t.state, 'loading');
});

test('no train without an engine shop connected to its first stop', () => {
  const { g, B, C } = line();
  // cut the line between Ash (the shop) and Birch
  const { world } = g, i = tileIndex(world, 17, 10);
  for (let d = 0; d < 8; d++) if (world.track[i] & (1 << d)) world.track[tileIndex(world, 17 + DIRS[d][0], 10 + DIRS[d][1])] &= ~(1 << opposite(d));
  world.track[i] = 0; g.trackVersion++;
  const cash = g.cash;
  const r = buyTrain(g, loco(g), ['passengers'], [B.id, C.id]);
  assert.equal(r.ok, false);
  assert.match(r.error, /engine shop/i);
  assert.equal(g.cash, cash, 'nothing spent');
});
