// Rivals earn about what you would on the same network: so competition is real and their stock worth buying.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, buyTrain, availableLocos } from '../src/game.js';
import { takeOver } from '../src/stocks.js';
import { findTrainPath } from '../src/track.js';

const toYearEnd = g => { while (!(g.date.month === 11 && g.date.day >= 29)) advance(g, 1); };

// a rival's profit over a year, then yours on its network with one ordinary train per station
function compare(seed) {
  const g = createGame({ seed });
  advance(g, 360 * 6);
  const r = g.rivals[0];
  toYearEnd(g);
  const own = g.stations.filter(s => s.owner === r.id);
  const rival = r.revenueYear - r.costYear;
  advance(g, 2);
  r.stock.holders = { 0: 60000 };
  takeOver(g, r.id);
  g.cash = 1e7;
  const loco = availableLocos(g).at(-1).id;
  for (const a of own) {
    const near = own.filter(b => b !== a && findTrainPath(g.world, a, b, 0))
      .sort((x, y) => Math.hypot(x.x - a.x, x.y - a.y) - Math.hypot(y.x - a.x, y.y - a.y))[0];
    if (near) buyTrain(g, loco, ['passengers', 'mail', 'passengers'], [a.id, near.id]);
  }
  advance(g, 360);
  toYearEnd(g); advance(g, 2);
  return { rival, you: g.reports.at(-1).net, stations: own.length };
}

for (const seed of ['bench-a', 'bench-c']) {
  test(`a rival earns about what you would on its network (${seed})`, () => {
    const { rival, you, stations } = compare(seed);
    assert.ok(stations >= 4, 'it has a network');
    const ratio = rival / you;
    assert.ok(ratio > 0.6 && ratio < 1.6, `rival ${Math.round(rival)} vs you ${Math.round(you)}: ${ratio.toFixed(2)}`);
  });
}
