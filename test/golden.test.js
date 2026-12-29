// The same game, every time: a fixed ten-year game on two maps (a line, a train, rivals building and fighting) must
// end in exactly the same state. Guards refactoring. When a rule is changed on purpose the state changes too: then
// check the change is the one intended and put the new fingerprints (from the failure message) below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGame, advance, placeStation, buyTrain, availableLocos, layTrack, stationsOf } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { sayDate } from '../src/lang/index.js';

const EXPECTED = {
  // (the balance of December 2026: tapering fares at a lower level, towns that bring traffic whatever their extent, rivals
  // carrying more of less, priority fees by the square (2,000), stockholders who forgive a slip of less than a tenth)
  'snap-a': '8798c748cad6fe4c', // the generated test map
  'snap-b': 'b0283d3b2ae56e12', // Great Britain
};

function tenYears(seed, map) {
  const game = createGame(map ? { map, vary: seed } : { seed, w: 110, h: 72 });
  const [biggest, next] = game.world.cities.slice().sort((p, q) => q.size - p.size);
  placeStation(game, biggest.x, biggest.y);
  layTrack(game, findBuildPath(game.world, biggest, next));
  placeStation(game, next.x, next.y);
  buyTrain(game, availableLocos(game)[0].id, ['mail', 'passengers'], stationsOf(game, 0).map(station => station.id));
  advance(game, 360 * 10);
  return game;
}

// a train as it was kept before its wagons and their loads became one list (cars, cargo), so that change, which
// changed nothing in the game, left the fingerprints as they were
// (and before its route became a list of stops, each { station }: stops, the stations' ids)
const asBefore = train => Object.fromEntries(Object.entries(train).flatMap(([key, value]) => (key === 'wagons' ? [['cars', value.map(wagon => wagon.type)], ['cargo', value.map(wagon => wagon.load)]] : key === 'route' ? [['stops', value.map(stop => stop.station)]] : [[key, value]])));
// (and before things had titles: stations and trains by name, news in words, dates in words: titles.js)
const stationBefore = station => Object.fromEntries(Object.entries(station).map(([key, value]) => (key === 'title' ? ['name', station.name] : key === 'built' ? [key, sayDate(value)] : [key, value])));
const newsBefore = ({ id, date, text, facts, kind, ...extra }, k, all) => ({ id, date: sayDate(date), headline: all[k].headline, body: all[k].body, kind, ...extra });
// a fingerprint of everything that matters: money, date, stations, trains, rivals, news, shares, track
function fingerprint(game) {
  const state = JSON.stringify(
    { cash: game.cash, date: game.date, stations: game.stations.map(stationBefore), trains: game.trains.map(({ path, id, ...train }, k) => ({ id, name: game.trains[k].name, ...asBefore(train) })), rivals: game.rivals, news: game.news.map(newsBefore), stock: game.stock,
      track: Array.from(game.world.track), owner: Array.from(game.world.trackOwner) },
    (key, value) => (value instanceof Set ? [...value] : value instanceof Map ? [...value] : typeof value === 'number' ? +value.toFixed(6) : value));
  return createHash('sha256').update(state).digest('hex').slice(0, 16);
}

for (const [seed, map] of [['snap-a', undefined], ['snap-b', 'gb']]) {
  test(`ten years of the ${map ?? 'test'} map come out the same (${seed})`, () => {
    const game = tenYears(seed, map);
    assert.ok(game.rivals.length >= 2 && game.stations.length >= 10, 'a game with rivals in it');
    assert.equal(fingerprint(game), EXPECTED[seed], `the game came out differently. Intended? Then put '${fingerprint(game)}' for ${seed} in EXPECTED`);
  });
}
