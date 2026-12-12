// Where a train heads next. A train never reverses on open track: only at a station, one it calls at or passes
// through. Sent to another stop of its route (a refit's `next`), one standing at a station leaves for it; one on its
// way goes there by the fastest way that keeps to that, on from where it is. A route changed under a train on its way
// is taken up the same way. Track torn up under a train (a rate war lost): the train is put at the station of yours
// that was nearest to it by rail before; out of sight there, it sets off from it as a new train would, if its route
// still takes it anywhere, and otherwise stays out of sight until it is given one that does.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity, YOU } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { DIRS, opposite } from '../src/dirs.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, availableLocos, advance, standsAt, stopStation, stopNext, routeOf } from '../src/game.js';
import { addRival } from '../src/rivals.js';
import { runWhile, runFor } from './run.js';
import { tileIndex } from '../src/grid.js';

// your Ash, Birch, Cedar along one line (x 10, 30, 50); a rival's Dale beyond. A train calling at all three.
function stage() {
  const world = flatWorld(90, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50], ['Dale', 75]]) addCity(world, { name, x, y: 10, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 50, y: 10 }));
  placeStation(game, 30, 10); placeStation(game, 50, 10);
  const st = game.stations.filter(station => station.owner === YOU);
  const { train } = buyTrain(game, availableLocos(game)[0].id, ['passengers'], st.map(station => station.id));
  return { game, st, train };
}
const where = train => { const [x0, y0] = train.path[train.seg], [x1, y1] = train.path[train.seg + 1] ?? train.path[train.seg], fraction = train.lengths[train.seg] ? train.segPos / train.lengths[train.seg] : 0; return [x0 + (x1 - x0) * fraction, y0 + (y1 - y0) * fraction]; };
const run = (game, train, until, days = 300) => runWhile(game, () => !until(), days);
const plan = train => train.route.map(stop => ({ station: stop.station, wagons: [...stop.wagons] }));
// where a path turns back on itself: only at a station
function reversals(game, path) {
  const out = [];
  for (let k = 1; k + 1 < path.length; k++) {
    const d1 = DIRS.findIndex(([dx, dy]) => dx === path[k][0] - path[k - 1][0] && dy === path[k][1] - path[k - 1][1]);
    const d2 = DIRS.findIndex(([dx, dy]) => dx === path[k + 1][0] - path[k][0] && dy === path[k + 1][1] - path[k][1]);
    if (d2 === opposite(d1)) out.push(path[k]);
  }
  return out.filter(([x, y]) => game.world.stationAt[tileIndex(game.world, x, y)] < 0);
}

test('on its way from Ash to Birch, sent back to Ash: on to Birch, it turns there, and back, without a jump', () => {
  const { game, st: [ash, birch], train } = stage();
  run(game, train, () => train.state === 'moving' && stopStation(train, train.nextIdx) === birch.id && where(train)[0] > 18);
  const at = where(train);
  assert.ok(refitTrain(game, train, { route: plan(train), next: 0 }).ok);
  assert.equal(stopStation(train, train.nextIdx), ash.id, 'heading for Ash now');
  assert.deepEqual(where(train).map(value => +value.toFixed(6)), at.map(value => +value.toFixed(6)), 'where it was');
  assert.ok(Math.max(...train.path.map(([x]) => x)) === 30, 'as far as Birch, no further');
  assert.deepEqual(reversals(game, train.path), [], 'turning only at a station');
  run(game, train, () => train.state !== 'moving');
  assert.equal(standsAt(game, train).id, ash.id, 'and at Ash');
});

test('on its way to Birch, sent on to Cedar: through Birch without calling', () => {
  const { game, st: [, birch, cedar], train } = stage();
  run(game, train, () => train.state === 'moving' && stopStation(train, train.nextIdx) === birch.id && where(train)[0] > 15);
  const earned = train.revenueTotal;
  assert.ok(refitTrain(game, train, { route: plan(train), next: 2 }).ok);
  assert.equal(stopStation(train, train.nextIdx), cedar.id);
  run(game, train, () => train.state !== 'moving');
  assert.equal(standsAt(game, train).id, cedar.id);
  assert.equal(train.stopIdx, 2, 'its route goes on from Cedar');
  assert.ok(train.revenueTotal >= earned);
});

test('standing at a station, sent to another stop: it leaves for that one', () => {
  const { game, st: [ash, birch], train } = stage();
  run(game, train, () => train.state === 'loading' && standsAt(game, train).id === birch.id);
  assert.ok(refitTrain(game, train, { route: plan(train), next: 0 }).ok);
  assert.equal(stopStation(train, stopNext(train)), ash.id, 'heading for Ash');
  run(game, train, () => train.state === 'moving');
  assert.equal(stopStation(train, train.nextIdx), ash.id);
});

test('a refit without `next` leaves where it is heading alone', () => {
  const { game, st: [, birch], train } = stage();
  run(game, train, () => train.state === 'moving' && stopStation(train, train.nextIdx) === birch.id && where(train)[0] > 15);
  assert.ok(refitTrain(game, train, { route: plan(train) }).ok);
  assert.equal(stopStation(train, train.nextIdx), birch.id);
});

test('a route changed under a train on its way, its stop left out: it never turns on open track', () => {
  const { game, st: [ash, birch, cedar], train } = stage();
  run(game, train, () => train.state === 'moving' && stopStation(train, train.nextIdx) === birch.id && where(train)[0] > 18);
  const at = where(train);
  assert.ok(refitTrain(game, train, { route: [{ station: ash.id, wagons: ['passengers'] }, { station: cedar.id, wagons: ['passengers'] }] }).ok);
  assert.deepEqual(where(train).map(value => +value.toFixed(6)), at.map(value => +value.toFixed(6)), 'no jump');
  assert.deepEqual(reversals(game, train.path), [], 'turning only at a station');
  assert.ok(train.path.some(([x]) => x === 30), 'on through Birch');
});

// the line from Cedar torn up as far as Birch, under a train between them
function tornUnder() {
  const staged = stage(), { game, st: [, , cedar], train } = staged;
  run(game, train, () => train.state === 'moving' && stopStation(train, train.nextIdx) === cedar.id && where(train)[0] > 42);
  const rival = addRival(game, { cash: 5e6 });
  const dale = placeStation(game, 75, 10, rival.id).station;
  game.rateWars.push({ city: 2, stations: [dale.id, cedar.id], owners: [rival.id, YOU], score: [1e6, 0], months: 11 });
  return { ...staged, rival, dale };
}
test('track torn up under a train: put at the station that was nearest by rail, out of sight, and off from there', () => {
  const { game, st: [ash, birch, cedar], train } = tornUnder();
  let seen = null;
  for (let day = 0; day < 32 && !seen; day += 0.05) { advance(game, 0.05); if (cedar.owner !== YOU) seen = { state: train.state, at: standsAt(game, train)?.id, vanished: !!train.vanished }; }
  assert.ok(seen, 'Cedar lost');
  assert.notEqual(seen.state, 'moving', 'not on its way: put at a station');
  assert.equal(seen.at, birch.id, 'Birch: Cedar, nearer before, is gone');
  assert.equal(seen.vanished, true, 'out of sight there');
  assert.deepEqual(routeOf(train), [ash.id, birch.id]);
  run(game, train, () => train.state === 'moving', 30);
  assert.equal(train.state, 'moving', 'off again');
  assert.ok(!train.vanished, 'in sight again');
  assert.deepEqual(reversals(game, train.path), []);
});

test('track torn up under a train whose route then goes nowhere: out of sight until it is given one that does', () => {
  const { game, st: [ash, birch, cedar], train } = tornUnder();
  refitTrain(game, train, { route: [{ station: birch.id, wagons: ['passengers'] }, { station: cedar.id, wagons: ['passengers'] }] });
  run(game, train, () => train.state === 'moving' && where(train)[0] > 42);
  runFor(game, 32);
  assert.notEqual(cedar.owner, YOU);
  assert.equal(routeOf(train).length, 1, 'Birch alone left');
  assert.equal(train.vanished, true);
  runFor(game, 20);
  assert.equal(train.vanished, true, 'still out of sight');
  assert.ok(refitTrain(game, train, { route: [{ station: ash.id, wagons: ['passengers'] }, { station: birch.id, wagons: ['passengers'] }] }).ok);
  run(game, train, () => train.state === 'moving', 30);
  assert.ok(!train.vanished, 'given a route: in sight again, on its way');
});
