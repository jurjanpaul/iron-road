// Where a station may go is decided in one place: the game's own check, which the Station tool shows and placeStation
// enforces. They must agree on every square, so the tool never says yes where building then fails, or the reverse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, placeStation, layTrack } from '../src/game.js';
import { stationProblem, canPlaceStation } from '../src/stations.js';
import { findBuildPath } from '../src/track.js';
import { nameAll } from '../src/titles.js';

const clone = game => nameAll(structuredClone(game)); // (named again: a clone is plain)

function sample(game, step = 3) {
  const out = [];
  for (let y = 0; y < game.world.h; y += step) for (let x = 0; x < game.world.w; x += step) out.push({ x, y });
  return out;
}

test('before your first station: the check says yes exactly where placeStation succeeds', () => {
  const game = createGame({ map: 'nl', vary: 'rules' });
  advance(game, 360 * 3); // a rival or two has built
  assert.ok(game.stations.some(station => station.owner !== 0), 'rivals have stations');
  for (const point of sample(game, 7)) {
    const why = stationProblem(game, point.x, point.y, 0);
    const result = placeStation(clone(game), point.x, point.y, 0);
    assert.equal(result.ok, !why, `(${point.x},${point.y}): check says ${why}, placing says ${result.error}`);
    if (why) assert.equal(result.error, why);
  }
});

test('with a station and a line: only on your track, and the same verdicts', () => {
  const game = createGame({ map: 'nl', vary: 'rules' });
  game.cash = 1e7;
  const [biggest, next] = game.world.cities.slice().sort((p, q) => q.size - p.size);
  const station = placeStation(game, biggest.x, biggest.y, 0).station;
  layTrack(game, findBuildPath(game.world, station, next, 0), 0);
  let yes = 0;
  for (const point of sample(game, 3)) {
    const why = stationProblem(game, point.x, point.y, 0);
    const result = placeStation(clone(game), point.x, point.y, 0);
    assert.equal(result.ok, !why, `(${point.x},${point.y}): check says ${why}, placing says ${result.error}`);
    if (why) assert.equal(result.error, why); else yes++;
  }
  assert.ok(yes > 0, 'somewhere along the line is buildable');
  assert.equal(stationProblem(game, 0, 0, 0) !== null, true);
});

test('a site check without the track rule, for railroads choosing where to build next', () => {
  const game = createGame({ map: 'nl', vary: 'rules' });
  const [biggest, next] = game.world.cities.slice().sort((p, q) => q.size - p.size);
  placeStation(game, biggest.x, biggest.y, 0);
  assert.equal(stationProblem(game, next.x, next.y, 0), 'Stations must be built on your track');
  assert.equal(canPlaceStation(game, next.x, next.y, 0), true, 'a fine site to build a line to');
  assert.equal(canPlaceStation(game, -1, 0, 0), false);
});
