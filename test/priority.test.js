// Priority shipments, as in the original: now and then a shipment waits at one of your stations, to be rushed to
// another. Any train of yours with a car for that cargo that calls there picks it up (every one, not just the first),
// and leaves it at each station it calls at on the way ("stocks" it), where other such trains pick it up too. The
// first train to bring it to the destination is paid the fee of that moment, as other income. The fee falls month by
// month; at 20,000 the shipment is cancelled.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, advance, availableLocos } from '../src/game.js';
import { offerPriority, priorityFee, PRIORITY_MIN_FEE, PRIORITY_DECLINE, MIN_START_FEE, MAX_START_FEE } from '../src/priority.js';
import { runWhile, runFor } from './run.js';

// three stations of yours on a line: 0 at the west end, 1 in the middle, 2 at the east end
function line() {
  const g = createGame({ world: flatWorld(70, 12) });
  placeStation(g, 3, 5);
  layTrack(g, findBuildPath(g.world, { x: 3, y: 5 }, { x: 64, y: 5 }));
  placeStation(g, 33, 5);
  placeStation(g, 64, 5);
  g.cash = 5e6;
  return g;
}
const loco = g => availableLocos(g)[0].id;

test('a shipment offered: in the news, with its cargo, where it waits, where it goes and its fee', () => {
  const g = line();
  const p = offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  assert.deepEqual([p.cargo, p.from, p.to], ['mail', 0, 2]);
  assert.ok(p.fee >= MIN_START_FEE && p.fee <= MAX_START_FEE, `fee ${p.fee}`);
  assert.deepEqual(p.stocked, [0], 'waiting where it starts');
  const n = g.news.at(-1);
  assert.equal(n.kind, 'priority');
  assert.match(n.headline, /Priority shipment/);
  assert.match(n.body, new RegExp(`${g.stations[0].name}.*${g.stations[2].name}`));
});

test('the further it goes, the bigger the fee', () => {
  const g = line();
  const near = offerPriority(g, { cargo: 'mail', from: 0, to: 1 }).fee;
  g.priority = null;
  const far = offerPriority(g, { cargo: 'mail', from: 0, to: 2 }).fee;
  assert.ok(far > near, `${far} > ${near}`);
});

test('the fee falls every month, and at 20,000 the shipment is cancelled', () => {
  const g = line();
  const p = offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  const start = p.fee;
  advance(g, 30);
  assert.equal(Math.round(g.priority.fee), Math.round(start * (1 - PRIORITY_DECLINE)), 'a month on: less');
  assert.equal(PRIORITY_MIN_FEE, 20000);
  g.priority.fee = 20500;
  advance(g, 30);
  assert.equal(g.priority, null, 'cancelled');
  assert.ok(g.news.some(n => /cancelled/.test(n.headline)));
  assert.ok(!g.news.findLast(n => n.kind === 'priority-end').front, 'a cancellation is no front-page news');
});

test('a train with the right car picks it up, stocks the stations on its way, and is paid at the destination', () => {
  const g = line();
  const t = buyTrain(g, loco(g), ['mail'], [0, 1, 2]).train;
  const other = buyTrain(g, loco(g), ['passengers'], [0, 2]).train; // no mail car: no use
  offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  runWhile(g, () => !t.priority && g.priority, 400, 1);
  assert.equal(t.priority, true, 'picked up');
  assert.ok(!other.priority, 'not by a train without the car');
  runWhile(g, () => !g.priority?.stocked.includes(1) && g.priority, 400, 1);
  assert.ok(g.priority.stocked.includes(1), 'left at the station on its way');
  const cash = g.cash, before = g.ledger.other ?? 0;
  let fee = 0;
  for (let d = 0; d < 600 && g.priority; d++) { fee = g.priority.fee; advance(g, 1); }
  assert.equal(g.priority, null, 'delivered');
  assert.equal(g.news.findLast(n => n.kind === 'priority-end').front, true, 'a delivery is front-page news');
  assert.ok(Math.abs(g.ledger.other - before - fee) < fee * 0.06, 'paid the fee, as other income');
  assert.ok(g.cash > cash);
  assert.equal(t.priority, false, 'done');
  assert.ok(g.news.some(n => /delivered/i.test(n.headline)));
});

test('every train with the car picks it up, also from a station it was left at', () => {
  const g = line();
  const a = buyTrain(g, loco(g), ['goods', 'mail'], [0, 1]).train; // to the middle and back
  const b = buyTrain(g, loco(g), ['mail'], [1, 2]).train; // from the middle on
  offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  runWhile(g, () => g.priority, 900, 1);
  assert.equal(g.priority, null, 'delivered by the second, handed on in the middle');
  assert.ok(a.priority === false && b.priority === false);
});

test('offered now and then, between stations of yours', () => {
  const g = line();
  advance(g, 360 * 8);
  const offered = g.news.filter(n => n.kind === 'priority' && /Priority shipment:/.test(n.headline));
  assert.ok(offered.length >= 2 && offered.length <= 16, `${offered.length} in eight years`);
});

test('no shipment without two stations of yours', () => {
  const g = createGame({ world: flatWorld(40, 12) });
  placeStation(g, 3, 5);
  advance(g, 360 * 5);
  assert.equal(g.news.filter(n => n.kind === 'priority').length, 0);
});

test('the fee of the moment, for the panels', () => {
  const g = line();
  assert.equal(priorityFee(g), 0);
  offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  assert.equal(priorityFee(g), Math.round(g.priority.fee));
});

// Wagons per stop: delivered is delivered, even where the train leaves the wagon it came in; and where it leaves the
// wagon on the way, the shipment waits there (stocked) for the next train with such a car.
test('delivered at the destination even if the train leaves the wagon there', () => {
  const g = line();
  const t = buyTrain(g, loco(g), null, [{ station: 0, wagons: ['mail'] }, { station: 2, wagons: ['passengers'] }]).train;
  offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  const cash = g.cash;
  runWhile(g, () => g.priority, 400, 1);
  assert.equal(g.priority, null, 'delivered');
  assert.ok(g.news.some(n => /delivered/.test(n.headline)));
  assert.ok(g.cash > cash);
});

test('a train that leaves its wagon on the way leaves the shipment there for others', () => {
  const g = line();
  const t = buyTrain(g, loco(g), null, [{ station: 0, wagons: ['mail'] }, { station: 1, wagons: ['passengers'] }, { station: 2 }]).train;
  const p = offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  runWhile(g, () => !t.priority, 400, 0.25); // (picked up at the first stop)
  assert.ok(t.priority, 'picked up');
  runWhile(g, () => !(t.state === 'loading' && t.stopIdx === 1), 400, 0.25);
  assert.equal(t.priority, false, 'no mail car on from the middle');
  assert.ok(p.stocked.includes(1), 'it waits in the middle');
});

test('a new train built at the station where it waits picks it up as it first leaves', () => {
  const g = line();
  offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  const t = buyTrain(g, loco(g), ['mail'], [0, 2]).train;
  assert.equal(t.builtAt, 0, '(built where it waits)');
  runWhile(g, () => t.state !== 'moving', 30, 0.25);
  assert.equal(t.state, 'moving', '(left)');
  assert.equal(t.priority, true, 'with the shipment');
});

test('a train standing at the station when the shipment is offered picks it up as it leaves', () => {
  const g = line();
  const t = buyTrain(g, loco(g), ['mail'], [0, 2]).train;
  runFor(g, 10, 0.25); // (off on its way first)
  runWhile(g, () => !(t.state === 'loading' && t.stopIdx === 0 && t.timer > 0.5), 390, 0.25); // (back at the source)
  assert.equal(t.state, 'loading'); assert.equal(t.stopIdx, 0, '(standing at the source)');
  offerPriority(g, { cargo: 'mail', from: 0, to: 2 });
  runWhile(g, () => t.state !== 'moving', 30, 0.25);
  assert.equal(t.priority, true, 'with the shipment');
});
