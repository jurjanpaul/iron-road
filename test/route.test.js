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
  const game = createGame({ world });
  game.cash = 1e7;
  const cs = world.cities;
  placeStation(game, cs[0].x, cs[0].y);
  for (let k = 1; k < cs.length; k++) { layTrack(game, findBuildPath(world, cs[k - 1], cs[k])); placeStation(game, cs[k].x, cs[k].y); }
  return game;
}
const engine = game => availableLocos(game)[0].id;

test('a route of up to nine stops', () => {
  assert.equal(MAX_STOPS, 9);
  const game = tenStations();
  assert.equal(game.stations.length, 10);
  const ids = game.stations.map(station => station.id);
  const nine = buyTrain(game, engine(game), ['mail'], ids.slice(0, 9));
  assert.ok(nine.ok, nine.error);
  assert.deepEqual(routeOf(game.trains.at(-1)), ids.slice(0, 9));
  const ten = buyTrain(game, engine(game), ['mail'], ids);
  assert.equal(ten.ok, false);
  assert.match(ten.error, /2–9 stops/);
});

test('a new route on a refit: up to nine stops as well', () => {
  const game = tenStations();
  const ids = game.stations.map(station => station.id);
  buyTrain(game, engine(game), ['mail'], ids.slice(0, 2));
  const train = game.trains[0];
  assert.ok(refitTrain(game, train, { cars: ['mail'], stops: ids.slice(1, 10) }).ok);
  assert.deepEqual(routeOf(train), ids.slice(1, 10));
  const result = refitTrain(game, train, { cars: ['mail'], stops: ids });
  assert.equal(result.ok, false);
  assert.match(result.error, /2–9/);
  assert.deepEqual(routeOf(train), ids.slice(1, 10), 'unchanged');
});

// ---- a station more than once on a route

import { advance, routeWithout } from '../src/game.js';

test('a route may call at a station more than once: A, B, C, B (and back to A)', () => {
  const game = tenStations();
  const [stationA, stationB, stationC] = game.stations.map(station => station.id);
  const result = buyTrain(game, engine(game), ['mail'], [stationA, stationB, stationC, stationB]);
  assert.ok(result.ok, result.error);
  const train = game.trains[0];
  // the stations it stops at, in order, over some time
  const calls = [];
  let was = null;
  for (let day = 0; day < 400; day++) {
    advance(game, 1);
    const here = train.state === 'loading' ? stopStation(train, train.stopIdx) : null;
    if (here !== null && here !== was) calls.push(here);
    was = here;
  }
  const seen = calls.slice(calls.indexOf(stationA)); // from its first call at A
  assert.ok(seen.length >= 8, `enough calls (${seen.length})`);
  assert.deepEqual(seen.slice(0, 8), [stationA, stationB, stationC, stationB, stationA, stationB, stationC, stationB], 'A B C B, and round again');
});

test('the same station twice in a row, or the end where it starts: simplified to one call (it goes back there by itself)', () => {
  const game = tenStations();
  const [stationA, stationB, stationC] = game.stations.map(station => station.id);
  for (const [stops, saved] of [[[stationA, stationA, stationB], [stationA, stationB]], [[stationA, stationB, stationB, stationC], [stationA, stationB, stationC]], [[stationA, stationB, stationC, stationA], [stationA, stationB, stationC]]]) {
    const result = buyTrain(game, engine(game), ['mail'], stops);
    assert.ok(result.ok, `${stops}: ${result.error}`);
    assert.deepEqual(result.train.route.map(stop => stop.station), saved, `${stops}`);
  }
  assert.deepEqual(buyTrain(game, engine(game), ['mail'], [stationA, stationB, stationA, stationC]).train.route.map(stop => stop.station), [stationA, stationB, stationA, stationC], 'A B A C stays');
  assert.equal(buyTrain(game, engine(game), ['mail'], [stationA, stationA]).ok, false, 'one station: too few stops');
  const train = game.trains[0];
  assert.ok(refitTrain(game, train, { cars: ['mail'], stops: [stationB, stationC, stationC] }).ok);
  assert.deepEqual(train.route.map(stop => stop.station), [stationB, stationC]);
});

test('a station dropped from a route: stops left side by side and the same are merged', () => {
  const ids = route => route.map(stop => stop.station), stops = (...xs) => xs.map((station, k) => ({ station, wagons: k ? null : ['mail'] }));
  assert.deepEqual(ids(routeWithout(stops(1, 2, 9, 2, 3), 9)), [1, 2, 3]);
  assert.deepEqual(ids(routeWithout(stops(1, 2, 9, 1), 9)), [1, 2], 'not ending where it starts');
  assert.deepEqual(ids(routeWithout(stops(1, 9, 1, 9, 1), 9)), [1]);
  assert.deepEqual(ids(routeWithout(stops(1, 2, 3, 2), 9)), [1, 2, 3, 2], 'a good route is left alone');
});
