// Priority shipments, as in the original: now and then a shipment waits at one of your stations, to be rushed to
// another. Any train of yours with a car for that cargo that calls there picks it up (every one, not just the first),
// and leaves it at each station it calls at on the way ("stocks" it), where other such trains pick it up too. The
// first train to bring it to the destination is paid the fee of that moment, as other income. The fee falls month by
// month; at 10,000 the shipment is cancelled. The fee is by the square (2,000 a square, between 20,000 and 100,000):
// worth a train out of its way, not a fortune.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, advance, availableLocos } from '../src/game.js';
import { offerPriority, priorityFee, PRIORITY_MIN_FEE, PRIORITY_DECLINE, MIN_START_FEE, MAX_START_FEE } from '../src/priority.js';
import { runWhile, runFor } from './run.js';

// three stations of yours on a line: 0 at the west end, 1 in the middle, 2 at the east end
function line() {
  const game = createGame({ world: flatWorld(70, 12) });
  placeStation(game, 3, 5);
  layTrack(game, findBuildPath(game.world, { x: 3, y: 5 }, { x: 64, y: 5 }));
  placeStation(game, 33, 5);
  placeStation(game, 64, 5);
  game.cash = 5e6;
  return game;
}
const loco = game => availableLocos(game)[0].id;

test('a shipment offered: in the news, with its cargo, where it waits, where it goes and its fee', () => {
  const game = line();
  const priority = offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  assert.deepEqual([priority.cargo, priority.from, priority.to], ['mail', 0, 2]);
  assert.ok(priority.fee >= MIN_START_FEE && priority.fee <= MAX_START_FEE, `fee ${priority.fee}`);
  assert.deepEqual(priority.stocked, [0], 'waiting where it starts');
  const item = game.news.at(-1);
  assert.equal(item.kind, 'priority');
  assert.match(item.headline, /Priority shipment/);
  assert.match(item.body, new RegExp(`${game.stations[0].name}.*${game.stations[2].name}`));
});

test('the further it goes, the bigger the fee', () => {
  const game = line();
  const near = offerPriority(game, { cargo: 'mail', from: 0, to: 1 }).fee;
  game.priority = null;
  const far = offerPriority(game, { cargo: 'mail', from: 0, to: 2 }).fee;
  assert.ok(far > near, `${far} > ${near}`);
});

test('the fee is by the square, the same on every map: 2,000 a square, at least 20,000 and at most 100,000', () => {
  const game = line(); // stations at x = 3, 33 and 64
  assert.deepEqual([MIN_START_FEE, MAX_START_FEE], [20000, 100000]);
  assert.equal(offerPriority(game, { cargo: 'mail', from: 0, to: 1 }).fee, 60000, '30 squares');
  game.priority = null;
  assert.equal(offerPriority(game, { cargo: 'mail', from: 0, to: 2 }).fee, 100000, '61 squares: the most');
  game.priority = null;
  game.stations[1].x = 8; // (5 squares from the first)
  assert.equal(offerPriority(game, { cargo: 'mail', from: 0, to: 1 }).fee, 20000, 'the least');
  game.stations[1].x = 33; game.priority = null;
  // the map's scale (kilometres a square) does not come into it
  for (const region of ['nl', 'us']) { game.world.region = region; assert.equal(offerPriority(game, { cargo: 'mail', from: 0, to: 1 }).fee, 60000, region); game.priority = null; }
});

test('the fee falls every month, and at 10,000 the shipment is cancelled', () => {
  const game = line();
  const priority = offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  const start = priority.fee;
  advance(game, 30);
  assert.equal(Math.round(game.priority.fee), Math.round(start * (1 - PRIORITY_DECLINE)), 'a month on: less');
  assert.equal(PRIORITY_MIN_FEE, 10000);
  game.priority.fee = 10200;
  advance(game, 30);
  assert.equal(game.priority, null, 'cancelled');
  assert.ok(game.news.some(item => /cancelled/.test(item.headline)));
  assert.ok(!game.news.findLast(item => item.kind === 'priority-end').front, 'a cancellation is no front-page news');
});

test('a train with the right car picks it up, stocks the stations on its way, and is paid at the destination', () => {
  const game = line();
  const train = buyTrain(game, loco(game), ['mail'], [0, 1, 2]).train;
  const other = buyTrain(game, loco(game), ['passengers'], [0, 2]).train; // no mail car: no use
  offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  runWhile(game, () => !train.priority && game.priority, 400, 1);
  assert.equal(train.priority, true, 'picked up');
  assert.ok(!other.priority, 'not by a train without the car');
  runWhile(game, () => !game.priority?.stocked.includes(1) && game.priority, 400, 1);
  assert.ok(game.priority.stocked.includes(1), 'left at the station on its way');
  const cash = game.cash, before = game.ledger.other ?? 0;
  let fee = 0;
  for (let day = 0; day < 600 && game.priority; day++) { fee = game.priority.fee; advance(game, 1); }
  assert.equal(game.priority, null, 'delivered');
  assert.equal(game.news.findLast(item => item.kind === 'priority-end').front, true, 'a delivery is front-page news');
  assert.ok(Math.abs(game.ledger.other - before - fee) < fee * 0.06, 'paid the fee, as other income');
  assert.ok(game.cash > cash);
  assert.equal(train.priority, false, 'done');
  assert.ok(game.news.some(item => /delivered/i.test(item.headline)));
});

test('every train with the car picks it up, also from a station it was left at', () => {
  const game = line();
  const first = buyTrain(game, loco(game), ['goods', 'mail'], [0, 1]).train; // to the middle and back
  const second = buyTrain(game, loco(game), ['mail'], [1, 2]).train; // from the middle on
  offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  runWhile(game, () => game.priority, 900, 1);
  assert.equal(game.priority, null, 'delivered by the second, handed on in the middle');
  assert.ok(first.priority === false && second.priority === false);
});

test('offered now and then, between stations of yours', () => {
  const game = line();
  advance(game, 360 * 8);
  const offered = game.news.filter(item => item.kind === 'priority' && /Priority shipment:/.test(item.headline));
  assert.ok(offered.length >= 2 && offered.length <= 16, `${offered.length} in eight years`);
});

test('no shipment without two stations of yours', () => {
  const game = createGame({ world: flatWorld(40, 12) });
  placeStation(game, 3, 5);
  advance(game, 360 * 5);
  assert.equal(game.news.filter(item => item.kind === 'priority').length, 0);
});

test('the fee of the moment, for the panels', () => {
  const game = line();
  assert.equal(priorityFee(game), 0);
  offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  assert.equal(priorityFee(game), Math.round(game.priority.fee));
});

// Wagons per stop: delivered is delivered, even where the train leaves the wagon it came in; and where it leaves the
// wagon on the way, the shipment waits there (stocked) for the next train with such a car.
test('delivered at the destination even if the train leaves the wagon there', () => {
  const game = line();
  buyTrain(game, loco(game), null, [{ station: 0, wagons: ['mail'] }, { station: 2, wagons: ['passengers'] }]);
  offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  const cash = game.cash;
  runWhile(game, () => game.priority, 400, 1);
  assert.equal(game.priority, null, 'delivered');
  assert.ok(game.news.some(item => /delivered/.test(item.headline)));
  assert.ok(game.cash > cash);
});

test('a train that leaves its wagon on the way leaves the shipment there for others', () => {
  const game = line();
  const train = buyTrain(game, loco(game), null, [{ station: 0, wagons: ['mail'] }, { station: 1, wagons: ['passengers'] }, { station: 2 }]).train;
  const priority = offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  runWhile(game, () => !train.priority, 400, 0.25); // (picked up at the first stop)
  assert.ok(train.priority, 'picked up');
  runWhile(game, () => !(train.state === 'loading' && train.stopIdx === 1), 400, 0.25);
  assert.equal(train.priority, false, 'no mail car on from the middle');
  assert.ok(priority.stocked.includes(1), 'it waits in the middle');
});

test('a new train built at the station where it waits picks it up as it first leaves', () => {
  const game = line();
  offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  const train = buyTrain(game, loco(game), ['mail'], [0, 2]).train;
  assert.equal(train.builtAt, 0, '(built where it waits)');
  runWhile(game, () => train.state !== 'moving', 30, 0.25);
  assert.equal(train.state, 'moving', '(left)');
  assert.equal(train.priority, true, 'with the shipment');
});

test('a train standing at the station when the shipment is offered picks it up as it leaves', () => {
  const game = line();
  const train = buyTrain(game, loco(game), ['mail'], [0, 2]).train;
  runFor(game, 10, 0.25); // (off on its way first)
  runWhile(game, () => !(train.state === 'loading' && train.stopIdx === 0 && train.timer > 0.5), 390, 0.25); // (back at the source)
  assert.equal(train.state, 'loading'); assert.equal(train.stopIdx, 0, '(standing at the source)');
  offerPriority(game, { cargo: 'mail', from: 0, to: 2 });
  runWhile(game, () => train.state !== 'moving', 30, 0.25);
  assert.equal(train.priority, true, 'with the shipment');
});
