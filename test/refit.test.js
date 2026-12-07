// A refit of a train in service, as in the original: a new engine goes on at once; new wagons at the stop that names
// them (after it has delivered there); a new route takes over from where the train is, never by moving it. A rename
// alone changes nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, replaceEngine, availableLocos, advance, CAR_PRICE, carTypes, routeOf, stopStation } from '../src/game.js';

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
// a train from Ash to Cedar, on its way, a few squares past Ash (towards Birch)
function onItsWay(g, cars = ['mail', 'passengers']) {
  const { train } = buyTrain(g, loco(g), cars, [0, 2]);
  for (let d = 0; d < 200 && !(train.state === 'moving' && stopStation(train, train.nextIdx) === 2 && train.seg >= 4); d += 0.05) advance(g, 0.05);
  assert.equal(train.state, 'moving');
  return train;
}
const where = t => { const [x0, y0] = t.path[t.seg], [x1, y1] = t.path[t.seg + 1], f = t.lengths[t.seg] ? t.segPos / t.lengths[t.seg] : 0; return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]; };
const near = (a, b, d = 1) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= d;

test('a rename alone leaves the train where it is, on its way, with its cargo', () => {
  const g = line(), t = onItsWay(g);
  t.wagons[0].load = { type: 'mail', from: 0, loadedDay: g.day };
  const at = where(t), path = t.path, cash = g.cash;
  assert.ok(refitTrain(g, t, { cars: carTypes(t), stops: routeOf(t) }).ok);
  assert.equal(t.state, 'moving'); assert.equal(t.path, path); assert.deepEqual(where(t), at);
  assert.equal(t.wagons[0].load.type, 'mail'); assert.equal(g.cash, cash);
});

test('a new engine goes on at once; the train stays on its way with its cargo', () => {
  const g = line(), t = onItsWay(g);
  t.wagons[0].load = { type: 'mail', from: 0, loadedDay: g.day };
  const at = where(t);
  assert.ok(replaceEngine(g, t, loco(g)).ok);
  assert.ok(refitTrain(g, t, { cars: carTypes(t), stops: routeOf(t) }).ok);
  assert.equal(t.state, 'moving'); assert.deepEqual(where(t), at); assert.equal(t.wagons[0].load.type, 'mail');
});

test('new wagons for the stop it heads for: paid for now, put on there after it has delivered', () => {
  const g = line(), t = onItsWay(g);
  t.wagons[0].load = { type: 'mail', from: 0, loadedDay: g.day }; t.wagons[1].load = { type: 'passengers', from: 0, loadedDay: g.day };
  const cash = g.cash, at = where(t);
  assert.ok(refitTrain(g, t, { route: [{ station: 0, wagons: ['mail', 'passengers'] }, { station: 2, wagons: ['passengers', 'coal', 'coal'] }] }).ok);
  assert.equal(cash - g.cash, 2 * CAR_PRICE, 'two coal besides its mail and passengers: two more, paid for now');
  assert.deepEqual(carTypes(t), ['mail', 'passengers'], 'still its old wagons on the way');
  assert.deepEqual(where(t), at);
  const delivered = t.delivered;
  for (let d = 0; d < 200 && t.state === 'moving'; d += 0.05) advance(g, 0.05);
  assert.equal(stopStation(t, t.stopIdx), 2, 'at Cedar');
  assert.equal(t.delivered - delivered, 2, 'the mail too was delivered, from the wagon that goes');
  assert.deepEqual(carTypes(t), ['passengers', 'coal', 'coal'], 'the new wagons on');
});

test('new wagons for a train at a station: on at once; loads in wagons it keeps stay, the others go back on the platform', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), ['mail', 'passengers'], [0, 2]);
  assert.equal(t.state, 'loading');
  t.wagons[0].load = { type: 'mail', from: 0, loadedDay: g.day }; t.wagons[1].load = { type: 'passengers', from: 0, loadedDay: g.day };
  const ash = g.stations[0], mail = ash.waiting.mail ?? 0;
  assert.ok(refitTrain(g, t, { cars: ['passengers', 'passengers'], stops: routeOf(t) }).ok);
  assert.deepEqual(carTypes(t), ['passengers', 'passengers']);
  assert.deepEqual(t.wagons.map(w => w.load?.type ?? null), ['passengers', null], 'the passengers stay aboard');
  assert.equal(ash.waiting.mail, Math.min(mail + 1, Infinity), 'the mail goes back on the platform');
  assert.equal(t.state, 'loading');
});

test('a new route that still has the stop it is heading for: it carries on there, and on along the new route', () => {
  const g = line(), t = onItsWay(g);
  const at = where(t), path = t.path;
  assert.ok(refitTrain(g, t, { cars: carTypes(t), stops: [1, 2] }).ok);
  assert.equal(t.state, 'moving'); assert.equal(t.path, path); assert.deepEqual(where(t), at);
  assert.equal(stopStation(t, t.nextIdx), 2, 'still heading for Cedar');
});

test('a new route without the stop it is heading for: on for the stop of the new one it reaches soonest, never turning on open track', () => {
  const g = line(), t = onItsWay(g);
  const at = where(t);
  assert.ok(refitTrain(g, t, { cars: carTypes(t), stops: [1, 0] }).ok);
  assert.equal(t.state, 'moving');
  assert.ok(near(where(t), at), `no jump: from ${at} to ${where(t)}`);
  assert.equal(stopStation(t, t.nextIdx), 1, 'for Birch, ahead (Ash, behind it, is nearer as the crow flies, but it would have to turn)');
  for (let d = 0; d < 200 && t.state === 'moving'; d += 0.05) advance(g, 0.05);
  assert.equal(stopStation(t, t.stopIdx), 1, 'at Birch');
});

test('a new route without the station it is at: it leaves from there for the nearest stop of the new one', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), ['mail'], [0, 2]);
  assert.equal(t.state, 'loading');
  assert.ok(refitTrain(g, t, { cars: carTypes(t), stops: [2, 1] }).ok);
  assert.equal(t.state, 'loading', 'still at Ash');
  for (let d = 0; d < 30 && t.state !== 'moving'; d += 0.05) advance(g, 0.05);
  assert.equal(t.state, 'moving');
  assert.ok(near(where(t), [10, 10], 2), 'leaving from Ash');
  assert.equal(stopStation(t, t.nextIdx), 1, 'for Birch, the nearer');
});

test('a new route while just leaving a stop of it: it turns there and calls at once (no way of a single square)', () => {
  const g = line();
  const { train: t } = buyTrain(g, loco(g), ['mail'], [0, 2]);
  for (let d = 0; d < 30 && !(t.state === 'moving' && t.seg === 0); d += 0.01) advance(g, 0.01);
  assert.equal(t.state, 'moving'); assert.equal(t.seg, 0, 'just out of Ash');
  assert.ok(refitTrain(g, t, { cars: carTypes(t), stops: [1, 0] }).ok);
  for (let d = 0; d < 5; d += 0.05) advance(g, 0.05); // (it used to stop the game here)
  assert.ok(['loading', 'moving'].includes(t.state));
});

test('where a train is in its route: the stop it is at or last left, and the one it heads for next', async () => {
  const { stopNow, stopNext } = await import('../src/game.js');
  const g = line();
  const { train: t } = buyTrain(g, loco(g), ['mail'], [0, 1, 2]);
  assert.deepEqual([t.state, stopNow(t), stopNext(t)], ['loading', 0, 1], 'at Ash, for Birch next');
  for (let d = 0; d < 30 && t.state !== 'moving'; d += 0.05) advance(g, 0.05);
  assert.deepEqual([stopNow(t), stopNext(t)], [0, 1], 'left Ash, for Birch');
  const h = buyTrain(g, loco(g), ['mail'], [0, 2]).train; // (standing at Ash, given a route without it)
  refitTrain(g, h, { cars: carTypes(h), stops: [1, 2] });
  assert.deepEqual([stopNow(h), stopNext(h)], [-1, null], 'off its route: no stop now, the nearest next');
});
