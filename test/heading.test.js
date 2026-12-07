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

// your Ash, Birch, Cedar along one line (x 10, 30, 50); a rival's Dale beyond. A train calling at all three.
function stage() {
  const w = flatWorld(90, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50], ['Dale', 75]]) addCity(w, { name, x, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 50, y: 10 }));
  placeStation(g, 30, 10); placeStation(g, 50, 10);
  const st = g.stations.filter(s => s.owner === YOU);
  const { train } = buyTrain(g, availableLocos(g)[0].id, ['passengers'], st.map(s => s.id));
  return { g, st, train };
}
const where = t => { const [x0, y0] = t.path[t.seg], [x1, y1] = t.path[t.seg + 1] ?? t.path[t.seg], f = t.lengths[t.seg] ? t.segPos / t.lengths[t.seg] : 0; return [x0 + (x1 - x0) * f, y0 + (y1 - y0) * f]; };
const run = (g, t, until, days = 300) => { for (let d = 0; d < days && !until(); d += 0.05) advance(g, 0.05); };
const plan = t => t.route.map(s => ({ station: s.station, wagons: [...s.wagons] }));
// where a path turns back on itself: only at a station
function reversals(g, path) {
  const out = [];
  for (let k = 1; k + 1 < path.length; k++) {
    const d1 = DIRS.findIndex(([dx, dy]) => dx === path[k][0] - path[k - 1][0] && dy === path[k][1] - path[k - 1][1]);
    const d2 = DIRS.findIndex(([dx, dy]) => dx === path[k + 1][0] - path[k][0] && dy === path[k + 1][1] - path[k][1]);
    if (d2 === opposite(d1)) out.push(path[k]);
  }
  return out.filter(([x, y]) => g.world.stationAt[y * g.world.w + x] < 0);
}

test('on its way from Ash to Birch, sent back to Ash: on to Birch, it turns there, and back, without a jump', () => {
  const { g, st: [ash, birch], train: t } = stage();
  run(g, t, () => t.state === 'moving' && stopStation(t, t.nextIdx) === birch.id && where(t)[0] > 18);
  const at = where(t);
  assert.ok(refitTrain(g, t, { route: plan(t), next: 0 }).ok);
  assert.equal(stopStation(t, t.nextIdx), ash.id, 'heading for Ash now');
  assert.deepEqual(where(t).map(v => +v.toFixed(6)), at.map(v => +v.toFixed(6)), 'where it was');
  assert.ok(Math.max(...t.path.map(([x]) => x)) === 30, 'as far as Birch, no further');
  assert.deepEqual(reversals(g, t.path), [], 'turning only at a station');
  run(g, t, () => t.state !== 'moving');
  assert.equal(standsAt(g, t).id, ash.id, 'and at Ash');
});

test('on its way to Birch, sent on to Cedar: through Birch without calling', () => {
  const { g, st: [, birch, cedar], train: t } = stage();
  run(g, t, () => t.state === 'moving' && stopStation(t, t.nextIdx) === birch.id && where(t)[0] > 15);
  const earned = t.revenueTotal;
  assert.ok(refitTrain(g, t, { route: plan(t), next: 2 }).ok);
  assert.equal(stopStation(t, t.nextIdx), cedar.id);
  run(g, t, () => t.state !== 'moving');
  assert.equal(standsAt(g, t).id, cedar.id);
  assert.equal(t.stopIdx, 2, 'its route goes on from Cedar');
  assert.ok(t.revenueTotal >= earned);
});

test('standing at a station, sent to another stop: it leaves for that one', () => {
  const { g, st: [ash, birch], train: t } = stage();
  run(g, t, () => t.state === 'loading' && standsAt(g, t).id === birch.id);
  assert.ok(refitTrain(g, t, { route: plan(t), next: 0 }).ok);
  assert.equal(stopStation(t, stopNext(t)), ash.id, 'heading for Ash');
  run(g, t, () => t.state === 'moving');
  assert.equal(stopStation(t, t.nextIdx), ash.id);
});

test('a refit without `next` leaves where it is heading alone', () => {
  const { g, st: [, birch], train: t } = stage();
  run(g, t, () => t.state === 'moving' && stopStation(t, t.nextIdx) === birch.id && where(t)[0] > 15);
  assert.ok(refitTrain(g, t, { route: plan(t) }).ok);
  assert.equal(stopStation(t, t.nextIdx), birch.id);
});

test('a route changed under a train on its way, its stop left out: it never turns on open track', () => {
  const { g, st: [ash, birch, cedar], train: t } = stage();
  run(g, t, () => t.state === 'moving' && stopStation(t, t.nextIdx) === birch.id && where(t)[0] > 18);
  const at = where(t);
  assert.ok(refitTrain(g, t, { route: [{ station: ash.id, wagons: ['passengers'] }, { station: cedar.id, wagons: ['passengers'] }] }).ok);
  assert.deepEqual(where(t).map(v => +v.toFixed(6)), at.map(v => +v.toFixed(6)), 'no jump');
  assert.deepEqual(reversals(g, t.path), [], 'turning only at a station');
  assert.ok(t.path.some(([x]) => x === 30), 'on through Birch');
});

// the line from Cedar torn up as far as Birch, under a train between them
function tornUnder() {
  const s = stage(), { g, st: [, birch, cedar], train: t } = s;
  run(g, t, () => t.state === 'moving' && stopStation(t, t.nextIdx) === cedar.id && where(t)[0] > 42);
  const r = addRival(g, { cash: 5e6 });
  const dale = placeStation(g, 75, 10, r.id).station;
  g.rateWars.push({ city: 2, stations: [dale.id, cedar.id], owners: [r.id, YOU], score: [1e6, 0], months: 11 });
  return { ...s, r, dale };
}
test('track torn up under a train: put at the station that was nearest by rail, out of sight, and off from there', () => {
  const { g, st: [ash, birch, cedar], train: t } = tornUnder();
  let seen = null;
  for (let d = 0; d < 32 && !seen; d += 0.05) { advance(g, 0.05); if (cedar.owner !== YOU) seen = { state: t.state, at: standsAt(g, t)?.id, vanished: !!t.vanished }; }
  assert.ok(seen, 'Cedar lost');
  assert.notEqual(seen.state, 'moving', 'not on its way: put at a station');
  assert.equal(seen.at, birch.id, 'Birch: Cedar, nearer before, is gone');
  assert.equal(seen.vanished, true, 'out of sight there');
  assert.deepEqual(routeOf(t), [ash.id, birch.id]);
  run(g, t, () => t.state === 'moving', 30);
  assert.equal(t.state, 'moving', 'off again');
  assert.ok(!t.vanished, 'in sight again');
  assert.deepEqual(reversals(g, t.path), []);
});

test('track torn up under a train whose route then goes nowhere: out of sight until it is given one that does', () => {
  const { g, st: [ash, birch, cedar], train: t } = tornUnder();
  refitTrain(g, t, { route: [{ station: birch.id, wagons: ['passengers'] }, { station: cedar.id, wagons: ['passengers'] }] });
  run(g, t, () => t.state === 'moving' && where(t)[0] > 42);
  for (let d = 0; d < 32; d += 0.05) advance(g, 0.05);
  assert.notEqual(cedar.owner, YOU);
  assert.equal(routeOf(t).length, 1, 'Birch alone left');
  assert.equal(t.vanished, true);
  for (let d = 0; d < 20; d += 0.05) advance(g, 0.05);
  assert.equal(t.vanished, true, 'still out of sight');
  assert.ok(refitTrain(g, t, { route: [{ station: ash.id, wagons: ['passengers'] }, { station: birch.id, wagons: ['passengers'] }] }).ok);
  run(g, t, () => t.state === 'moving', 30);
  assert.ok(!t.vanished, 'given a route: in sight again, on its way');
});
