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
  const w = flatWorld(70, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50]]) addCity(w, { name, x, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 50, y: 10 }));
  placeStation(g, 30, 10);
  placeStation(g, 50, 10);
  return g;
}
const loco = g => availableLocos(g)[0].id;
const plan = (...stops) => stops.map(([station, wagons = null]) => ({ station, wagons }));
// run until the train has called at (and is loading at) the station
function callAt(g, t, id) {
  for (let d = 0; d < 300; d += 0.05) {
    advance(g, 0.05);
    if (t.state === 'loading' && stopStation(t, t.stopIdx) === id && t.at == null) return;
  }
  assert.fail(`never called at ${id}`);
}
// on its way to a station
function headFor(g, t, id) {
  runWhile(g, () => !(t.state === 'moving' && stopStation(t, t.nextIdx) === id && t.seg >= 2));
  assert.equal(t.state, 'moving');
}

test('the first stop must name its wagons; no set longer than a train pulls', () => {
  const g = line();
  assert.match(planProblem(g, plan([0], [2, ['mail']])), /first stop/);
  assert.equal(planProblem(g, plan([0, []], [2])), null, 'an engine alone is fine');
  assert.match(planProblem(g, plan([0, Array(9).fill('mail')], [2])), /at most/);
  assert.equal(buyTrain(g, loco(g), null, plan([0], [2, ['mail']])).ok, false);
});

test('the wagons a train needs: of each kind the most any set has, added up', () => {
  const g = line(), cash = g.cash;
  const { train: t, ok } = buyTrain(g, loco(g), null, plan([0, ['mail', 'mail']], [1, ['coal', 'coal']], [2, ['mail', 'coal']]));
  assert.ok(ok);
  assert.equal(ownedCars(t), 4, 'two mail and two coal, not the longest set (2)');
  assert.equal(cash - g.cash, t.loco.price + 4 * CAR_PRICE, 'all paid for');
  assert.equal(carsNeeded(plan([0, ['mail', 'coal', 'coal']], [1, ['coal', 'coal', 'coal', 'mail', 'mail']])), 5, 'three coal, two mail');
  assert.equal(carsNeeded(plan([0, []], [1])), 0, 'an engine alone');
});

test('a new train is paid for with what its sets need, and leaves its first stop with that stop\'s wagons', () => {
  const g = line(), cash = g.cash;
  const { train: t, ok } = buyTrain(g, loco(g), null, plan([0, ['mail']], [1, ['mail', 'coal', 'coal']], [2]));
  assert.ok(ok);
  assert.equal(cash - g.cash, t.loco.price + 3 * CAR_PRICE);
  assert.deepEqual(carTypes(t), ['mail']);
  assert.equal(ownedCars(t), 3);
  assert.equal(trainBookValue(t), t.loco.price + 3 * CAR_PRICE);
});

test('it changes wagons where a stop says so, after delivering there; a stop that names none keeps them', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), null, plan([0, ['mail']], [1, ['mail', 'passengers']], [2]));
  headFor(g, t, 1);
  t.wagons[0].load = { type: 'mail', from: 0, loadedDay: g.day };
  const delivered = t.delivered;
  callAt(g, t, 1);
  assert.equal(t.delivered - delivered, 1, 'the mail delivered first');
  assert.deepEqual(carTypes(t), ['mail', 'passengers'], 'its Birch wagons');
  callAt(g, t, 2);
  assert.deepEqual(carTypes(t), ['mail', 'passengers'], 'Cedar names none: the same wagons');
  callAt(g, t, 0);
  assert.deepEqual(carTypes(t), ['mail'], 'back at Ash: its Ash wagons');
});

test('a loaded wagon of a kind it keeps stays aboard when it changes; the others go back on the platform', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), null, plan([0, ['mail', 'goods']], [1, ['mail']], [2]));
  headFor(g, t, 1);
  t.wagons[0].load = { type: 'mail', from: 2, loadedDay: g.day }; // (for Ash: not unloaded at Birch)
  t.wagons[1].load = { type: 'goods', from: 0, loadedDay: g.day };
  g.stations[1].demand.delete('goods'); g.stations[1].demand.delete('mail');
  const goods = g.stations[1].waiting.goods ?? 0;
  callAt(g, t, 1);
  assert.deepEqual(t.wagons.map(w => w.load?.type ?? null), ['mail']);
  assert.ok((g.stations[1].waiting.goods ?? 0) >= Math.min(goods + 1, 1), 'the goods left at Birch');
});

test('a refit pays only for wagons beyond what the train owns', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), null, plan([0, ['mail', 'mail']], [2]));
  let cash = g.cash;
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail']], [2, ['mail', 'mail']]) }).ok);
  assert.equal(g.cash, cash, 'two mail at most: no more than it owns');
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail', 'mail']], [2, ['coal', 'coal']]) }).ok);
  assert.equal(cash - g.cash, 2 * CAR_PRICE, 'two coal besides its two mail: two more');
  assert.equal(ownedCars(t), 4);
  cash = g.cash;
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail', 'mail']], [2, ['coal', 'coal', 'coal']]) }).ok);
  assert.equal(cash - g.cash, CAR_PRICE, 'a third coal: one more');
  cash = g.cash;
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail']], [2]) }).ok);
  assert.equal(g.cash, cash, 'fewer costs nothing');
});

test('a refit on the way: the train changes at the stop that names the new wagons, not before', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), null, plan([0, ['mail']], [1], [2]));
  headFor(g, t, 1);
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail']], [1], [2, ['coal']]) }).ok);
  assert.deepEqual(carTypes(t), ['mail'], 'on its way: as it was');
  callAt(g, t, 1);
  assert.deepEqual(carTypes(t), ['mail'], 'Birch names none');
  callAt(g, t, 2);
  assert.deepEqual(carTypes(t), ['coal'], 'at Cedar');
});

test('a refit while it stands at a stop: that stop\'s new wagons go on at once', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), null, plan([0, ['mail', 'passengers']], [2]));
  assert.equal(t.state, 'loading');
  t.wagons[1].load = { type: 'passengers', from: 0, loadedDay: g.day };
  assert.ok(refitTrain(g, t, { route: plan([0, ['passengers', 'coal']], [2]) }).ok);
  assert.deepEqual(carTypes(t), ['passengers', 'coal']);
  assert.equal(t.wagons[0].load?.type, 'passengers', 'the passengers stay aboard');
});

test('a station lost: the stop\'s wagons go to the next stop; the first still names wagons', () => {
  const r = routeWithout(plan([5, ['mail']], [6, ['coal']], [7]), 6);
  assert.deepEqual(r, plan([5, ['mail']], [7, ['coal']]));
  const first = routeWithout(plan([5, ['mail']], [6], [7, ['coal']]), 5);
  assert.deepEqual(first, plan([6, ['mail']], [7, ['coal']]));
  assert.deepEqual(leavesWith(first, 1), ['coal']);
});

test('saves before wagons per stop: the first stop names the wagons the train has (or was to have)', () => {
  const state = { trains: [
    { id: 0, state: 'loading', stopIdx: 1, wagons: [{ type: 'mail', load: null }], route: [{ station: 3 }, { station: 4 }] },
    { id: 1, state: 'moving', stopIdx: 0, nextIdx: 1, wagons: [{ type: 'mail', load: null }], newCars: ['coal', 'coal'], route: [{ station: 3 }, { station: 4 }, { station: 5 }] },
  ] };
  const [a, b] = MIGRATIONS[11](state).trains;
  assert.deepEqual(a.route, plan([3, ['mail']], [4]));
  assert.deepEqual(b.route, plan([3, ['coal', 'coal']], [4, ['coal', 'coal']], [5]), 'the new wagons at its next stop, and on');
  assert.ok(!('newCars' in b));
});

// No more "same wagons as it came": every stop names its wagons. A stop given without them gets those of the stop
// before it (what the train had there anyway); an old save's "same" stops likewise.
test('every stop of a bought or refitted train names its wagons: those of the stop before, if not given', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), ['mail'], [0, 1, 2]);
  assert.deepEqual(t.route.map(s => s.wagons), [['mail'], ['mail'], ['mail']]);
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail']], [1, ['coal']], [2]) }).ok);
  assert.deepEqual(t.route.map(s => s.wagons), [['mail'], ['coal'], ['coal']]);
  assert.notEqual(t.route[1].wagons, t.route[2].wagons, 'copies, not shared');
});

test('saves with "same" stops (format 12): each gets the wagons of the stop before it', () => {
  const state = { trains: [{ id: 0, wagons: [], route: plan([3, ['mail']], [4], [5, ['coal']], [6]) }] };
  assert.deepEqual(MIGRATIONS[12](state).trains[0].route, plan([3, ['mail']], [4, ['mail']], [5, ['coal']], [6, ['coal']]));
});

// A route may name the same station twice in a row (and end where it began) while it is built: on saving, each run of
// one station becomes one stop, with the wagons of the last of the run in the order the train calls (from the last
// stop back to the first: the first's).
test('a plan simplified: repeats in a row become one stop, the last one’s wagons kept; the end matching the start too', () => {
  const s = (station, wagons) => ({ station, wagons });
  assert.deepEqual(simplifyPlan([s(0, ['mail']), s(0, ['coal']), s(1, ['mail'])]), [s(0, ['coal']), s(1, ['mail'])]);
  assert.deepEqual(simplifyPlan([s(0, ['mail']), s(1, []), s(1, ['coal']), s(1, ['grain']), s(2, [])]), [s(0, ['mail']), s(1, ['grain']), s(2, [])]);
  assert.deepEqual(simplifyPlan([s(0, ['mail']), s(1, []), s(0, ['coal'])]), [s(0, ['mail']), s(1, [])], 'the end matching the start: the start’s');
  assert.deepEqual(simplifyPlan([s(0, ['a']), s(0, ['b']), s(1, []), s(0, ['c']), s(0, ['d'])]), [s(0, ['b']), s(1, [])], 'both at once');
  assert.deepEqual(simplifyPlan([s(0, ['a']), s(0, ['b'])]), [s(0, ['b'])], 'one station: one stop (too few to run)');
  assert.deepEqual(simplifyPlan([s(0, ['a']), s(1, []), s(2, [])]), [s(0, ['a']), s(1, []), s(2, [])], 'nothing to do');
});

test('a train bought or refitted with repeats in its route: saved simplified', () => {
  const g = line();
  const { train: t, ok } = buyTrain(g, loco(g), null, plan([0, ['mail']], [0, ['mail', 'mail']], [2, ['coal']], [0, ['grain']]));
  assert.ok(ok);
  assert.deepEqual(t.route.map(s => [s.station, s.wagons]), [[0, ['mail', 'mail']], [2, ['coal']]]);
  assert.equal(ownedCars(t), 3, 'paid for what the simplified route needs');
  assert.ok(refitTrain(g, t, { route: plan([0, ['mail']], [2, []], [2, ['mail']], [1, []]) }).ok);
  assert.deepEqual(t.route.map(s => [s.station, s.wagons]), [[0, ['mail']], [2, ['mail']], [1, []]]);
});
