// Where a station may go is decided in one place: the game's own check, which the Station tool shows and placeStation
// enforces. They must agree on every square, so the tool never says yes where building then fails, or the reverse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, placeStation, layTrack } from '../src/game.js';
import { stationProblem, canPlaceStation } from '../src/stations.js';
import { findBuildPath } from '../src/track.js';

const clone = g => structuredClone(g);

function sample(g, step = 3) {
  const out = [];
  for (let y = 0; y < g.world.h; y += step) for (let x = 0; x < g.world.w; x += step) out.push({ x, y });
  return out;
}

test('before your first station: the check says yes exactly where placeStation succeeds', () => {
  const g = createGame({ map: 'nl', vary: 'rules' });
  advance(g, 360 * 3); // a rival or two has built
  assert.ok(g.stations.some(s => s.owner !== 0), 'rivals have stations');
  for (const p of sample(g, 7)) {
    const why = stationProblem(g, p.x, p.y, 0);
    const r = placeStation(clone(g), p.x, p.y, 0);
    assert.equal(r.ok, !why, `(${p.x},${p.y}): check says ${why}, placing says ${r.error}`);
    if (why) assert.equal(r.error, why);
  }
});

test('with a station and a line: only on your track, and the same verdicts', () => {
  const g = createGame({ map: 'nl', vary: 'rules' });
  g.cash = 1e7;
  const [a, b] = g.world.cities.slice().sort((p, q) => q.size - p.size);
  const s = placeStation(g, a.x, a.y, 0).station;
  layTrack(g, findBuildPath(g.world, s, b, 0), 0);
  let yes = 0;
  for (const p of sample(g, 2)) {
    const why = stationProblem(g, p.x, p.y, 0);
    const r = placeStation(clone(g), p.x, p.y, 0);
    assert.equal(r.ok, !why, `(${p.x},${p.y}): check says ${why}, placing says ${r.error}`);
    if (why) assert.equal(r.error, why); else yes++;
  }
  assert.ok(yes > 0, 'somewhere along the line is buildable');
  assert.equal(stationProblem(g, 0, 0, 0) !== null, true);
});

test('a site check without the track rule, for railroads choosing where to build next', () => {
  const g = createGame({ map: 'nl', vary: 'rules' });
  const [a, b] = g.world.cities.slice().sort((p, q) => q.size - p.size);
  placeStation(g, a.x, a.y, 0);
  assert.equal(stationProblem(g, b.x, b.y, 0), 'Stations must be built on your track');
  assert.equal(canPlaceStation(g, b.x, b.y, 0), true, 'a fine site to build a line to');
  assert.equal(canPlaceStation(g, -1, 0, 0), false);
});
