import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, flatWorld, addCity, addIndustry } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { catchment, CARGO } from '../src/economy.js';
import {
  createGame, placeStation, layTrack, buyTrain, advance, availableLocos,
  buyImprovement, IMPROVEMENTS, deliveryRevenue, loadDays,
} from '../src/game.js';

// A straight east-west line with a station at each end.
function line(world, ax, bx, y = 10) {
  const g = createGame({ world });
  const s1 = placeStation(g, ax, y).station;
  layTrack(g, findBuildPath(g.world, { x: ax, y }, { x: bx, y }));
  const s2 = placeStation(g, bx, y).station;
  return { g, s1, s2 };
}

test('coal is within reach: several mines lie within 10 miles of a town', () => {
  for (const seed of ['eastern-seaboard', 'a', 'b']) {
    const w = generateWorld({ seed });
    const near = w.industries.filter(i => i.type === 'coalmine' && w.cities.some(c => Math.hypot(c.x - i.x, c.y - i.y) <= 10));
    assert.ok(near.length >= 3, `${seed}: only ${near.length} mines near towns`);
  }
});

test('industries get names from the nearest town', () => {
  const w = generateWorld({ seed: 'names' });
  for (const i of w.industries) assert.match(i.name, /(Coal Mine|Farm|Steel Mill)( No\. \d+)?$/);
});

test('post office raises mail revenue at that station, and can only be built once', () => {
  const w = flatWorld(40, 20);
  addCity(w, { name: 'A', x: 4, y: 10, size: 2 }); addCity(w, { name: 'B', x: 30, y: 10, size: 2 });
  const { g, s1, s2 } = line(w, 4, 30);
  g.day = 20;
  const load = { type: 'mail', from: s1.id, loadedDay: 0 };
  const base = deliveryRevenue(g, s2, load);
  const cash = g.cash;
  assert.ok(buyImprovement(g, s2.id, 'postoffice').ok);
  assert.equal(g.cash, cash - IMPROVEMENTS.postoffice.cost);
  assert.ok(deliveryRevenue(g, s2, load) >= base * 1.24);
  assert.ok(!buyImprovement(g, s2.id, 'postoffice').ok);
});

test('waiting cargo drains away unless the station has storage', () => {
  const w = flatWorld(40, 20);
  addIndustry(w, 'cattlefarm', 6, 11);
  const { g, s1 } = line(w, 5, 25);
  s1.supply = {};
  s1.waiting.livestock = 10;
  advance(g, 30);
  assert.ok(s1.waiting.livestock < 10, 'livestock wanders off');
  buyImprovement(g, s1.id, 'pens');
  s1.waiting.livestock = 10;
  advance(g, 30);
  assert.equal(s1.waiting.livestock, 10, 'pens keep it');
  s1.supply = { livestock: 40 };
  advance(g, 30);
  assert.equal(s1.waiting.livestock, 32, 'and hold twice as much');
});

test('a switching yard halves loading time', () => {
  const w = flatWorld(40, 20);
  const { g, s1 } = line(w, 5, 25);
  const before = loadDays(g, s1);
  buyImprovement(g, s1.id, 'yard');
  assert.equal(loadDays(g, s1), before / 2);
});

test('steel mills turn delivered coal into steel, which cities buy', () => {
  const w = flatWorld(50, 20);
  addIndustry(w, 'coalmine', 5, 9);
  addIndustry(w, 'steelmill', 36, 9);
  addCity(w, { name: 'Big', x: 37, y: 12, size: 3 });
  const { g, s1, s2 } = line(w, 5, 35);
  assert.ok(s2.demand.has('coal'));
  assert.ok(s2.demand.has('steel'), 'a city takes steel');
  assert.ok(CARGO.steel);
  s1.waiting.coal = 8;
  buyTrain(g, availableLocos(g)[0].id, ['coal', 'coal', 'coal'], [s1.id, s2.id]);
  advance(g, 150);
  assert.ok(g.revenueTotal > 0);
  assert.ok((s2.waiting.steel ?? 0) > 0, 'steel produced at the mill');
});

test('well-served industries grow and supply more; neglected ones shrink', () => {
  const w = flatWorld(40, 20);
  const mine = addIndustry(w, 'coalmine', 6, 9);
  const { g, s1 } = line(w, 5, 25);
  const before = s1.supply.coal;
  mine.carried = 30;
  advance(g, 360);
  assert.equal(mine.level, 2);
  assert.ok(s1.supply.coal > before, 'station supply follows the industry');
  assert.ok(g.news.some(n => /expands/i.test(n.headline)));
  mine.level = 3;
  advance(g, 720);
  assert.equal(mine.level, 2, 'two idle years cost a level');
});

test('well-served towns grow new blocks and can become cities', () => {
  const w = flatWorld(40, 20);
  const town = addCity(w, { name: 'Hope', x: 10, y: 10, size: 1 });
  const { g, s1 } = line(w, 10, 30);
  const supply = s1.supply.passengers;
  town.served = 200;
  advance(g, 360);
  assert.ok(town.tiles.length > 1, 'new blocks');
  assert.ok(g.events.some(e => e.kind === 'town' && e.cityId === town.id && e.tiles.length), 'the map is told');
  assert.ok(s1.supply.passengers > supply, 'more passengers');
  for (let k = 0; k < 6; k++) { town.served = 200; advance(g, 360); }
  assert.ok(town.size >= 2, `grew to size ${town.size}`);
  assert.ok(g.news.some(n => /grows/i.test(n.headline)));
  // growing into a city is front-page news; into a town, not
  for (const n of g.news.filter(x => /grows into/.test(x.headline))) assert.equal(!!n.front, /city/.test(n.headline), n.headline);
});

test('a city stops spreading at 20 squares, however well served (it no longer swallows the country)', () => {
  const w = flatWorld(60, 40);
  const city = addCity(w, { name: 'Metropolis', x: 30, y: 20, size: 3 });
  const { g } = line(w, 30, 50);
  for (let k = 0; k < 30; k++) { city.served = 500; advance(g, 360); }
  assert.equal(city.tiles.length, 20);
  const big = addCity(w, { name: 'Already Big', x: 10, y: 8, size: 3 });
  for (let k = big.tiles.length; k < 24; k++) big.tiles.push([10 + (k % 5), 8 + Math.floor(k / 5)]); // (a saved game's sprawl)
  const before = big.tiles.length;
  big.served = 500; advance(g, 360);
  assert.equal(big.tiles.length, before, 'a town already larger stays as it is');
});

test('catchment output scales with industry level', () => {
  const w = flatWorld(20, 20);
  const mine = addIndustry(w, 'coalmine', 5, 5);
  const a = catchment(w, 5, 6, 2).supply.coal;
  mine.level = 3;
  assert.ok(catchment(w, 5, 6, 2).supply.coal > a * 1.8);
});

import { upgradeStation, STATION_TYPES } from '../src/game.js';

test('new stations always start as a depot and upgrade step by step', () => {
  const w = flatWorld(20, 20);
  addCity(w, { name: 'Edge', x: 5, y: 2, size: 2 });
  const g = createGame({ world: w });
  const cash = g.cash;
  const s = placeStation(g, 2, 2).station;
  assert.equal(s.type, 'depot');
  assert.equal(s.radius, 2);
  assert.equal(g.cash, cash - STATION_TYPES.depot.cost);
  assert.ok(!s.supply.passengers, 'town 3 miles away is out of a depot\'s reach');

  const c1 = g.cash;
  const up = upgradeStation(g, s.id);
  assert.ok(up.ok, up.error);
  assert.equal(s.type, 'station');
  assert.equal(s.radius, 3);
  assert.equal(g.cash, c1 - (STATION_TYPES.station.cost - STATION_TYPES.depot.cost));
  assert.ok(s.supply.passengers > 0, 'a station reaches the town');

  assert.ok(upgradeStation(g, s.id).ok);
  assert.equal(s.type, 'terminal');
  assert.equal(s.radius, 4);
  assert.match(upgradeStation(g, s.id).error, /terminal/i);
});

test('coal shuttle between a coalfield and a town with both a mine and a steel mill keeps paying', () => {
  // A: a coal mine. B: a coal mine AND a steel mill (like Manchester and Leeds).
  const w = flatWorld(50, 20);
  addIndustry(w, 'coalmine', 5, 9);
  addIndustry(w, 'coalmine', 19, 9);
  const mill = addIndustry(w, 'steelmill', 21, 9);
  const { g, s1, s2 } = line(w, 5, 20);
  assert.ok(s2.supply.coal > 0 && s2.demand.has('coal') && !s1.demand.has('coal'));
  const t = buyTrain(g, availableLocos(g)[0].id, ['coal', 'coal', 'coal'], [s1.id, s2.id]).train;
  advance(g, 330); // within the first year, so the mill's tally isn't reset
  assert.ok(t.delivered >= 9, `only ${t.delivered} loads delivered: the wagons got stuck`);
  assert.ok(mill.carried >= 9, `the mill counted ${mill.carried} loads`);
});

test("a train never loads cargo that no other stop on its route accepts", () => {
  const w = flatWorld(50, 20);
  addIndustry(w, 'coalmine', 5, 9);
  addIndustry(w, 'coalmine', 34, 9);
  addIndustry(w, 'steelmill', 36, 9);
  const { g, s1, s2 } = line(w, 5, 35);
  const t = buyTrain(g, availableLocos(g)[0].id, ['coal'], [s2.id, s1.id]).train; // starts at B
  s2.waiting.coal = 10;
  advance(g, 3);
  assert.equal(t.state, 'moving');
  assert.equal(t.wagons[0].load, null, 'A takes no coal, so none is loaded at B');
});

test('cargo that can no longer be delivered on the route is left on the platform', () => {
  const w = flatWorld(50, 20);
  addIndustry(w, 'coalmine', 5, 9);
  addIndustry(w, 'steelmill', 36, 9);
  const { g, s1, s2 } = line(w, 5, 35);
  const t = buyTrain(g, availableLocos(g)[0].id, ['coal'], [s1.id, s2.id]).train;
  t.wagons[0].load = { type: 'coal', from: s2.id, loadedDay: 0 }; // e.g. left over from an old route
  const before = s1.waiting.coal ?? 0;
  advance(g, 3);
  assert.notDeepEqual(t.wagons[0].load?.from, s2.id, 'the stray load is gone');
  assert.ok((s1.waiting.coal ?? 0) >= before, 'and back on the platform');
});

test('a steel mill uses coal from mines beside it, up to its capacity', () => {
  const w = flatWorld(20, 20);
  addIndustry(w, 'coalmine', 5, 4); // 2.5 loads a month
  const mill = addIndustry(w, 'steelmill', 7, 4); // uses up to 2 a month at level 1
  const c = catchment(w, 6, 5, 2);
  assert.equal(c.supply.steel, 2, 'steel made from local coal');
  assert.ok(Math.abs(c.supply.coal - 0.5) < 1e-9, 'surplus coal still offered');
  assert.ok(c.demand.has('coal'), 'and coal from outside is still welcome');
  mill.level = 2;
  const c2 = catchment(w, 6, 5, 2);
  assert.equal(c2.supply.steel, 2.5, 'a bigger mill uses all the local coal');
  assert.ok(!c2.supply.coal, 'leaving none');
});

test('steel appears at such a station without any train', () => {
  const w = flatWorld(30, 20);
  addIndustry(w, 'coalmine', 5, 9);
  addIndustry(w, 'steelmill', 7, 9);
  const g = createGame({ world: w });
  const s = placeStation(g, 6, 10).station;
  advance(g, 61);
  assert.ok(s.waiting.steel >= 3, `steel waiting: ${s.waiting.steel}`);
});

import { loadByType } from '../src/game.js';

test('train load is reported per wagon type and in total', () => {
  const cars = ['passengers', 'mail', 'passengers', 'coal', 'passengers'];
  const cargo = [{ type: 'passengers' }, null, { type: 'passengers' }, { type: 'coal' }, null];
  const train = { wagons: cars.map((type, k) => ({ type, load: cargo[k] })) };
  assert.deepEqual(loadByType(train), {
    types: [
      { type: 'passengers', cars: 3, full: 2, percent: 67 },
      { type: 'mail', cars: 1, full: 0, percent: 0 },
      { type: 'coal', cars: 1, full: 1, percent: 100 },
    ],
    cars: 5, full: 3, percent: 60,
  });
});
