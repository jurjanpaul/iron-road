// News that asks something of you now is marked urgent, with the place to show: a rate war you are in, a rival
// buying into your railroad, a priority shipment. (The screen shows it at once, over any dialog, and waits.)
// A new engine on the market is news too: an advertisement, not urgent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, placeStation, layTrack, availableLocos } from '../src/game.js';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { startRateWar } from '../src/ratewars.js';
import { offerPriority } from '../src/priority.js';
import { addRival } from '../src/rivals.js';

function line() {
  const w = flatWorld(70, 12);
  addCity(w, { name: 'Ash', x: 3, y: 3 }); addCity(w, { name: 'Cedar', x: 64, y: 3 });
  const g = createGame({ world: w });
  placeStation(g, 3, 5);
  layTrack(g, findBuildPath(g.world, { x: 3, y: 5 }, { x: 64, y: 5 }));
  placeStation(g, 64, 5);
  g.cash = 5e6;
  return g;
}

test('a priority shipment: urgent, shown at the station where it waits', () => {
  const g = line();
  offerPriority(g, { cargo: 'mail', from: 0, to: 1 });
  const n = g.news.at(-1);
  assert.equal(n.kind, 'priority');
  assert.equal(n.urgent, true);
  assert.deepEqual(n.show, { station: 0 });
});

test('a rate war you are in: urgent, shown at the contested station; one between rivals: not', () => {
  const g = line();
  const r = addRival(g);
  startRateWar(g, g.stations[1], r.id);
  const n = g.news.at(-1);
  assert.equal(n.kind, 'ratewar');
  assert.equal(n.urgent, true);
  assert.deepEqual(n.show, { station: 1 });
  const s = addRival(g);
  g.stations[0].owner = r.id;
  startRateWar(g, g.stations[0], s.id);
  assert.ok(!g.news.at(-1).urgent, 'not yours: not urgent');
  // the end of a war: not urgent
  assert.ok(g.news.filter(x => /is over|wins/.test(x.headline)).every(x => !x.urgent));
});

test('a rival buying into your railroad: urgent, shown in the stock market', () => {
  const g = line();
  const r = addRival(g);
  r.cash = 0;
  g.stock.holders = { [r.id]: Math.ceil(g.stock.shares * 0.26) };
  advance(g, 30);
  const n = g.news.find(x => x.kind === 'threat');
  assert.ok(n, 'warned');
  assert.equal(n.urgent, true);
  assert.deepEqual(n.show, { stocks: true });
});

test('a new engine on the market: news (an advertisement), not urgent; none for those there from the start', () => {
  const g = createGame({ map: 'gb' });
  const start = availableLocos(g).map(l => l.id), next = g.scenario.locos.find(l => l.year > g.date.year);
  assert.equal(g.news.filter(n => n.kind === 'engine').length, 0, 'none at the start');
  while (g.date.year < next.year) advance(g, 30);
  advance(g, 30);
  const ads = g.news.filter(n => n.kind === 'engine');
  assert.equal(ads.length, g.scenario.locos.filter(l => l.year > Math.min(...start.map(id => g.scenario.locos.find(x => x.id === id).year)) && l.year <= g.date.year && !start.includes(l.id)).length);
  const ad = ads.find(n => n.loco === next.id);
  assert.ok(ad, `the ${next.name}`);
  assert.match(ad.headline, new RegExp(next.name));
  assert.ok(!ad.urgent);
});
