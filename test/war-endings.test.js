// A rate war you start never ends without a word, and is not ended by one of your stations changing hands or by your
// taking over another railroad: your side of it is your railroad, from whichever of its stations is nearest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, layTrack, callable, buyTrain, availableLocos, routeOf, bookValue, standsAt } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { takeOver } from '../src/takeover.js';
import { dissolveRival } from '../src/rivals.js';
import { tileIndexOf } from '../src/grid.js';
import { stationNear } from './helpers.js';

// a rival's station in Maastricht with its line to Aken, your station at Sittard, and your track laid into theirs
function stage() {
  const game = createGame({ map: 'nl', vary: 'war' });
  advance(game, 360 * 3); // (rivals come along)
  const world = game.world, city = name => world.cities.find(city => city.name === name);
  const st = (town, owner) => stationNear(game, town, owner);
  const rival = game.rivals[0];
  rival.cash = 1e7;
  const others = game.stations.filter(station => station.owner === rival.id); others.forEach(station => (station.owner = -9));
  const maas = st(city('Maastricht'), rival.id); others.forEach(station => (station.owner = rival.id));
  layTrack(game, findBuildPath(world, maas, city('Aken'), rival.id), rival.id);
  game.cash = 1e7;
  const sittard = st(city('Sittard'), 0);
  const laid = layTrack(game, findBuildPath(world, sittard, maas, 0), 0);
  assert.ok(laid.rateWar, 'a rate war over Maastricht');
  return { game, rival, maas, sittard, st, city };
}
const war = (game, maas) => game.rateWars.find(candidate => candidate.stations[1] === maas.id);
const month = (game, months = 1) => { const seen = game.news.length; advance(game, 30 * months); return game.news.slice(seen).map(item => item.headline + ' ' + item.body); };

test('your station the war was fought from changes hands: the war goes on from your next nearest', () => {
  const { game, rival, maas, sittard, st, city } = stage();
  const mine = game.stations.filter(station => station.owner === 0); mine.forEach(station => (station.owner = -9));
  const heerlen = st(city('Heerlen'), 0); mine.forEach(station => (station.owner = 0)); // another station of yours, nearby
  sittard.owner = rival.id; // lost to them, say, in another fight
  month(game);
  assert.ok(war(game, maas), 'still at war');
  assert.equal(war(game, maas).stations[0], heerlen.id, 'fought from Heerlen now');
  assert.ok(callable(game, maas), 'Maastricht still on your list');
});

test('taking over another railroad, nearer than yours, leaves the war over Maastricht be', () => {
  const { game, rival, maas } = stage();
  const other = game.rivals.find(candidate => candidate.active && candidate.id !== rival.id);
  assert.ok(other, 'another railroad');
  other.stock.holders = { 0: other.stock.shares };
  assert.ok(takeOver(game, other.id).ok);
  for (let k = 0; k < 3; k++) { month(game); assert.ok(war(game, maas) && callable(game, maas), `month ${k + 1}: still at war, Maastricht on your list`); }
});

test('coming to control the railroad you are fighting makes peace, with the news, and your trains stop calling there', () => {
  const { game, rival, maas, sittard } = stage();
  const train = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [sittard.id, maas.id]);
  assert.ok(train.ok, train.error);
  rival.stock.holders = { 0: Math.ceil(rival.stock.shares * 0.6), [rival.id]: rival.stock.shares - Math.ceil(rival.stock.shares * 0.6) };
  const news = month(game);
  assert.equal(war(game, maas), undefined, 'peace');
  assert.ok(news.some(line => /rate war in Maastricht is over/i.test(line) && /control/i.test(line)), news.join(' | '));
  assert.ok(!routeOf(train.train).includes(maas.id), 'no longer calls at their station');
});

test('a war over a station that has become yours ends, with the news', () => {
  const { game, maas } = stage();
  maas.owner = 0;
  const news = month(game);
  assert.equal(war(game, maas), undefined);
  assert.ok(news.some(line => /rate war in Maastricht is over/i.test(line)), news.join(' | '));
});

test('a war with no station left to fight from ends, with the news', () => {
  const { game, rival, maas } = stage();
  for (const station of game.stations) if (station.owner === 0) station.owner = rival.id === 1 ? 2 : 1;
  const news = month(game);
  assert.equal(war(game, maas), undefined);
  assert.ok(news.some(line => /rate war in Maastricht is over/i.test(line)), news.join(' | '));
});

test('taking over the railroad you are fighting ends the war, with the news, and its station is yours', () => {
  const { game, rival, maas } = stage();
  rival.stock.holders = { 0: rival.stock.shares };
  const seen = game.news.length;
  assert.ok(takeOver(game, rival.id).ok);
  const news = game.news.slice(seen).map(item => item.headline + ' ' + item.body);
  assert.equal(war(game, maas), undefined);
  assert.equal(maas.owner, 0);
  assert.ok(news.some(line => /rate war in Maastricht is over/i.test(line)), news.join(' | '));
});

// A rival dissolved in the middle of a rate war forfeits it: the other side wins at once, taking or keeping the station.
test('a rival dissolved while you challenge its station: you win, the station is yours and your trains go on calling there', () => {
  const { game, rival, maas, sittard } = stage();
  const train = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [sittard.id, maas.id]);
  assert.ok(train.ok, train.error);
  advance(game, 5);
  const before = bookValue(game), seen = game.news.length;
  dissolveRival(game, rival);
  const news = game.news.slice(seen).map(item => item.headline + ' ' + item.body);
  assert.equal(war(game, maas), undefined, 'the war is over');
  assert.equal(maas.owner, 0, 'Maastricht is yours');
  assert.ok(!maas.gone, 'still on the map');
  assert.equal(game.world.stationAt[tileIndexOf(game.world, maas)], maas.id);
  assert.equal(bookValue(game) - before, maas.cost, 'on your books at what it cost');
  assert.ok(news.some(line => new RegExp(`${game.company} wins the rate war in Maastricht`).test(line) && new RegExp(`${rival.name} has been dissolved`).test(line)), news.join(' | '));
  assert.ok(!news.some(line => /rate war in Maastricht is over/i.test(line)), 'one word on it: the win');
  assert.deepEqual(routeOf(train.train), [sittard.id, maas.id]);
  let called = false;
  for (let day = 0; day < 60; day += 0.5) { advance(game, 0.5); if (train.train.state !== 'moving' && standsAt(game, train.train)?.id === maas.id) called = true; }
  assert.notEqual(train.train.state, 'stuck', 'running');
  assert.ok(called, 'calling at Maastricht');
});

test('a rival dissolved while it challenges your station: you keep it, its line into it gone', () => {
  const { game, rival, sittard, st } = stage();
  game.rateWars = [];
  // theirs: a station in a town near Sittard, with a line laid into Sittard
  const near = game.world.cities.filter(city => city.name !== 'Maastricht' && city.name !== 'Sittard').sort((a, b) => Math.hypot(a.x - sittard.x, a.y - sittard.y) - Math.hypot(b.x - sittard.x, b.y - sittard.y));
  let laid = null;
  for (const city of near.slice(0, 6)) {
    let theirs; try { theirs = st(city, rival.id); } catch { continue; }
    const path = findBuildPath(game.world, theirs, sittard, rival.id);
    if (path && (laid = layTrack(game, path, rival.id)).ok) break;
  }
  assert.ok(laid.rateWar, 'they challenge Sittard');
  const seen = game.news.length;
  dissolveRival(game, rival);
  const news = game.news.slice(seen).map(item => item.headline + ' ' + item.body);
  assert.equal(war(game, sittard), undefined);
  assert.equal(sittard.owner, 0, 'Sittard stays yours');
  assert.ok(news.some(line => new RegExp(`${game.company} wins the rate war in Sittard`).test(line) && new RegExp(`${rival.name} has been dissolved`).test(line)), news.join(' | '));
  assert.ok(!game.world.trackOwner.includes(rival.id), 'nothing of theirs left');
});
