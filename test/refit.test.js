// A refit of a train in service, as in the original: a new engine goes on at once; new wagons at the stop that names
// them (after it has delivered there); a new route takes over from where the train is, never by moving it. A rename
// alone changes nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, replaceEngine, availableLocos, CAR_PRICE, carTypes, routeOf, stopStation } from '../src/game.js';
import { runWhile, runFor } from './run.js';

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
// a train from Ash to Cedar, on its way, a few squares past Ash (towards Birch)
function onItsWay(game, cars = ['mail', 'passengers']) {
  const { train } = buyTrain(game, loco(game), cars, [0, 2]);
  runWhile(game, () => !(train.state === 'moving' && stopStation(train, train.nextIdx) === 2 && train.seg >= 4), 200);
  assert.equal(train.state, 'moving');
  return train;
}
const where = train => { const [x0, y0] = train.path[train.seg], [x1, y1] = train.path[train.seg + 1], fraction = train.lengths[train.seg] ? train.segPos / train.lengths[train.seg] : 0; return [x0 + (x1 - x0) * fraction, y0 + (y1 - y0) * fraction]; };
const near = (from, to, within = 1) => Math.hypot(from[0] - to[0], from[1] - to[1]) <= within;

test('a rename alone leaves the train where it is, on its way, with its cargo', () => {
  const game = line(), train = onItsWay(game);
  train.wagons[0].load = { type: 'mail', from: 0, loadedDay: game.day };
  const at = where(train), path = train.path, cash = game.cash;
  assert.ok(refitTrain(game, train, { cars: carTypes(train), stops: routeOf(train) }).ok);
  assert.equal(train.state, 'moving'); assert.equal(train.path, path); assert.deepEqual(where(train), at);
  assert.equal(train.wagons[0].load.type, 'mail'); assert.equal(game.cash, cash);
});

test('a new engine goes on at once; the train stays on its way with its cargo', () => {
  const game = line(), train = onItsWay(game);
  train.wagons[0].load = { type: 'mail', from: 0, loadedDay: game.day };
  const at = where(train);
  assert.ok(replaceEngine(game, train, loco(game)).ok);
  assert.ok(refitTrain(game, train, { cars: carTypes(train), stops: routeOf(train) }).ok);
  assert.equal(train.state, 'moving'); assert.deepEqual(where(train), at); assert.equal(train.wagons[0].load.type, 'mail');
});

test('new wagons for the stop it heads for: paid for now, put on there after it has delivered', () => {
  const game = line(), train = onItsWay(game);
  train.wagons[0].load = { type: 'mail', from: 0, loadedDay: game.day }; train.wagons[1].load = { type: 'passengers', from: 0, loadedDay: game.day };
  const cash = game.cash, at = where(train);
  assert.ok(refitTrain(game, train, { route: [{ station: 0, wagons: ['mail', 'passengers'] }, { station: 2, wagons: ['passengers', 'coal', 'coal'] }] }).ok);
  assert.equal(cash - game.cash, 2 * CAR_PRICE, 'two coal besides its mail and passengers: two more, paid for now');
  assert.deepEqual(carTypes(train), ['mail', 'passengers'], 'still its old wagons on the way');
  assert.deepEqual(where(train), at);
  const delivered = train.delivered;
  runWhile(game, () => train.state === 'moving', 200);
  assert.equal(stopStation(train, train.stopIdx), 2, 'at Cedar');
  assert.equal(train.delivered - delivered, 2, 'the mail too was delivered, from the wagon that goes');
  assert.deepEqual(carTypes(train), ['passengers', 'coal', 'coal'], 'the new wagons on');
});

test('new wagons for a train at a station: on at once; loads in wagons it keeps stay, the others go back on the platform', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), ['mail', 'passengers'], [0, 2]);
  assert.equal(train.state, 'loading');
  train.wagons[0].load = { type: 'mail', from: 0, loadedDay: game.day }; train.wagons[1].load = { type: 'passengers', from: 0, loadedDay: game.day };
  const ash = game.stations[0], mail = ash.waiting.mail ?? 0;
  assert.ok(refitTrain(game, train, { cars: ['passengers', 'passengers'], stops: routeOf(train) }).ok);
  assert.deepEqual(carTypes(train), ['passengers', 'passengers']);
  assert.deepEqual(train.wagons.map(wagon => wagon.load?.type ?? null), ['passengers', null], 'the passengers stay aboard');
  assert.equal(ash.waiting.mail, Math.min(mail + 1, Infinity), 'the mail goes back on the platform');
  assert.equal(train.state, 'loading');
});

test('a new route that still has the stop it is heading for: it carries on there, and on along the new route', () => {
  const game = line(), train = onItsWay(game);
  const at = where(train), path = train.path;
  assert.ok(refitTrain(game, train, { cars: carTypes(train), stops: [1, 2] }).ok);
  assert.equal(train.state, 'moving'); assert.equal(train.path, path); assert.deepEqual(where(train), at);
  assert.equal(stopStation(train, train.nextIdx), 2, 'still heading for Cedar');
});

test('a new route without the stop it is heading for: on for the stop of the new one it reaches soonest, never turning on open track', () => {
  const game = line(), train = onItsWay(game);
  const at = where(train);
  assert.ok(refitTrain(game, train, { cars: carTypes(train), stops: [1, 0] }).ok);
  assert.equal(train.state, 'moving');
  assert.ok(near(where(train), at), `no jump: from ${at} to ${where(train)}`);
  assert.equal(stopStation(train, train.nextIdx), 1, 'for Birch, ahead (Ash, behind it, is nearer as the crow flies, but it would have to turn)');
  runWhile(game, () => train.state === 'moving', 200);
  assert.equal(stopStation(train, train.stopIdx), 1, 'at Birch');
});

test('a new route without the station it is at: it leaves from there for the nearest stop of the new one', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), ['mail'], [0, 2]);
  assert.equal(train.state, 'loading');
  assert.ok(refitTrain(game, train, { cars: carTypes(train), stops: [2, 1] }).ok);
  assert.equal(train.state, 'loading', 'still at Ash');
  runWhile(game, () => train.state !== 'moving', 30);
  assert.equal(train.state, 'moving');
  assert.ok(near(where(train), [10, 10], 2), 'leaving from Ash');
  assert.equal(stopStation(train, train.nextIdx), 1, 'for Birch, the nearer');
});

test('a new route while just leaving a stop of it: it turns there and calls at once (no way of a single square)', () => {
  const game = line();
  const { train } = buyTrain(game, loco(game), ['mail'], [0, 2]);
  runWhile(game, () => !(train.state === 'moving' && train.seg === 0), 30, 0.01);
  assert.equal(train.state, 'moving'); assert.equal(train.seg, 0, 'just out of Ash');
  assert.ok(refitTrain(game, train, { cars: carTypes(train), stops: [1, 0] }).ok);
  runFor(game, 5); // (it used to stop the game here)
  assert.ok(['loading', 'moving'].includes(train.state));
});

test('where a train is in its route: the stop it is at or last left, and the one it heads for next', async () => {
  const { stopNow, stopNext } = await import('../src/game.js');
  const game = line();
  const { train } = buyTrain(game, loco(game), ['mail'], [0, 1, 2]);
  assert.deepEqual([train.state, stopNow(train), stopNext(train)], ['loading', 0, 1], 'at Ash, for Birch next');
  runWhile(game, () => train.state !== 'moving', 30);
  assert.deepEqual([stopNow(train), stopNext(train)], [0, 1], 'left Ash, for Birch');
  const other = buyTrain(game, loco(game), ['mail'], [0, 2]).train; // (standing at Ash, given a route without it)
  refitTrain(game, other, { cars: carTypes(other), stops: [1, 2] });
  assert.deepEqual([stopNow(other), stopNext(other)], [-1, null], 'off its route: no stop now, the nearest next');
});
