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
function game(sizes = [VILLAGE, TOWN, CITY]) {
  const world = flatWorld(60, 20);
  sizes.forEach((size, k) => addCity(world, { name: ['Ash', 'Birch', 'Cedar', 'Dale'][k], x: 8 + k * 15, y: 10, size }));
  const g = createGame({ world });
  g.reports = [{}, {}]; // two annual reports: a railroad with a name by now (see below)
  g.cash = 1e7;
  return g;
}
// a station of `owner`'s in town k (dx squares along), with track to it from its last one
function at(g, k, owner = 0, dx = 0) {
  const c = g.world.cities[k], site = { x: c.x + dx, y: c.y + 1 }, from = stationsOf(g, owner).at(-1);
  if (from) assert.ok(layTrack(g, findBuildPath(g.world, from, site, owner), owner).ok);
  const r = placeStation(g, site.x, site.y, owner);
  assert.ok(r.ok, r.error);
  return r.station;
}
const YES = 0, NO = 0.999; // the chance, decided

test('your first station in a town: its council may offer to buy 10,000 new shares at today’s price', () => {
  const g = game();
  g.stock.price = 7;
  assert.deepEqual(townOffer(g, at(g, 1), YES), { city: 1, name: 'Birch', shares: 10000, price: 7, amount: 70000 });
});

test('by chance: 1 in 5 for a village, 1 in 3 for a town, 1 in 2 for a city', () => {
  assert.deepEqual(OFFER_CHANCE.slice(1), [0.2, 1 / 3, 0.5]);
  const g = game();
  assert.ok(townOffer(g, at(g, 0), 0.19), 'a village: under 1 in 5');
  assert.equal(townOffer(g, at(g, 1), 0.34), null, 'a town: not over 1 in 3');
  assert.ok(townOffer(g, at(g, 2), 0.49), 'a city: under 1 in 2');
});

test('within what the town can afford: a village while your price is up to 10, a town up to 30, a city up to 100', () => {
  assert.deepEqual(TOWN_BUDGET.slice(1), [100000, 300000, 1000000]);
  for (const [k, ok, no] of [[0, 10, 10.01], [1, 30, 30.01], [2, 100, 100.01]]) {
    let g = game(); g.stock.price = ok;
    assert.ok(townOffer(g, at(g, k), YES), `${g.world.cities[k].name} at ${ok}`);
    g = game(); g.stock.price = no;
    assert.equal(townOffer(g, at(g, k), YES), null, `${g.world.cities[k].name} at ${no}: too dear`);
  }
});

test('once a town: not again for a second station there, nor after it made no offer', () => {
  const g = game();
  assert.ok(townOffer(g, at(g, 2), YES));
  assert.equal(townOffer(g, at(g, 2, 0, 6), YES), null, 'served already');
  const h = game();
  assert.equal(townOffer(h, at(h, 2), NO), null);
  assert.equal(townOffer(h, at(h, 2, 0, 6), YES), null, 'it had its chance');
});

test('only your railroad: a rival’s station brings no offer', () => {
  const g = game();
  const r = addRival(g, { cash: 1e7 });
  assert.equal(townOffer(g, at(g, 2, r.id), YES), null);
});

test('accepting: the cash is yours, with no broker’s fee; 10,000 more shares, all in the public’s hands', () => {
  const g = game();
  g.stock.price = 12;
  g.stock.holders = { 0: 30000 };
  const offer = townOffer(g, at(g, 1), YES), cash = g.cash, float = floatOf(g.stock);
  assert.ok(acceptTownOffer(g, offer).ok);
  assert.equal(g.cash, cash + 120000);
  assert.equal(g.stock.shares, 110000);
  assert.deepEqual(g.stock.holders, { 0: 30000 }, 'nobody else’s holding changes');
  assert.equal(floatOf(g.stock), float + 10000);
  assert.equal(acceptTownOffer(g, offer).ok, false, 'once');
});

test('no offers before the railroad has a name: not until its second annual report', () => {
  const world = flatWorld(60, 20);
  [1, 2, 3].forEach((size, k) => addCity(world, { name: ['Ash', 'Birch', 'Cedar'][k], x: 8 + k * 15, y: 10, size }));
  const g = createGame({ world });
  g.cash = 1e7;
  assert.equal(townOffer(g, at(g, 2), YES), null, 'the first station');
  g.reports.push({});
  assert.equal(townOffer(g, at(g, 1), YES), null, 'after one report');
  g.reports.push({});
  assert.ok(townOffer(g, at(g, 0), YES), 'after two');
});
