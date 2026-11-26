// A train's route: two to nine stops (the original allowed four; nine here).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, availableLocos, MAX_STOPS } from '../src/game.js';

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
  assert.deepEqual(g.trains.at(-1).stops, ids.slice(0, 9));
  const ten = buyTrain(g, engine(g), ['mail'], ids);
  assert.equal(ten.ok, false);
  assert.match(ten.error, /2–9 stations/);
});

test('a new route on a refit: up to nine stops as well', () => {
  const g = tenStations();
  const ids = g.stations.map(s => s.id);
  buyTrain(g, engine(g), ['mail'], ids.slice(0, 2));
  const t = g.trains[0];
  assert.ok(refitTrain(g, t, { cars: ['mail'], stops: ids.slice(1, 10) }).ok);
  assert.deepEqual(t.stops, ids.slice(1, 10));
  const r = refitTrain(g, t, { cars: ['mail'], stops: ids });
  assert.equal(r.ok, false);
  assert.match(r.error, /2–9/);
  assert.deepEqual(t.stops, ids.slice(1, 10), 'unchanged');
});
