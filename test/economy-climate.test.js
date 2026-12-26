// The economic climate, as in the original: Panic, Recession, Normal, Prosperity, Boom.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, advance, nextBondRate, trackCost } from '../src/game.js';
import { CLIMATES, climate, NEXT_CLIMATE } from '../src/climate.js';
import { english } from '../src/lang/index.js';

function line() {
  const world = flatWorld(60, 30);
  addCity(world, { name: 'Ash', x: 10, y: 10, size: 3 });
  addCity(world, { name: 'Birch', x: 30, y: 10, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  placeStation(game, 30, 10);
  return game;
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
  const game = createGame({ world: flatWorld(10, 10), seed: 'cycles' });
  const seen = new Set([game.economy.state]);
  let last = game.economy.state, changes = 0;
  for (let month = 0; month < 12 * 100; month++) {
    advance(game, 30);
    const now = game.economy.state;
    if (now !== last) { assert.ok(NEXT_CLIMATE[last].includes(now), `${last} → ${now}`); changes++; }
    seen.add(now); last = now;
  }
  assert.equal(seen.size, 5, 'all five in a century');
  assert.ok(changes >= 15 && changes <= 60, `${changes} changes in a century`);
});

test('a change of climate makes the newspaper', () => {
  const game = createGame({ world: flatWorld(10, 10), seed: 'news' });
  const start = game.economy.state;
  while (game.economy.state === start) advance(game, 30);
  assert.equal(game.news.at(-1).kind, 'economy');
  assert.match(game.news.at(-1).headline, new RegExp(english.say(`climates.${game.economy.state}`), 'i'));
});

test('good times bring more cargo; bad times less', () => {
  const waiting = state => {
    const game = line();
    game.economy.state = state;
    game.stations.forEach(station => (station.waiting = {}));
    advance(game, 30);
    return Object.values(game.stations[0].waiting).reduce((a, b) => a + b, 0);
  };
  assert.ok(waiting('boom') > waiting('normal') * 1.2 && waiting('panic') < waiting('normal') * 0.7);
});

test('track costs follow the climate: a third cheaper in a panic, a third dearer in a boom', () => {
  const game = line();
  const path = findBuildPath(game.world, { x: 10, y: 10 }, { x: 10, y: 25 });
  game.economy.state = 'normal'; const normal = trackCost(game, path);
  assert.equal(normal, path.cost);
  game.economy.state = 'panic'; assert.equal(trackCost(game, path), Math.round(path.cost * CLIMATES.panic.build));
  game.economy.state = 'boom'; assert.equal(trackCost(game, path), Math.round(path.cost * CLIMATES.boom.build));
  assert.ok(CLIMATES.panic.build < 0.7 && CLIMATES.boom.build > 1.3);
  const cash = game.cash;
  layTrack(game, path);
  assert.equal(cash - game.cash, Math.round(path.cost * CLIMATES.boom.build), 'and that is what is charged');
});

test('bonds are cheap in a boom (2% plus 1% per bond out) and dear in a panic (6% plus)', () => {
  const game = line();
  game.bondList = [];
  game.economy.state = 'boom'; assert.equal(nextBondRate(game), 0.02);
  game.economy.state = 'panic'; assert.equal(nextBondRate(game), 0.06);
  game.economy.state = 'normal'; assert.equal(nextBondRate(game), 0.04);
  game.bondList = [{ amount: 500000, rate: 0.05, issued: 1830 }];
  assert.equal(nextBondRate(game), 0.05, 'the starting bond, in normal times: as before');
});

test('share prices follow the mood of the market', () => {
  const game = line();
  game.economy.state = 'panic'; const low = climate(game).shares;
  game.economy.state = 'boom'; const high = climate(game).shares;
  assert.ok(low < 1 && high > 1);
});

import { fundamentalValue } from '../src/valuation.js';

test('…so the same railroad is worth more in a boom than in a panic', () => {
  const game = line();
  game.economy.state = 'panic'; const low = fundamentalValue(game, 0);
  game.economy.state = 'boom'; const high = fundamentalValue(game, 0);
  assert.ok(high > low * 1.5, `${low} → ${high}`);
});

test('a climate lasts at least six months', () => {
  for (const seed of ['cycles', 'news', 'short-a', 'short-b']) {
    const game = createGame({ world: flatWorld(10, 10), seed });
    let last = game.economy.state, months = 0;
    for (let month = 0; month < 12 * 100; month++) {
      advance(game, 30);
      months++;
      if (game.economy.state !== last) {
        assert.ok(months >= 6, `${seed}: ${last} lasted only ${months} months`);
        last = game.economy.state; months = 0;
      }
    }
  }
});
