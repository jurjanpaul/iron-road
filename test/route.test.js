// A train's route: two to nine stops (the original allowed four; nine here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, availableLocos, MAX_STOPS, routeOf, stopStation } from '../src/game.js';

// ten towns in a row, each with a station, all on one line
function tenStations() {
  const world = flatWorld(80, 12);
  for (let k = 0; k < 10; k++) addCity(world, { name: `Town ${k}`, x: 4 + k * 8, y: 6, size: 1 });
  const g = createGame({ world });
  g.cash = 1e7;
  const cs = world.cities;
  placeStation(g, cs[0].x, cs[0].y);
  for (let k = 1; k < cs.length; k++) { layTrack(g, findBuildPath(world, cs[k - 1], cs[k])); placeStation(g, cs[k].x, cs[k].y); }
  return g;
}
const engine = g => availableLocos(g)[0].id;

test('a route of up to nine stops', () => {
  assert.equal(MAX_STOPS, 9);
  const g = tenStations();
  assert.equal(g.stations.length, 10);
  const ids = g.stations.map(s => s.id);
  const nine = buyTrain(g, engine(g), ['mail'], ids.slice(0, 9));
  assert.ok(nine.ok, nine.error);
  assert.deepEqual(routeOf(g.trains.at(-1)), ids.slice(0, 9));
  const ten = buyTrain(g, engine(g), ['mail'], ids);
  assert.equal(ten.ok, false);
  assert.match(ten.error, /2–9 stops/);
});

test('a new route on a refit: up to nine stops as well', () => {
  const g = tenStations();
  const ids = g.stations.map(s => s.id);
  buyTrain(g, engine(g), ['mail'], ids.slice(0, 2));
  const t = g.trains[0];
  assert.ok(refitTrain(g, t, { cars: ['mail'], stops: ids.slice(1, 10) }).ok);
  assert.deepEqual(routeOf(t), ids.slice(1, 10));
  const r = refitTrain(g, t, { cars: ['mail'], stops: ids });
  assert.equal(r.ok, false);
  assert.match(r.error, /2–9/);
  assert.deepEqual(routeOf(t), ids.slice(1, 10), 'unchanged');
});

// ---- a station more than once on a route

import { advance, routeWithout } from '../src/game.js';

test('a route may call at a station more than once: A, B, C, B (and back to A)', () => {
  const g = tenStations();
  const [a, b, c] = g.stations.map(s => s.id);
  const r = buyTrain(g, engine(g), ['mail'], [a, b, c, b]);
  assert.ok(r.ok, r.error);
  const t = g.trains[0];
  // the stations it stops at, in order, over some time
  const calls = [];
  let was = null;
  for (let day = 0; day < 400; day++) {
    advance(g, 1);
    const here = t.state === 'loading' ? stopStation(t, t.stopIdx) : null;
    if (here !== null && here !== was) calls.push(here);
    was = here;
  }
  const seen = calls.slice(calls.indexOf(a)); // from its first call at A
  assert.ok(seen.length >= 8, `enough calls (${seen.length})`);
  assert.deepEqual(seen.slice(0, 8), [a, b, c, b, a, b, c, b], 'A B C B, and round again');
});

test('the same station twice in a row, or the end where it starts: simplified to one call (it goes back there by itself)', () => {
  const g = tenStations();
  const [a, b, c] = g.stations.map(s => s.id);
  for (const [stops, saved] of [[[a, a, b], [a, b]], [[a, b, b, c], [a, b, c]], [[a, b, c, a], [a, b, c]]]) {
    const r = buyTrain(g, engine(g), ['mail'], stops);
    assert.ok(r.ok, `${stops}: ${r.error}`);
    assert.deepEqual(r.train.route.map(s => s.station), saved, `${stops}`);
  }
  assert.deepEqual(buyTrain(g, engine(g), ['mail'], [a, b, a, c]).train.route.map(s => s.station), [a, b, a, c], 'A B A C stays');
  assert.equal(buyTrain(g, engine(g), ['mail'], [a, a]).ok, false, 'one station: too few stops');
  const t = g.trains[0];
  assert.ok(refitTrain(g, t, { cars: ['mail'], stops: [b, c, c] }).ok);
  assert.deepEqual(t.route.map(s => s.station), [b, c]);
});

test('a station dropped from a route: stops left side by side and the same are merged', () => {
  const ids = r => r.map(s => s.station), stops = (...xs) => xs.map((station, k) => ({ station, wagons: k ? null : ['mail'] }));
  assert.deepEqual(ids(routeWithout(stops(1, 2, 9, 2, 3), 9)), [1, 2, 3]);
  assert.deepEqual(ids(routeWithout(stops(1, 2, 9, 1), 9)), [1, 2], 'not ending where it starts');
  assert.deepEqual(ids(routeWithout(stops(1, 9, 1, 9, 1), 9)), [1]);
  assert.deepEqual(ids(routeWithout(stops(1, 2, 3, 2), 9)), [1, 2, 3, 2], 'a good route is left alone');
});
