// Wagons per stop, as in the original: each stop of a route may name the wagons the train leaves it with (the first
// always does); elsewhere it keeps what it came with. A train owns, of each kind of wagon, as many as the most any of
// its sets has: the number of its wagons is the sum of those. You pay only when that number goes up.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, availableLocos, advance, CAR_PRICE, carTypes, stopStation, planProblem, ownedCars, carsNeeded, simplifyPlan, trainBookValue, routeWithout, leavesWith } from '../src/game.js';
import { MIGRATIONS } from '../src/save.js';
import { runWhile } from './run.js';

// Ash, Birch and Cedar in a row, joined by one line; Ash has the free engine shop
function line() {
  const world = flatWorld(70, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50]]) addCity(world, { name, x, y: 10, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 50, y: 10 }));
  placeStation(game, 30, 10);
  placeStation(game, 50, 10);
  return game;
}
const loco = game => availableLocos(game)[0].id;
const plan = (...stops) => stops.map(([station, wagons = null]) => ({ station, wagons }));
// run until the train has called at (and is loading at) the station
function callAt(game, train, id) {
  for (let day = 0; day < 300; day += 0.05) {
    advance(game, 0.05);
    if (train.state === 'loading' && stopStation(train, train.stopIdx) === id && train.at == null) return;
  }
  assert.fail(`never called at ${id}`);
}
// on its way to a station
function headFor(game, train, id) {
  runWhile(game, () => !(train.state === 'moving' && stopStation(train, train.nextIdx) === id && train.seg >= 2));
  assert.equal(train.state, 'moving');
}

test('the first stop must name its wagons; no set longer than a train pulls', () => {
  const game = line();
  assert.match(planProblem(game, plan([0], [2, ['mail']])), /first stop/);
  assert.equal(planProblem(game, plan([0, []], [2])), null, 'an engine alone is fine');
  assert.match(planProblem(game, plan([0, Array(9).fill('mail')], [2])), /at most/);
  assert.equal(buyTrain(game, loco(game), null, plan([0], [2, ['mail']])).ok, false);
});

test('the wagons a train needs: of each kind the most any set has, added up', () => {
  const game = line(), cash = game.cash;
  const { train, ok } = buyTrain(game, loco(game), null, plan([0, ['mail', 'mail']], [1, ['coal', 'coal']], [2, ['mail', 'coal']]));
  assert.ok(ok);
  assert.equal(ownedCars(train), 4, 'two mail and two coal, not the longest set (2)');
  assert.equal(cash - game.cash, train.loco.price + 4 * CAR_PRICE, 'all paid for');
  assert.equal(carsNeeded(plan([0, ['mail', 'coal', 'coal']], [1, ['coal', 'coal', 'coal', 'mail', 'mail']])), 5, 'three coal, two mail');
  assert.equal(carsNeeded(plan([0, []], [1])), 0, 'an engine alone');
});

test('a new train is paid for with what its sets need, and leaves its first stop with that stop\'s wagons', () => {
  const game = line(), cash = game.cash;
  const { train, ok } = buyTrain(game, loco(game), null, plan([0, ['mail']], [1, ['mail', 'coal', 'coal']], [2]));
  assert.ok(ok);
  assert.equal(cash - game.cash, train.loco.price + 3 * CAR_PRICE);
  assert.deepEqual(carTypes(train), ['mail']);
  assert.equal(ownedCars(train), 3);
  assert.equal(trainBookValue(train), train.loco.price + 3 * CAR_PRICE);
});

test('it changes wagons where a stop says so, after delivering there; a stop that names none keeps them', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), null, plan([0, ['mail']], [1, ['mail', 'passengers']], [2]));
  headFor(game, train, 1);
  train.wagons[0].load = { type: 'mail', from: 0, loadedDay: game.day };
  const delivered = train.delivered;
  callAt(game, train, 1);
  assert.equal(train.delivered - delivered, 1, 'the mail delivered first');
  assert.deepEqual(carTypes(train), ['mail', 'passengers'], 'its Birch wagons');
  callAt(game, train, 2);
  assert.deepEqual(carTypes(train), ['mail', 'passengers'], 'Cedar names none: the same wagons');
  callAt(game, train, 0);
  assert.deepEqual(carTypes(train), ['mail'], 'back at Ash: its Ash wagons');
});

test('a loaded wagon of a kind it keeps stays aboard when it changes; the others go back on the platform', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), null, plan([0, ['mail', 'goods']], [1, ['mail']], [2]));
  headFor(game, train, 1);
  train.wagons[0].load = { type: 'mail', from: 2, loadedDay: game.day }; // (for Ash: not unloaded at Birch)
  train.wagons[1].load = { type: 'goods', from: 0, loadedDay: game.day };
  game.stations[1].demand.delete('goods'); game.stations[1].demand.delete('mail');
  const goods = game.stations[1].waiting.goods ?? 0;
  callAt(game, train, 1);
  assert.deepEqual(train.wagons.map(wagon => wagon.load?.type ?? null), ['mail']);
  assert.ok((game.stations[1].waiting.goods ?? 0) >= Math.min(goods + 1, 1), 'the goods left at Birch');
});

test('a refit pays only for wagons beyond what the train owns', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), null, plan([0, ['mail', 'mail']], [2]));
  let cash = game.cash;
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail']], [2, ['mail', 'mail']]) }).ok);
  assert.equal(game.cash, cash, 'two mail at most: no more than it owns');
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail', 'mail']], [2, ['coal', 'coal']]) }).ok);
  assert.equal(cash - game.cash, 2 * CAR_PRICE, 'two coal besides its two mail: two more');
  assert.equal(ownedCars(train), 4);
  cash = game.cash;
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail', 'mail']], [2, ['coal', 'coal', 'coal']]) }).ok);
  assert.equal(cash - game.cash, CAR_PRICE, 'a third coal: one more');
  cash = game.cash;
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail']], [2]) }).ok);
  assert.equal(game.cash, cash, 'fewer costs nothing');
  game.cash = 0;
  const owned = ownedCars(train);
  assert.match(refitTrain(game, train, { route: plan([0, ['mail', 'mail', 'mail']], [2]) }).error, /cash/i);
  assert.equal(ownedCars(train), owned, 'without the cash: nothing changed');
});

test('a refit on the way: the train changes at the stop that names the new wagons, not before', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), null, plan([0, ['mail']], [1], [2]));
  headFor(game, train, 1);
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail']], [1], [2, ['coal']]) }).ok);
  assert.deepEqual(carTypes(train), ['mail'], 'on its way: as it was');
  callAt(game, train, 1);
  assert.deepEqual(carTypes(train), ['mail'], 'Birch names none');
  callAt(game, train, 2);
  assert.deepEqual(carTypes(train), ['coal'], 'at Cedar');
});

test('a station lost: the stop\'s wagons go to the next stop; the first still names wagons', () => {
  const route = routeWithout(plan([5, ['mail']], [6, ['coal']], [7]), 6);
  assert.deepEqual(route, plan([5, ['mail']], [7, ['coal']]));
  const first = routeWithout(plan([5, ['mail']], [6], [7, ['coal']]), 5);
  assert.deepEqual(first, plan([6, ['mail']], [7, ['coal']]));
  assert.deepEqual(leavesWith(first, 1), ['coal']);
});

test('saves before wagons per stop: the first stop names the wagons the train has (or was to have)', () => {
  const state = { trains: [
    { id: 0, state: 'loading', stopIdx: 1, wagons: [{ type: 'mail', load: null }], route: [{ station: 3 }, { station: 4 }] },
    { id: 1, state: 'moving', stopIdx: 0, nextIdx: 1, wagons: [{ type: 'mail', load: null }], newCars: ['coal', 'coal'], route: [{ station: 3 }, { station: 4 }, { station: 5 }] },
  ] };
  const [first, second] = MIGRATIONS[11](state).trains;
  assert.deepEqual(first.route, plan([3, ['mail']], [4]));
  assert.deepEqual(second.route, plan([3, ['coal', 'coal']], [4, ['coal', 'coal']], [5]), 'the new wagons at its next stop, and on');
  assert.ok(!('newCars' in second));
});

// No more "same wagons as it came": every stop names its wagons. A stop given without them gets those of the stop
// before it (what the train had there anyway); an old save's "same" stops likewise.
test('every stop of a bought or refitted train names its wagons: those of the stop before, if not given', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), ['mail'], [0, 1, 2]);
  assert.deepEqual(train.route.map(stop => stop.wagons), [['mail'], ['mail'], ['mail']]);
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail']], [1, ['coal']], [2]) }).ok);
  assert.deepEqual(train.route.map(stop => stop.wagons), [['mail'], ['coal'], ['coal']]);
  assert.notEqual(train.route[1].wagons, train.route[2].wagons, 'copies, not shared');
});

test('saves with "same" stops (format 12): each gets the wagons of the stop before it', () => {
  const state = { trains: [{ id: 0, wagons: [], route: plan([3, ['mail']], [4], [5, ['coal']], [6]) }] };
  assert.deepEqual(MIGRATIONS[12](state).trains[0].route, plan([3, ['mail']], [4, ['mail']], [5, ['coal']], [6, ['coal']]));
});

// A route may name the same station twice in a row (and end where it began) while it is built: on saving, each run of
// one station becomes one stop, with the wagons of the last of the run in the order the train calls (from the last
// stop back to the first: the first's).
test('a plan simplified: repeats in a row become one stop, the last one’s wagons kept; the end matching the start too', () => {
  const stop = (station, wagons) => ({ station, wagons });
  assert.deepEqual(simplifyPlan([stop(0, ['mail']), stop(0, ['coal']), stop(1, ['mail'])]), [stop(0, ['coal']), stop(1, ['mail'])]);
  assert.deepEqual(simplifyPlan([stop(0, ['mail']), stop(1, []), stop(1, ['coal']), stop(1, ['grain']), stop(2, [])]), [stop(0, ['mail']), stop(1, ['grain']), stop(2, [])]);
  assert.deepEqual(simplifyPlan([stop(0, ['mail']), stop(1, []), stop(0, ['coal'])]), [stop(0, ['mail']), stop(1, [])], 'the end matching the start: the start’s');
  assert.deepEqual(simplifyPlan([stop(0, ['a']), stop(0, ['b']), stop(1, []), stop(0, ['c']), stop(0, ['d'])]), [stop(0, ['b']), stop(1, [])], 'both at once');
  assert.deepEqual(simplifyPlan([stop(0, ['a']), stop(0, ['b'])]), [stop(0, ['b'])], 'one station: one stop (too few to run)');
  assert.deepEqual(simplifyPlan([stop(0, ['a']), stop(1, []), stop(2, [])]), [stop(0, ['a']), stop(1, []), stop(2, [])], 'nothing to do');
});

test('a train bought or refitted with repeats in its route: saved simplified', () => {
  const game = line();
  const { train, ok } = buyTrain(game, loco(game), null, plan([0, ['mail']], [0, ['mail', 'mail']], [2, ['coal']], [0, ['grain']]));
  assert.ok(ok);
  assert.deepEqual(train.route.map(stop => [stop.station, stop.wagons]), [[0, ['mail', 'mail']], [2, ['coal']]]);
  assert.equal(ownedCars(train), 3, 'paid for what the simplified route needs');
  assert.ok(refitTrain(game, train, { route: plan([0, ['mail']], [2, []], [2, ['mail']], [1, []]) }).ok);
  assert.deepEqual(train.route.map(stop => [stop.station, stop.wagons]), [[0, ['mail']], [2, ['mail']], [1, []]]);
});
