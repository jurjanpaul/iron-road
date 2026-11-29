// The same game, every time: a fixed ten-year game on two maps (a line, a train, rivals building and fighting) must
// end in exactly the same state. Guards refactoring. When a rule is changed on purpose the state changes too: then
// check the change is the one intended and put the new fingerprints (from the failure message) below.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createGame, advance, placeStation, buyTrain, availableLocos, layTrack, stationsOf } from '../src/game.js';
import { findBuildPath } from '../src/track.js';

const EXPECTED = {
  'snap-a': '8792602df0d13040', // the generated test map
  'snap-b': 'bd666c71485dc45f', // Great Britain (with its own economy since December 2026, fertiliser and suppliers beside its mills: 87041e21f084df7a before)
};

function tenYears(seed, map) {
  const g = createGame(map ? { map, vary: seed } : { seed, w: 110, h: 72 });
  const [a, b] = g.world.cities.slice().sort((p, q) => q.size - p.size);
  placeStation(g, a.x, a.y);
  layTrack(g, findBuildPath(g.world, a, b));
  placeStation(g, b.x, b.y);
  buyTrain(g, availableLocos(g)[0].id, ['mail', 'passengers'], stationsOf(g, 0).map(s => s.id));
  advance(g, 360 * 10);
  return g;
}

// a fingerprint of everything that matters: money, date, stations, trains, rivals, news, shares, track
function fingerprint(g) {
  const state = JSON.stringify(
    { cash: g.cash, date: g.date, stations: g.stations, trains: g.trains.map(({ path, ...t }) => t), rivals: g.rivals, news: g.news, stock: g.stock,
      track: Array.from(g.world.track), owner: Array.from(g.world.trackOwner) },
    (k, v) => (v instanceof Set ? [...v] : v instanceof Map ? [...v] : typeof v === 'number' ? +v.toFixed(6) : v));
  return createHash('sha256').update(state).digest('hex').slice(0, 16);
}

for (const [seed, map] of [['snap-a', undefined], ['snap-b', 'gb']]) {
  test(`ten years of the ${map ?? 'test'} map come out the same (${seed})`, () => {
    const g = tenYears(seed, map);
    assert.ok(g.rivals.length >= 2 && g.stations.length >= 10, 'a game with rivals in it');
    assert.equal(fingerprint(g), EXPECTED[seed], `the game came out differently. Intended? Then put '${fingerprint(g)}' for ${seed} in EXPECTED`);
  });
}
