// A company's main station: the one of its stations that has earned it the most (at first, before anything is
// earned, its oldest). Company names link to it, so a name tells you where that railroad is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBuildPath, buildPath } from '../src/track.js';
import { createGame, placeStation, buyTrain, advance, availableLocos, mainStation } from '../src/game.js';

const own = (game, owner) => game.stations.filter(station => station.owner === owner);

test('before anything is earned, the main station is the oldest', () => {
  const game = createGame({ seed: 'main' });
  assert.equal(mainStation(game, 0), null, 'no station, no main station');
  const [city] = game.world.cities;
  placeStation(game, city.x, city.y);
  assert.equal(mainStation(game, 0), game.stations[0]);
});

test("your stations earn what your trains deliver, half at each end, and the best earner is your main station", () => {
  const game = createGame({ seed: 'e2e' });
  const cs = game.world.cities;
  let best = null;
  for (const city of cs) for (const other of cs) { const distance = Math.hypot(city.x - other.x, city.y - other.y); if (city !== other && distance > 12 && distance < 25 && (!best || distance < best.distance)) best = { city, other, distance }; }
  const { city: from, other: to } = best;
  placeStation(game, from.x, from.y);
  const path = findBuildPath(game.world, from, to);
  buildPath(game.world, path);
  placeStation(game, to.x, to.y);
  buyTrain(game, availableLocos(game)[0].id, ['mail', 'passengers', 'passengers'], game.stations.map(station => station.id));
  advance(game, 400);
  const [first, second] = game.stations;
  assert.ok(game.revenueTotal > 0);
  assert.ok(Math.abs(first.earned + second.earned - game.revenueTotal) < 1, `all of it, at the stations: ${first.earned} + ${second.earned} = ${game.revenueTotal}`);
  assert.ok(first.earned > 0 && second.earned > 0, 'both ends');
  assert.equal(mainStation(game, 0), first.earned >= second.earned ? first : second);
});

// a game left to run: rivals build and earn
const game = createGame({ seed: 'rivalry', w: 110, h: 72 });
advance(game, 360 * 5);

test("a rival's stations earn what its unseen trains carry, and its best earner is its main station", () => {
  for (const rival of game.rivals) {
    const stations = own(game, rival.id);
    if (stations.length < 2) continue;
    assert.ok(stations.some(station => station.earned > 0), `${rival.name}'s stations earn`);
    const top = Math.max(...stations.map(station => station.earned ?? 0));
    assert.equal(mainStation(game, rival.id).earned ?? 0, top, rival.name);
  }
});

test('a company that loses its main station gets another; one with no station has none', () => {
  const rival = game.rivals.find(candidate => own(game, candidate.id).length >= 2);
  const main = mainStation(game, rival.id);
  main.owner = 0; // lost (taken in a rate war)
  const next = mainStation(game, rival.id);
  assert.ok(next && next !== main && next.owner === rival.id, 'another of its stations');
  for (const station of own(game, rival.id)) station.owner = 0;
  assert.equal(mainStation(game, rival.id), null);
});

test('ties go to the oldest station', () => {
  const secondGame = createGame({ seed: 'main' });
  const [city] = secondGame.world.cities;
  placeStation(secondGame, city.x, city.y);
  secondGame.stations.push({ ...secondGame.stations[0], id: 1, earned: 0 });
  secondGame.stations[0].earned = 0;
  assert.equal(mainStation(secondGame, 0), secondGame.stations[0]);
  secondGame.stations[1].earned = 10;
  assert.equal(mainStation(secondGame, 0), secondGame.stations[1]);
});
