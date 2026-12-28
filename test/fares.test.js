// What a load pays, and what there is to carry: fares that taper with distance, each map's own fare level, and towns
// that bring traffic whatever their extent. (The balance of the game: see NOTES.md, Balance, and scripts/balance.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { revenueFor, fareDistance, fareIn, catchment, CARGO } from '../src/economy.js';
import { createGame, SCENARIOS } from '../src/game.js';
import { flatWorld, addCity } from '../src/world.js';
import { tileIndex } from '../src/grid.js';

// a prompt delivery in the first year: the fare before speed and era come into it (× 1.5 for being prompt)
const prompt = (cargo, squares, level) => revenueFor(cargo, squares, 0, 1830, 1830, level);

test('fares taper: the first ten squares of a journey pay 60% more a square than the rest', () => {
  assert.equal(fareDistance(5), 8);
  assert.equal(fareDistance(10), 16);
  assert.equal(fareDistance(20), 26);
  assert.equal(fareDistance(40), 46);
  assert.equal(prompt('passengers', 10), Math.round((CARGO.passengers.perTile * 0.175 * 16 * 1.5) / 10) * 10);
  // twice as far pays more, but less than twice as much; a short hop pays in proportion to its length
  assert.ok(prompt('mail', 40) > prompt('mail', 20) && prompt('mail', 40) < 2 * prompt('mail', 20));
  assert.ok(Math.abs(prompt('mail', 4) / prompt('mail', 8) - 0.5) < 0.01, 'no premium for the shortest hops');
});

test('the Dutch and European maps pay seven tenths of the fares of the others', () => {
  assert.equal(SCENARIOS.nl.fares, 0.7);
  assert.equal(SCENARIOS.eu.fares, 0.7);
  assert.equal(SCENARIOS.us.fares ?? 1, 1);
  assert.equal(SCENARIOS.gb.fares ?? 1, 1);
  assert.ok(Math.abs(prompt('passengers', 20, 0.7) / prompt('passengers', 20) - 0.7) < 0.01);
  const dutch = createGame({ map: 'nl' }), british = createGame({ map: 'gb' });
  british.date.year = dutch.date.year; british.startYear = dutch.startYear; // (the same era: only the map differs)
  assert.ok(Math.abs(fareIn(dutch, 'mail', 20, 10) / fareIn(british, 'mail', 20, 10) - 0.7) < 0.01);
});

// a town of `squares` squares in a row from (x, y), of this size
function town(world, x, y, size, squares = 1) {
  const city = addCity(world, { name: `Town ${world.cities.length}`, x, y, size });
  for (let k = 1; k < squares; k++) { world.cityAt[tileIndex(world, x + k, y)] = city.id; city.tiles.push([x + k, y]); }
  return city;
}
// what a station on such a town would have to carry
function townOf(squares, size) {
  const world = flatWorld(30, 9);
  town(world, 10, 4, size, squares);
  return catchment(world, 10 + Math.floor(squares / 2), 4, 4).supply;
}

test('a town brings traffic whatever its extent, and each of its squares adds some', () => {
  const village = townOf(1, 1), middling = townOf(5, 2), city = townOf(9, 3);
  // per town: 0.4 loads of passengers and 0.22 of mail a month; per square 0.15 and 0.08, by the size of the town
  assert.ok(Math.abs(village.passengers - (0.4 + 0.15 * 0.8)) < 1e-9, `village ${village.passengers}`);
  assert.ok(Math.abs(village.mail - (0.22 + 0.08 * 0.8)) < 1e-9);
  assert.ok(Math.abs(middling.passengers - (0.4 + 5 * 0.15 * 1.0)) < 1e-9, `town ${middling.passengers}`);
  assert.ok(Math.abs(city.passengers - (0.4 + 9 * 0.15 * 1.2)) < 1e-9, `city ${city.passengers}`);
  // a city is worth more than a village, but not ten times as much
  assert.ok(city.passengers > 3 * village.passengers && city.passengers < 5 * village.passengers);
});

test('a station that reaches two towns has the traffic of both', () => {
  const world = flatWorld(30, 9);
  town(world, 8, 4, 1);
  town(world, 12, 4, 1);
  const one = catchment(world, 8, 4, 2).supply.passengers, both = catchment(world, 10, 4, 2).supply.passengers;
  assert.ok(Math.abs(both - 2 * one) < 1e-9, `${both} for two towns, ${one} for one`);
});
