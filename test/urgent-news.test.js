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
  const world = flatWorld(70, 12);
  addCity(world, { name: 'Ash', x: 3, y: 3 }); addCity(world, { name: 'Cedar', x: 64, y: 3 });
  const game = createGame({ world });
  placeStation(game, 3, 5);
  layTrack(game, findBuildPath(game.world, { x: 3, y: 5 }, { x: 64, y: 5 }));
  placeStation(game, 64, 5);
  game.cash = 5e6;
  return game;
}

test('a priority shipment: urgent, shown at the station where it waits', () => {
  const game = line();
  offerPriority(game, { cargo: 'mail', from: 0, to: 1 });
  const item = game.news.at(-1);
  assert.equal(item.kind, 'priority');
  assert.equal(item.urgent, true);
  assert.deepEqual(item.show, { station: 0 });
});

test('a rate war you are in: urgent, shown at the contested station; one between rivals: not', () => {
  const game = line();
  const rival = addRival(game);
  startRateWar(game, game.stations[1], rival.id);
  const item = game.news.at(-1);
  assert.equal(item.kind, 'ratewar');
  assert.equal(item.urgent, true);
  assert.deepEqual(item.show, { station: 1 });
  const other = addRival(game);
  game.stations[0].owner = rival.id;
  startRateWar(game, game.stations[0], other.id);
  assert.ok(!game.news.at(-1).urgent, 'not yours: not urgent');
  // the end of a war: not urgent
  assert.ok(game.news.filter(item => /is over|wins/.test(item.headline)).every(item => !item.urgent));
});

test('a rival buying into your railroad: urgent, shown in the stock market', () => {
  const game = line();
  const rival = addRival(game);
  rival.cash = 0;
  game.stock.holders = { [rival.id]: Math.ceil(game.stock.shares * 0.26) };
  advance(game, 30);
  const item = game.news.find(candidate => candidate.kind === 'threat');
  assert.ok(item, 'warned');
  assert.equal(item.urgent, true);
  assert.deepEqual(item.show, { stocks: true });
});

test('a new engine on the market: news (an advertisement), not urgent; none for those there from the start', () => {
  const game = createGame({ map: 'gb' });
  const start = availableLocos(game).map(loco => loco.id), next = game.scenario.locos.find(loco => loco.year > game.date.year);
  assert.equal(game.news.filter(item => item.kind === 'engine').length, 0, 'none at the start');
  while (game.date.year < next.year) advance(game, 30);
  advance(game, 30);
  const ads = game.news.filter(item => item.kind === 'engine');
  assert.equal(ads.length, game.scenario.locos.filter(loco => loco.year > Math.min(...start.map(id => game.scenario.locos.find(candidate => candidate.id === id).year)) && loco.year <= game.date.year && !start.includes(loco.id)).length);
  const ad = ads.find(item => item.loco === next.id);
  assert.ok(ad, `the ${next.name}`);
  assert.match(ad.headline, new RegExp(next.name));
  assert.ok(!ad.urgent);
});
