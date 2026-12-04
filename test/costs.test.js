// Running a railroad costs money, as in the original: cars, maintenance that grows with age, upkeep.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, refitTrain, availableLocos, CAR_PRICE, carTypes, routeOf } from '../src/game.js';

// Ash and Birch, joined by a line; Ash has the free engine shop
function line() {
  const w = flatWorld(60, 30);
  addCity(w, { name: 'Ash', x: 10, y: 10, size: 3 });
  addCity(w, { name: 'Birch', x: 30, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(g, 30, 10);
  return g;
}
const grasshopper = g => availableLocos(g).find(l => l.id === 'grasshopper');

test('a train costs its engine plus $5,000 for each car', () => {
  const g = line();
  const cash = g.cash, loco = grasshopper(g);
  assert.equal(CAR_PRICE, 5000);
  assert.ok(buyTrain(g, loco.id, ['mail', 'passengers', 'passengers'], [0, 1]).ok);
  assert.equal(cash - g.cash, loco.price + 3 * 5000);
});

test('no train without the cash for its cars too', () => {
  const g = line();
  g.cash = grasshopper(g).price + 5000; // engine and one car
  assert.match(buyTrain(g, 'grasshopper', ['mail', 'mail'], [0, 1]).error, /cash/i);
  assert.ok(buyTrain(g, 'grasshopper', ['mail'], [0, 1]).ok);
});

test('a refit charges only for cars added; dropping cars or changing their type is free', () => {
  const g = line();
  const { train } = buyTrain(g, 'grasshopper', ['mail', 'passengers'], [0, 1]);
  let cash = g.cash;
  assert.ok(refitTrain(g, train, { cars: ['passengers', 'passengers'], stops: [1, 0] }).ok);
  assert.equal(g.cash, cash, 'same number of cars');
  assert.deepEqual(routeOf(train), [1, 0]);
  assert.ok(refitTrain(g, train, { cars: ['passengers', 'passengers', 'mail', 'mail'], stops: [0, 1] }).ok);
  assert.equal(cash - g.cash, 2 * 5000, 'two cars added');
  cash = g.cash;
  assert.ok(refitTrain(g, train, { cars: ['mail'], stops: [0, 1] }).ok);
  assert.equal(g.cash, cash, 'cars dropped');
  g.cash = 0;
  assert.match(refitTrain(g, train, { cars: ['mail', 'mail'], stops: [0, 1] }).error, /cash/i);
  assert.deepEqual(carTypes(train), ['mail'], 'nothing changed');
});

import { advance, trainMaintenance, replaceEngine, buyImprovement, IMPROVEMENTS, CAR_UPKEEP } from '../src/game.js';
const toYearEnd = g => { const y = g.date.year; while (g.date.year === y) advance(g, 1); };

test('a train’s maintenance is its engine’s plus each car’s', () => {
  const g = line();
  const { train } = buyTrain(g, 'grasshopper', ['mail', 'passengers', 'passengers'], [1, 0]);
  assert.equal(trainMaintenance(g, train), grasshopper(g).upkeep + 3 * CAR_UPKEEP);
});

test('maintenance grows every year, twice as fast for a train that never calls at a shop', () => {
  const g = line();
  // Ash has the free engine shop; a branch from Birch to Cedar, neither with a shop
  addCity(g.world, { name: 'Cedar', x: 30, y: 25, size: 2 });
  layTrack(g, findBuildPath(g.world, { x: 30, y: 10 }, { x: 30, y: 25 }));
  placeStation(g, 30, 25);
  const kept = buyTrain(g, 'grasshopper', ['mail'], [0, 1]).train;
  const neglected = buyTrain(g, 'grasshopper', ['mail'], [1, 2]).train; // built at Ash, then never back
  toYearEnd(g); toYearEnd(g);
  assert.ok(kept.wear > 0, 'older: dearer');
  assert.equal(neglected.wear, 2 * kept.wear, 'neglect doubles the wear');
  assert.equal(trainMaintenance(g, neglected), grasshopper(g).upkeep + CAR_UPKEEP + neglected.wear);
});

test('a train serviced at an engine shop or maintenance shop pays a quarter of its maintenance', () => {
  const g = line();
  const { train } = buyTrain(g, 'grasshopper', ['mail'], [0, 1]);
  toYearEnd(g);
  while (!train.serviced) advance(g, 5); // back at Ash, with its engine shop
  const full = grasshopper(g).upkeep + CAR_UPKEEP + train.wear;
  assert.equal(trainMaintenance(g, train), Math.round(full * 0.25));
  assert.ok(IMPROVEMENTS.maintshop, 'a Maintenance Shop can be built');
  assert.equal(IMPROVEMENTS.maintshop.cost, 25000);
  assert.ok(buyImprovement(g, 1, 'maintshop').ok);
});

test('the year’s maintenance is charged at the year end and shown in the annual report', () => {
  const g = line();
  const { train } = buyTrain(g, 'grasshopper', ['mail', 'mail'], [0, 1]);
  toYearEnd(g);
  const r = g.reports.at(-1);
  assert.ok(r.trainMaint > 0 && r.trackMaint > 0 && r.stationMaint > 0, JSON.stringify(r));
  assert.equal(r.net, r.revenue - r.trainMaint - r.trackMaint - r.stationMaint - r.interest);
  assert.ok(train.wear > 0);
});

test('a new engine for an old train: paid for, and its wear is gone', () => {
  const g = line();
  const { train } = buyTrain(g, 'grasshopper', ['mail'], [0, 1]);
  toYearEnd(g); toYearEnd(g);
  assert.ok(train.wear > 0);
  const cash = g.cash;
  assert.ok(replaceEngine(g, train, 'grasshopper').ok);
  assert.equal(train.wear, 0);
  assert.equal(cash - g.cash, grasshopper(g).price);
  assert.match(replaceEngine(g, train, 'consolidation').error, /not yet available/);
});

import { stationUpkeep, upgradeStation } from '../src/game.js';

test('stations cost upkeep by size, hotels and restaurants too', () => {
  const g = line();
  const [ash] = g.stations;
  assert.equal(stationUpkeep(ash), 2000, 'a depot (its engine shop needs none)');
  upgradeStation(g, 0);
  assert.equal(stationUpkeep(ash), 3000, 'a station');
  buyImprovement(g, 0, 'hotel'); buyImprovement(g, 0, 'restaurant');
  assert.equal(stationUpkeep(ash), 3000 + IMPROVEMENTS.hotel.upkeep + IMPROVEMENTS.restaurant.upkeep);
});

test('cash below zero at the year end is charged 12% interest', () => {
  const g = line();
  g.cash = 0;
  toYearEnd(g);
  const r = g.reports.at(-1);
  const bonds = g.bondList.reduce((t, b) => t + b.amount * b.rate, 0);
  const before = -(r.trainMaint + r.trackMaint + r.stationMaint + bonds); // in the red by its costs
  assert.equal(r.interest, Math.round(bonds + -before * 0.12));
  assert.equal(r.cash, before - Math.round(-before * 0.12));
});

import { revenueFor, rateFactor } from '../src/economy.js';

test('freight rates fall over the decades, as in the original: half by 1880, a third by 1930', () => {
  assert.equal(rateFactor(1830), 1);
  assert.equal(rateFactor(1880), 0.5);
  assert.ok(Math.abs(rateFactor(1930) - 1 / 3) < 1e-9);
  const pay = year => revenueFor('passengers', 15, 10, year);
  assert.ok(Math.abs(pay(1880) / pay(1830) - 0.5) < 0.02, `${pay(1830)} → ${pay(1880)}`);
});

test("each train's year is kept for its report: what it earned and what it cost", () => {
  const g = line();
  const { train } = buyTrain(g, 'grasshopper', ['mail', 'passengers'], [0, 1]);
  toYearEnd(g);
  assert.ok(train.lastYear.revenue > 0);
  assert.ok(train.lastYear.maint > 0);
  assert.equal(train.revenueYear, 0, 'a new year begins');
});

import { retireTrain, trainById } from '../src/game.js';

test('a train can be retired: it leaves service for good, and costs nothing more', () => {
  const g = line();
  const a = buyTrain(g, 'grasshopper', ['mail'], [0, 1]).train;
  const b = buyTrain(g, 'grasshopper', ['passengers'], [1, 0]).train;
  advance(g, 20);
  assert.ok(retireTrain(g, a).ok);
  assert.deepEqual(g.trains.map(t => t.id), [b.id]);
  assert.equal(trainById(g, a.id), null);
  assert.equal(trainById(g, b.id), b, 'the other train keeps its number');
  toYearEnd(g);
  assert.equal(g.reports.at(-1).trainMaint, b.lastYear.maint, 'only the remaining train is maintained');
});

test('new trains never reuse the number of a retired one', () => {
  const g = line();
  buyTrain(g, 'grasshopper', ['mail'], [0, 1]);
  const last = buyTrain(g, 'grasshopper', ['mail'], [0, 1]).train;
  retireTrain(g, last);
  const next = buyTrain(g, 'grasshopper', ['mail'], [0, 1]).train;
  assert.equal(next.id, 2);
  assert.match(next.name, /^No\. 3 /);
});

import { renameTrain } from '../src/game.js';

test('a train can be given a name of its own, which a new engine leaves alone', () => {
  const g = line();
  g.cash = 1e7;
  const t = buyTrain(g, 'grasshopper', ['mail'], [0, 1]).train;
  assert.match(t.name, /^No\. 1 Grasshopper$/);
  // without a name of its own, a new engine renames it
  g.date.year = 1850;
  assert.ok(replaceEngine(g, t, 'norris').ok);
  assert.equal(t.name, 'No. 1 Norris');
  // a name of its own: spaces tidied, kept short, and kept through a new engine
  assert.ok(renameTrain(g, t, '  The   Flying  Dutchman ').ok);
  assert.equal(t.name, 'The Flying Dutchman');
  assert.ok(replaceEngine(g, t, 'grasshopper').ok);
  assert.equal(t.name, 'The Flying Dutchman');
  assert.equal(renameTrain(g, t, 'x'.repeat(60)).ok, true);
  assert.equal(t.name.length, 32);
  // no empty names
  assert.equal(renameTrain(g, t, '   ').ok, false);
  assert.equal(t.name, 'x'.repeat(32));
});
