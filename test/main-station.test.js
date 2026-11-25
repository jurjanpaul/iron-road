// A company's main station: the one of its stations that has earned it the most (at first, before anything is
// earned, its oldest). Company names link to it, so a name tells you where that railroad is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBuildPath, buildPath } from '../src/track.js';
import { createGame, placeStation, buyTrain, advance, availableLocos, mainStation } from '../src/game.js';

const own = (g, owner) => g.stations.filter(s => s.owner === owner);

test('before anything is earned, the main station is the oldest', () => {
  const g = createGame({ seed: 'main' });
  assert.equal(mainStation(g, 0), null, 'no station, no main station');
  const [a] = g.world.cities;
  placeStation(g, a.x, a.y);
  assert.equal(mainStation(g, 0), g.stations[0]);
});

test("your stations earn what your trains deliver, half at each end, and the best earner is your main station", () => {
  const g = createGame({ seed: 'e2e' });
  const cs = g.world.cities;
  let best = null;
  for (const a of cs) for (const b of cs) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (a !== b && d > 12 && d < 25 && (!best || d < best.d)) best = { a, b, d }; }
  const { a, b } = best;
  placeStation(g, a.x, a.y);
  const path = findBuildPath(g.world, a, b);
  buildPath(g.world, path);
  placeStation(g, b.x, b.y);
  buyTrain(g, availableLocos(g)[0].id, ['mail', 'passengers', 'passengers'], g.stations.map(s => s.id));
  advance(g, 400);
  const [A, B] = g.stations;
  assert.ok(g.revenueTotal > 0);
  assert.ok(Math.abs(A.earned + B.earned - g.revenueTotal) < 1, `all of it, at the stations: ${A.earned} + ${B.earned} = ${g.revenueTotal}`);
  assert.ok(A.earned > 0 && B.earned > 0, 'both ends');
  assert.equal(mainStation(g, 0), A.earned >= B.earned ? A : B);
});

// a game left to run: rivals build and earn
const g = createGame({ seed: 'rivalry', w: 110, h: 72 });
advance(g, 360 * 5);

test("a rival's stations earn what its unseen trains carry, and its best earner is its main station", () => {
  for (const r of g.rivals) {
    const stations = own(g, r.id);
    if (stations.length < 2) continue;
    assert.ok(stations.some(s => s.earned > 0), `${r.name}'s stations earn`);
    const top = Math.max(...stations.map(s => s.earned ?? 0));
    assert.equal(mainStation(g, r.id).earned ?? 0, top, r.name);
  }
});

test('a company that loses its main station gets another; one with no station has none', () => {
  const r = g.rivals.find(r => own(g, r.id).length >= 2);
  const main = mainStation(g, r.id);
  main.owner = 0; // lost (taken in a rate war)
  const next = mainStation(g, r.id);
  assert.ok(next && next !== main && next.owner === r.id, 'another of its stations');
  for (const s of own(g, r.id)) s.owner = 0;
  assert.equal(mainStation(g, r.id), null);
});

test('ties go to the oldest station', () => {
  const h = createGame({ seed: 'main' });
  const [a] = h.world.cities;
  placeStation(h, a.x, a.y);
  h.stations.push({ ...h.stations[0], id: 1, earned: 0 });
  h.stations[0].earned = 0;
  assert.equal(mainStation(h, 0), h.stations[0]);
  h.stations[1].earned = 10;
  assert.equal(mainStation(h, 0), h.stations[1]);
});
