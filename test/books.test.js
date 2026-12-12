// The books: what a railroad has built counts at what it cost, for as long as the railroad still has it.
// What is retired, replaced, torn up or lost is written off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, availableLocos, bookValue, retireTrain, replaceEngine, refitTrain,
  upgradeStation, buyImprovement, tearUp, trackCost, CAR_PRICE, STATION_TYPES, IMPROVEMENTS } from '../src/game.js';

// What a railroad owns besides money: book value less cash and bonds.
const assets = (game, owner = 0) => bookValue(game, owner) - (game.cash - game.bonds);

// Your line: stations at (5,5) and (20,5), track between, one train.
function line() {
  const game = createGame({ world: flatWorld(40, 20) });
  assert.ok(placeStation(game, 5, 5).ok);
  const path = findBuildPath(game.world, { x: 5, y: 5 }, { x: 20, y: 5 });
  const track = trackCost(game, path);
  assert.ok(layTrack(game, path).ok);
  assert.ok(placeStation(game, 20, 5).ok);
  const loco = availableLocos(game)[0];
  const train = buyTrain(game, loco.id, ['mail', 'passengers'], [0, 1]).train;
  return { game, train, loco, track };
}

test('building turns cash into assets at what they cost', () => {
  const { game, loco, track } = line();
  assert.equal(assets(game), track + 2 * STATION_TYPES.depot.cost + loco.price + 2 * CAR_PRICE,
    'track, two depots (the first one’s engine shop came free) and a train with two cars');
});

test('a retired train is written off', () => {
  const { game, train, loco } = line();
  const before = assets(game);
  assert.ok(retireTrain(game, train).ok);
  assert.equal(assets(game), before - loco.price - 2 * CAR_PRICE);
});

test('a replaced engine is written off; the new one counts at its price', () => {
  const { game, train, loco } = line();
  const before = assets(game);
  assert.ok(replaceEngine(game, train, loco.id).ok);
  assert.equal(assets(game), before, 'the same engine again: one written off, one bought');
  const book = bookValue(game);
  assert.ok(replaceEngine(game, train, loco.id).ok);
  assert.equal(bookValue(game), book - loco.price, 'book value loses the old engine');
});

test('cars dropped in a refit are written off; cars added count at their price', () => {
  const { game, train } = line();
  const before = assets(game);
  assert.ok(refitTrain(game, train, { cars: ['mail'], stops: [0, 1] }).ok);
  assert.equal(assets(game), before - CAR_PRICE);
  assert.ok(refitTrain(game, train, { cars: ['mail', 'coal', 'coal'], stops: [0, 1] }).ok);
  assert.equal(assets(game), before + CAR_PRICE);
});

test('torn-up track is written off', () => {
  const { game, track } = line();
  const before = assets(game);
  for (let x = 6; x < 20; x++) assert.ok(tearUp(game, x, 5).ok);
  assert.equal(assets(game), before - track, 'all of it, mile by mile');
});

test('track that was already there costs nothing and adds nothing', () => {
  const { game } = line();
  const before = assets(game), cash = game.cash;
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 5, y: 5 }, { x: 20, y: 5 }, 0, { reuse: true })).ok);
  assert.equal(game.cash, cash);
  assert.equal(assets(game), before);
});

test('station upgrades and improvements count at what they cost', () => {
  const { game } = line();
  const before = assets(game);
  assert.ok(upgradeStation(game, 1).ok);
  assert.ok(buyImprovement(game, 1, 'postoffice').ok);
  assert.equal(assets(game), before + STATION_TYPES.station.cost - STATION_TYPES.depot.cost + IMPROVEMENTS.postoffice.cost);
});
