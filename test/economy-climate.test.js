// The economic climate, as in the original: Panic, Recession, Normal, Prosperity, Boom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, advance, nextBondRate, trackCost } from '../src/game.js';
import { CLIMATES, climate, NEXT_CLIMATE } from '../src/climate.js';

function line() {
  const w = flatWorld(60, 30);
  addCity(w, { name: 'Ash', x: 10, y: 10, size: 3 });
  addCity(w, { name: 'Birch', x: 30, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(g, 30, 10);
  return g;
}

test('five climates, from worst to best; a game starts in Normal times', () => {
  assert.deepEqual(Object.keys(CLIMATES), ['panic', 'recession', 'normal', 'prosperity', 'boom']);
  assert.equal(createGame({ world: flatWorld(10, 10) }).economy.state, 'normal');
});

test("the climate changes only along the original's paths, and every climate comes round", () => {
  assert.deepEqual(NEXT_CLIMATE, {
    panic: ['recession'], recession: ['panic', 'normal'], normal: ['recession', 'prosperity'],
    prosperity: ['boom', 'recession'], boom: ['panic'],
  });
  const g = createGame({ world: flatWorld(10, 10), seed: 'cycles' });
  const seen = new Set([g.economy.state]);
  let last = g.economy.state, changes = 0;
  for (let m = 0; m < 12 * 100; m++) {
    advance(g, 30);
    const now = g.economy.state;
    if (now !== last) { assert.ok(NEXT_CLIMATE[last].includes(now), `${last} → ${now}`); changes++; }
    seen.add(now); last = now;
  }
  assert.equal(seen.size, 5, 'all five in a century');
  assert.ok(changes >= 15 && changes <= 60, `${changes} changes in a century`);
});

test('a change of climate makes the newspaper', () => {
  const g = createGame({ world: flatWorld(10, 10), seed: 'news' });
  const start = g.economy.state;
  while (g.economy.state === start) advance(g, 30);
  assert.equal(g.news.at(-1).kind, 'economy');
  assert.match(g.news.at(-1).headline, new RegExp(CLIMATES[g.economy.state].name, 'i'));
});

test('good times bring more cargo; bad times less', () => {
  const waiting = state => {
    const g = line();
    g.economy.state = state;
    g.stations.forEach(s => (s.waiting = {}));
    advance(g, 30);
    return Object.values(g.stations[0].waiting).reduce((a, b) => a + b, 0);
  };
  assert.ok(waiting('boom') > waiting('normal') * 1.2 && waiting('panic') < waiting('normal') * 0.7);
});

test('track costs follow the climate: a third cheaper in a panic, a third dearer in a boom', () => {
  const g = line();
  const path = findBuildPath(g.world, { x: 10, y: 10 }, { x: 10, y: 25 });
  g.economy.state = 'normal'; const normal = trackCost(g, path);
  assert.equal(normal, path.cost);
  g.economy.state = 'panic'; assert.equal(trackCost(g, path), Math.round(path.cost * CLIMATES.panic.build));
  g.economy.state = 'boom'; assert.equal(trackCost(g, path), Math.round(path.cost * CLIMATES.boom.build));
  assert.ok(CLIMATES.panic.build < 0.7 && CLIMATES.boom.build > 1.3);
  const cash = g.cash;
  layTrack(g, path);
  assert.equal(cash - g.cash, Math.round(path.cost * CLIMATES.boom.build), 'and that is what is charged');
});

test('bonds are cheap in a boom (2% plus 1% per bond out) and dear in a panic (6% plus)', () => {
  const g = line();
  g.bondList = [];
  g.economy.state = 'boom'; assert.equal(nextBondRate(g), 0.02);
  g.economy.state = 'panic'; assert.equal(nextBondRate(g), 0.06);
  g.economy.state = 'normal'; assert.equal(nextBondRate(g), 0.04);
  g.bondList = [{ amount: 500000, rate: 0.05, issued: 1830 }];
  assert.equal(nextBondRate(g), 0.05, 'the starting bond, in normal times: as before');
});

test('share prices follow the mood of the market', () => {
  const g = line();
  g.economy.state = 'panic'; const low = climate(g).shares;
  g.economy.state = 'boom'; const high = climate(g).shares;
  assert.ok(low < 1 && high > 1);
});

import { fundamentalValue } from '../src/valuation.js';

test('…so the same railroad is worth more in a boom than in a panic', () => {
  const g = line();
  g.economy.state = 'panic'; const low = fundamentalValue(g, 0);
  g.economy.state = 'boom'; const high = fundamentalValue(g, 0);
  assert.ok(high > low * 1.5, `${low} → ${high}`);
});

test('a climate lasts at least six months', () => {
  for (const seed of ['cycles', 'news', 'short-a', 'short-b']) {
    const g = createGame({ world: flatWorld(10, 10), seed });
    let last = g.economy.state, months = 0;
    for (let m = 0; m < 12 * 100; m++) {
      advance(g, 30);
      months++;
      if (g.economy.state !== last) {
        assert.ok(months >= 6, `${seed}: ${last} lasted only ${months} months`);
        last = g.economy.state; months = 0;
      }
    }
  }
});
