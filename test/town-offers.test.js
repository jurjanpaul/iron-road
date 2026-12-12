// A town's council buying new shares when your railway first reaches it, as in the original (where "the local city
// leaders may offer to buy 10,000 new shares" at the market price), within what the town can afford.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { createGame, placeStation, layTrack, stationsOf } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { townOffer, acceptTownOffer, TOWN_BUDGET, OFFER_CHANCE } from '../src/town-offers.js';
import { floatOf } from '../src/stocks.js';
import { addRival } from '../src/rivals.js';

const VILLAGE = 1, TOWN = 2, CITY = 3;
function newGame(sizes = [VILLAGE, TOWN, CITY]) {
  const world = flatWorld(60, 20);
  sizes.forEach((size, k) => addCity(world, { name: ['Ash', 'Birch', 'Cedar', 'Dale'][k], x: 8 + k * 15, y: 10, size }));
  const game = createGame({ world });
  game.reports = [{}]; // one annual report: a railroad with a name by now (see below)
  game.cash = 1e7;
  return game;
}
// a station of `owner`'s in town k (dx squares along), with track to it from its last one
function at(game, cityIndex, owner = 0, dx = 0) {
  const city = game.world.cities[cityIndex], site = { x: city.x + dx, y: city.y + 1 }, from = stationsOf(game, owner).at(-1);
  if (from) assert.ok(layTrack(game, findBuildPath(game.world, from, site, owner), owner).ok);
  const result = placeStation(game, site.x, site.y, owner);
  assert.ok(result.ok, result.error);
  return result.station;
}
const YES = 0, NO = 0.999; // the chance, decided

test('your first station in a town: its council may offer to buy 10,000 new shares at today’s price', () => {
  const game = newGame();
  game.stock.price = 7;
  assert.deepEqual(townOffer(game, at(game, 1), YES), { city: 1, name: 'Birch', shares: 10000, price: 7, amount: 70000 });
});

test('by chance: 1 in 5 for a village, 1 in 3 for a town, 1 in 2 for a city', () => {
  assert.deepEqual(OFFER_CHANCE.slice(1), [0.2, 1 / 3, 0.5]);
  const game = newGame();
  assert.ok(townOffer(game, at(game, 0), 0.19), 'a village: under 1 in 5');
  assert.equal(townOffer(game, at(game, 1), 0.34), null, 'a town: not over 1 in 3');
  assert.ok(townOffer(game, at(game, 2), 0.49), 'a city: under 1 in 2');
});

test('within what the town can afford: a village while your price is up to 10, a town up to 30, a city up to 100', () => {
  assert.deepEqual(TOWN_BUDGET.slice(1), [100000, 300000, 1000000]);
  for (const [cityIndex, ok, no] of [[0, 10, 10.01], [1, 30, 30.01], [2, 100, 100.01]]) {
    let game = newGame(); game.stock.price = ok;
    assert.ok(townOffer(game, at(game, cityIndex), YES), `${game.world.cities[cityIndex].name} at ${ok}`);
    game = newGame(); game.stock.price = no;
    assert.equal(townOffer(game, at(game, cityIndex), YES), null, `${game.world.cities[cityIndex].name} at ${no}: too dear`);
  }
});

test('once a town: not again for a second station there, nor after it made no offer', () => {
  const game = newGame();
  assert.ok(townOffer(game, at(game, 2), YES));
  assert.equal(townOffer(game, at(game, 2, 0, 6), YES), null, 'served already');
  const secondGame = newGame();
  assert.equal(townOffer(secondGame, at(secondGame, 2), NO), null);
  assert.equal(townOffer(secondGame, at(secondGame, 2, 0, 6), YES), null, 'it had its chance');
});

test('only your railroad: a rival’s station brings no offer', () => {
  const game = newGame();
  const rival = addRival(game, { cash: 1e7 });
  assert.equal(townOffer(game, at(game, 2, rival.id), YES), null);
});

test('accepting: the cash is yours, with no broker’s fee; 10,000 more shares, all in the public’s hands', () => {
  const game = newGame();
  game.stock.price = 12;
  game.stock.holders = { 0: 30000 };
  const offer = townOffer(game, at(game, 1), YES), cash = game.cash, float = floatOf(game.stock);
  assert.ok(acceptTownOffer(game, offer).ok);
  assert.equal(game.cash, cash + 120000);
  assert.equal(game.stock.shares, 110000);
  assert.deepEqual(game.stock.holders, { 0: 30000 }, 'nobody else’s holding changes');
  assert.equal(floatOf(game.stock), float + 10000);
  assert.equal(acceptTownOffer(game, offer).ok, false, 'once');
});

test('no offers before the railroad has a name: not until its first annual report', () => {
  const world = flatWorld(60, 20);
  [1, 2, 3].forEach((size, k) => addCity(world, { name: ['Ash', 'Birch', 'Cedar'][k], x: 8 + k * 15, y: 10, size }));
  const game = createGame({ world });
  game.cash = 1e7;
  assert.equal(townOffer(game, at(game, 2), YES), null, 'the first station, before any report');
  game.reports.push({});
  assert.ok(townOffer(game, at(game, 1), YES), 'after the first annual report');
});
