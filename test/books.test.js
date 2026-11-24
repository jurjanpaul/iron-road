// The books: what a railroad has built counts at what it cost, for as long as the railroad still has it.
// What is retired, replaced, torn up or lost is written off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, availableLocos, bookValue, retireTrain, replaceEngine, refitTrain,
  upgradeStation, buyImprovement, tearUp, trackCost, CAR_PRICE, STATION_TYPES, IMPROVEMENTS } from '../src/game.js';

// What a railroad owns besides money: book value less cash and bonds.
const assets = (g, owner = 0) => bookValue(g, owner) - (g.cash - g.bonds);

// Your line: stations at (5,5) and (20,5), track between, one train.
function line() {
  const g = createGame({ world: flatWorld(40, 20) });
  assert.ok(placeStation(g, 5, 5).ok);
  const path = findBuildPath(g.world, { x: 5, y: 5 }, { x: 20, y: 5 });
  const track = trackCost(g, path);
  assert.ok(layTrack(g, path).ok);
  assert.ok(placeStation(g, 20, 5).ok);
  const loco = availableLocos(g)[0];
  const t = buyTrain(g, loco.id, ['mail', 'passengers'], [0, 1]).train;
  return { g, t, loco, track };
}

test('building turns cash into assets at what they cost', () => {
  const { g, loco, track } = line();
  assert.equal(assets(g), track + 2 * STATION_TYPES.depot.cost + loco.price + 2 * CAR_PRICE,
    'track, two depots (the first one’s engine shop came free) and a train with two cars');
});

test('a retired train is written off', () => {
  const { g, t, loco } = line();
  const before = assets(g);
  assert.ok(retireTrain(g, t).ok);
  assert.equal(assets(g), before - loco.price - 2 * CAR_PRICE);
});

test('a replaced engine is written off; the new one counts at its price', () => {
  const { g, t, loco } = line();
  const before = assets(g);
  assert.ok(replaceEngine(g, t, loco.id).ok);
  assert.equal(assets(g), before, 'the same engine again: one written off, one bought');
  const book = bookValue(g);
  assert.ok(replaceEngine(g, t, loco.id).ok);
  assert.equal(bookValue(g), book - loco.price, 'book value loses the old engine');
});

test('cars dropped in a refit are written off; cars added count at their price', () => {
  const { g, t } = line();
  const before = assets(g);
  assert.ok(refitTrain(g, t, { cars: ['mail'], stops: [0, 1] }).ok);
  assert.equal(assets(g), before - CAR_PRICE);
  assert.ok(refitTrain(g, t, { cars: ['mail', 'coal', 'coal'], stops: [0, 1] }).ok);
  assert.equal(assets(g), before + CAR_PRICE);
});

test('torn-up track is written off', () => {
  const { g, track } = line();
  const before = assets(g);
  for (let x = 6; x < 20; x++) assert.ok(tearUp(g, x, 5).ok);
  assert.equal(assets(g), before - track, 'all of it, mile by mile');
});

test('track that was already there costs nothing and adds nothing', () => {
  const { g } = line();
  const before = assets(g), cash = g.cash;
  assert.ok(layTrack(g, findBuildPath(g.world, { x: 5, y: 5 }, { x: 20, y: 5 }, 0, { reuse: true })).ok);
  assert.equal(g.cash, cash);
  assert.equal(assets(g), before);
});

test('station upgrades and improvements count at what they cost', () => {
  const { g } = line();
  const before = assets(g);
  assert.ok(upgradeStation(g, 1).ok);
  assert.ok(buyImprovement(g, 1, 'postoffice').ok);
  assert.equal(assets(g), before + STATION_TYPES.station.cost - STATION_TYPES.depot.cost + IMPROVEMENTS.postoffice.cost);
});
