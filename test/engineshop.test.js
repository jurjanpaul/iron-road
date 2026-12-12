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
  const world = flatWorld(60, 30);
  for (const [name, x, y] of [['Ash', 10, 10], ['Birch', 24, 10], ['Cedar', 38, 10], ['Dale', 30, 24]]) addCity(world, { name, x, y, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 38, y: 10 }));
  placeStation(game, 24, 10);
  placeStation(game, 38, 10);
  const [ash, birch, cedar] = game.stations;
  return { game, ash, birch, cedar };
}
const loco = game => availableLocos(game)[0].id;

test('an Engine Shop is a station improvement; the first station gets one free', () => {
  const { game, ash, birch, cedar } = line();
  assert.ok(IMPROVEMENTS.engineshop);
  assert.deepEqual(ash.improvements, ['engineshop']);
  assert.deepEqual([birch.improvements, cedar.improvements], [[], []]);
  const cash = game.cash;
  assert.ok(buyImprovement(game, birch.id, 'engineshop').ok);
  assert.equal(cash - game.cash, IMPROVEMENTS.engineshop.cost);
  assert.ok(birch.improvements.includes('engineshop'));
});

test("a rival's first station gets one too (so taking it over can bring you a shop)", () => {
  const { game } = line();
  const rival = addRival(game);
  placeStation(game, 30, 24, rival.id);
  assert.deepEqual(game.stations.at(-1).improvements, ['engineshop']);
});

test('a new train is built at the engine shop closest along the track to its first stop (on the flat), and runs there first', () => {
  const { game, ash, birch, cedar } = line();
  const train = buyTrain(game, loco(game), ['passengers'], [cedar.id, birch.id]).train;
  assert.equal(train.builtAt, ash.id, 'the only shop: Ash');
  assert.equal(train.state, 'shop');
  // it leaves the shop for Cedar, the first stop, passing Birch on the way
  const visits = [];
  for (let day = 0; day < 400 && visits.length < 3; day++) { const before = train.stopIdx + ':' + train.state; advance(game, 1); if (train.state === 'loading' && !before.endsWith('loading')) visits.push(game.stations[stopStation(train, train.stopIdx)].name); }
  assert.deepEqual(visits.slice(0, 2), ['Cedar', 'Birch'], 'then its route');
  // with a shop in Birch too, Birch is closer to Cedar
  buyImprovement(game, birch.id, 'engineshop');
  const t2 = buyTrain(game, loco(game), ['passengers'], [cedar.id, ash.id]).train;
  assert.equal(t2.builtAt, birch.id);
});

// Ash (10) — Birch (26) — Cedar (38), each with an engine shop but Birch: Cedar nearer to Birch along the track
// (12 squares to Ash's 16), but over mountains (laid there before them, as it were): Ash's is the quicker
test('a new train is built at the engine shop quickest to reach its first stop along the track, not the nearest', () => {
  const world = flatWorld(60, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 26], ['Cedar', 38]]) addCity(world, { name, x, y: 10, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 38, y: 10 }));
  placeStation(game, 26, 10); placeStation(game, 38, 10);
  const [ash, birch, cedar] = game.stations;
  buyImprovement(game, cedar.id, 'engineshop');
  assert.equal(buyTrain(game, loco(game), ['passengers'], [birch.id, cedar.id]).train.builtAt, cedar.id, 'on the flat: the nearest, Cedar');
  for (let x = 27; x <= 37; x++) world.terrain[tileIndex(world, x, 10)] = T.MOUNTAINS;
  game.trackVersion++;
  assert.equal(buyTrain(game, loco(game), ['passengers'], [birch.id, ash.id]).train.builtAt, ash.id, 'over mountains Cedar is slower to reach: Ash');
});

test('a train whose first stop has a shop starts right there', () => {
  const { game, ash, birch } = line();
  const train = buyTrain(game, loco(game), ['passengers'], [ash.id, birch.id]).train;
  assert.equal(train.builtAt, ash.id);
  assert.equal(train.state, 'loading');
});

test('no train without an engine shop connected to its first stop', () => {
  const { game, birch, cedar } = line();
  // cut the line between Ash (the shop) and Birch
  const { world } = game, i = tileIndex(world, 17, 10);
  for (let dir = 0; dir < 8; dir++) if (world.track[i] & (1 << dir)) world.track[tileIndex(world, 17 + DIRS[dir][0], 10 + DIRS[dir][1])] &= ~(1 << opposite(dir));
  world.track[i] = 0; game.trackVersion++;
  const cash = game.cash;
  const result = buyTrain(game, loco(game), ['passengers'], [birch.id, cedar.id]);
  assert.equal(result.ok, false);
  assert.match(result.error, /engine shop/i);
  assert.equal(game.cash, cash, 'nothing spent');
});
