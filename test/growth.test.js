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
  const game = createGame({ world });
  const s1 = placeStation(game, ax, y).station;
  layTrack(game, findBuildPath(game.world, { x: ax, y }, { x: bx, y }));
  const s2 = placeStation(game, bx, y).station;
  return { game, s1, s2 };
}

test('coal is within reach: several mines lie within 10 miles of a town', () => {
  for (const seed of ['eastern-seaboard', 'a', 'b']) {
    const world = generateWorld({ seed });
    const near = world.industries.filter(industry => industry.type === 'coalmine' && world.cities.some(city => Math.hypot(city.x - industry.x, city.y - industry.y) <= 10));
    assert.ok(near.length >= 3, `${seed}: only ${near.length} mines near towns`);
  }
});

test('industries get names from the nearest town', () => {
  const world = generateWorld({ seed: 'names' });
  for (const industry of world.industries) assert.match(industry.name, /(Coal Mine|Farm|Steel Mill)( No\. \d+)?$/);
});

test('post office raises mail revenue at that station, and can only be built once', () => {
  const world = flatWorld(40, 20);
  addCity(world, { name: 'A', x: 4, y: 10, size: 2 }); addCity(world, { name: 'B', x: 30, y: 10, size: 2 });
  const { game, s1, s2 } = line(world, 4, 30);
  game.day = 20;
  const load = { type: 'mail', from: s1.id, loadedDay: 0 };
  const base = deliveryRevenue(game, s2, load);
  const cash = game.cash;
  assert.ok(buyImprovement(game, s2.id, 'postoffice').ok);
  assert.equal(game.cash, cash - IMPROVEMENTS.postoffice.cost);
  assert.ok(deliveryRevenue(game, s2, load) >= base * 1.24);
  assert.ok(!buyImprovement(game, s2.id, 'postoffice').ok);
});

test('waiting cargo drains away unless the station has storage', () => {
  const world = flatWorld(40, 20);
  addIndustry(world, 'cattlefarm', 6, 11);
  const { game, s1 } = line(world, 5, 25);
  s1.supply = {};
  s1.waiting.livestock = 10;
  advance(game, 30);
  assert.ok(s1.waiting.livestock < 10, 'livestock wanders off');
  buyImprovement(game, s1.id, 'pens');
  s1.waiting.livestock = 10;
  advance(game, 30);
  assert.equal(s1.waiting.livestock, 10, 'pens keep it');
  s1.supply = { livestock: 40 };
  advance(game, 30);
  assert.equal(s1.waiting.livestock, 32, 'and hold twice as much');
});

test('a switching yard halves loading time', () => {
  const world = flatWorld(40, 20);
  const { game, s1 } = line(world, 5, 25);
  const before = loadDays(game, s1);
  buyImprovement(game, s1.id, 'yard');
  assert.equal(loadDays(game, s1), before / 2);
});

test('steel mills turn delivered coal into steel, which cities buy', () => {
  const world = flatWorld(50, 20);
  addIndustry(world, 'coalmine', 5, 9);
  addIndustry(world, 'steelmill', 36, 9);
  addCity(world, { name: 'Big', x: 37, y: 12, size: 3 });
  const { game, s1, s2 } = line(world, 5, 35);
  assert.ok(s2.demand.has('coal'));
  assert.ok(s2.demand.has('steel'), 'a city takes steel');
  assert.ok(CARGO.steel);
  s1.waiting.coal = 8;
  buyTrain(game, availableLocos(game)[0].id, ['coal', 'coal', 'coal'], [s1.id, s2.id]);
  advance(game, 150);
  assert.ok(game.revenueTotal > 0);
  assert.ok((s2.waiting.steel ?? 0) > 0, 'steel produced at the mill');
});

test('well-served industries grow and supply more; neglected ones shrink', () => {
  const world = flatWorld(40, 20);
  const mine = addIndustry(world, 'coalmine', 6, 9);
  const { game, s1 } = line(world, 5, 25);
  const before = s1.supply.coal;
  mine.carried = 30;
  advance(game, 360);
  assert.equal(mine.level, 2);
  assert.ok(s1.supply.coal > before, 'station supply follows the industry');
  assert.ok(game.news.some(item => /expands/i.test(item.headline)));
  mine.level = 3;
  advance(game, 720);
  assert.equal(mine.level, 2, 'two idle years cost a level');
});

test('well-served towns grow new blocks and can become cities', () => {
  const world = flatWorld(40, 20);
  const town = addCity(world, { name: 'Hope', x: 10, y: 10, size: 1 });
  const { game, s1 } = line(world, 10, 30);
  const supply = s1.supply.passengers;
  town.served = 200;
  advance(game, 360);
  assert.ok(town.tiles.length > 1, 'new blocks');
  assert.ok(game.events.some(event => event.kind === 'town' && event.cityId === town.id && event.tiles.length), 'the map is told');
  assert.ok(s1.supply.passengers > supply, 'more passengers');
  for (let k = 0; k < 6; k++) { town.served = 200; advance(game, 360); }
  assert.ok(town.size >= 2, `grew to size ${town.size}`);
  assert.ok(game.news.some(item => /grows/i.test(item.headline)));
  // growing into a city is front-page news; into a town, not
  for (const item of game.news.filter(entry => /grows into/.test(entry.headline))) assert.equal(!!item.front, /city/.test(item.headline), item.headline);
});

test('a city stops spreading at 20 squares, however well served (it no longer swallows the country)', () => {
  const world = flatWorld(60, 40);
  const city = addCity(world, { name: 'Metropolis', x: 30, y: 20, size: 3 });
  const { game } = line(world, 30, 50);
  for (let k = 0; k < 30; k++) { city.served = 500; advance(game, 360); }
  assert.equal(city.tiles.length, 20);
  const big = addCity(world, { name: 'Already Big', x: 10, y: 8, size: 3 });
  for (let k = big.tiles.length; k < 24; k++) big.tiles.push([10 + (k % 5), 8 + Math.floor(k / 5)]); // (a saved game's sprawl)
  const before = big.tiles.length;
  big.served = 500; advance(game, 360);
  assert.equal(big.tiles.length, before, 'a town already larger stays as it is');
});

test('catchment output scales with industry level', () => {
  const world = flatWorld(20, 20);
  const mine = addIndustry(world, 'coalmine', 5, 5);
  const coal = catchment(world, 5, 6, 2).supply.coal;
  mine.level = 3;
  assert.ok(catchment(world, 5, 6, 2).supply.coal > coal * 1.8);
});

import { upgradeStation, STATION_TYPES } from '../src/game.js';

test('new stations always start as a depot and upgrade step by step', () => {
  const world = flatWorld(20, 20);
  addCity(world, { name: 'Edge', x: 5, y: 2, size: 2 });
  const game = createGame({ world });
  const cash = game.cash;
  const station = placeStation(game, 2, 2).station;
  assert.equal(station.type, 'depot');
  assert.equal(station.radius, 2);
  assert.equal(game.cash, cash - STATION_TYPES.depot.cost);
  assert.ok(!station.supply.passengers, 'town 3 miles away is out of a depot\'s reach');

  const c1 = game.cash;
  const up = upgradeStation(game, station.id);
  assert.ok(up.ok, up.error);
  assert.equal(station.type, 'station');
  assert.equal(station.radius, 3);
  assert.equal(game.cash, c1 - (STATION_TYPES.station.cost - STATION_TYPES.depot.cost));
  assert.ok(station.supply.passengers > 0, 'a station reaches the town');

  assert.ok(upgradeStation(game, station.id).ok);
  assert.equal(station.type, 'terminal');
  assert.equal(station.radius, 4);
  assert.match(upgradeStation(game, station.id).error, /terminal/i);
});

test('coal shuttle between a coalfield and a town with both a mine and a steel mill keeps paying', () => {
  // A: a coal mine. B: a coal mine AND a steel mill (like Manchester and Leeds).
  const world = flatWorld(50, 20);
  addIndustry(world, 'coalmine', 5, 9);
  addIndustry(world, 'coalmine', 19, 9);
  const mill = addIndustry(world, 'steelmill', 21, 9);
  const { game, s1, s2 } = line(world, 5, 20);
  assert.ok(s2.supply.coal > 0 && s2.demand.has('coal') && !s1.demand.has('coal'));
  const train = buyTrain(game, availableLocos(game)[0].id, ['coal', 'coal', 'coal'], [s1.id, s2.id]).train;
  advance(game, 330); // within the first year, so the mill's tally isn't reset
  assert.ok(train.delivered >= 9, `only ${train.delivered} loads delivered: the wagons got stuck`);
  assert.ok(mill.carried >= 9, `the mill counted ${mill.carried} loads`);
});

test("a train never loads cargo that no other stop on its route accepts", () => {
  const world = flatWorld(50, 20);
  addIndustry(world, 'coalmine', 5, 9);
  addIndustry(world, 'coalmine', 34, 9);
  addIndustry(world, 'steelmill', 36, 9);
  const { game, s1, s2 } = line(world, 5, 35);
  const train = buyTrain(game, availableLocos(game)[0].id, ['coal'], [s2.id, s1.id]).train; // starts at B
  s2.waiting.coal = 10;
  advance(game, 3);
  assert.equal(train.state, 'moving');
  assert.equal(train.wagons[0].load, null, 'A takes no coal, so none is loaded at B');
});

test('cargo that can no longer be delivered on the route is left on the platform', () => {
  const world = flatWorld(50, 20);
  addIndustry(world, 'coalmine', 5, 9);
  addIndustry(world, 'steelmill', 36, 9);
  const { game, s1, s2 } = line(world, 5, 35);
  const train = buyTrain(game, availableLocos(game)[0].id, ['coal'], [s1.id, s2.id]).train;
  train.wagons[0].load = { type: 'coal', from: s2.id, loadedDay: 0 }; // e.g. left over from an old route
  const before = s1.waiting.coal ?? 0;
  advance(game, 3);
  assert.notDeepEqual(train.wagons[0].load?.from, s2.id, 'the stray load is gone');
  assert.ok((s1.waiting.coal ?? 0) >= before, 'and back on the platform');
});

test('a steel mill uses coal from mines beside it, up to its capacity', () => {
  const world = flatWorld(20, 20);
  addIndustry(world, 'coalmine', 5, 4); // 2.5 loads a month
  const mill = addIndustry(world, 'steelmill', 7, 4); // uses up to 2 a month at level 1
  const area = catchment(world, 6, 5, 2);
  assert.equal(area.supply.steel, 2, 'steel made from local coal');
  assert.ok(Math.abs(area.supply.coal - 0.5) < 1e-9, 'surplus coal still offered');
  assert.ok(area.demand.has('coal'), 'and coal from outside is still welcome');
  mill.level = 2;
  const c2 = catchment(world, 6, 5, 2);
  assert.equal(c2.supply.steel, 2.5, 'a bigger mill uses all the local coal');
  assert.ok(!c2.supply.coal, 'leaving none');
});

test('steel appears at such a station without any train', () => {
  const world = flatWorld(30, 20);
  addIndustry(world, 'coalmine', 5, 9);
  addIndustry(world, 'steelmill', 7, 9);
  const game = createGame({ world });
  const station = placeStation(game, 6, 10).station;
  advance(game, 61);
  assert.ok(station.waiting.steel >= 3, `steel waiting: ${station.waiting.steel}`);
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
