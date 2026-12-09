// A rate war you start never ends without a word, and is not ended by one of your stations changing hands or by your
// taking over another railroad: your side of it is your railroad, from whichever of its stations is nearest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advance, placeStation, layTrack, callable, buyTrain, availableLocos, routeOf, bookValue, standsAt } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { takeOver } from '../src/takeover.js';
import { dissolveRival } from '../src/rivals.js';

// a rival's station in Maastricht with its line to Aken, your station at Sittard, and your track laid into theirs
function stage() {
  const g = createGame({ map: 'nl', vary: 'war' });
  advance(g, 360 * 3); // (rivals come along)
  const w = g.world, city = n => w.cities.find(c => c.name === n);
  const st = (c, owner) => { for (let r = 0; r < 4; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const s = placeStation(g, c.x + dx, c.y + dy, owner); if (s.ok) return s.station; } throw new Error(`no site near ${c.name}`); };
  const x = g.rivals[0];
  x.cash = 1e7;
  const others = g.stations.filter(s => s.owner === x.id); others.forEach(s => (s.owner = -9));
  const maas = st(city('Maastricht'), x.id); others.forEach(s => (s.owner = x.id));
  layTrack(g, findBuildPath(w, maas, city('Aken'), x.id), x.id);
  g.cash = 1e7;
  const sittard = st(city('Sittard'), 0);
  const laid = layTrack(g, findBuildPath(w, sittard, maas, 0), 0);
  assert.ok(laid.rateWar, 'a rate war over Maastricht');
  return { g, x, maas, sittard, st, city };
}
const war = (g, maas) => g.rateWars.find(w => w.stations[1] === maas.id);
const month = (g, n = 1) => { const seen = g.news.length; advance(g, 30 * n); return g.news.slice(seen).map(h => h.headline + ' ' + h.body); };

test('your station the war was fought from changes hands: the war goes on from your next nearest', () => {
  const { g, x, maas, sittard, st, city } = stage();
  const mine = g.stations.filter(s => s.owner === 0); mine.forEach(s => (s.owner = -9));
  const heerlen = st(city('Heerlen'), 0); mine.forEach(s => (s.owner = 0)); // another station of yours, nearby
  sittard.owner = x.id; // lost to them, say, in another fight
  month(g);
  assert.ok(war(g, maas), 'still at war');
  assert.equal(war(g, maas).stations[0], heerlen.id, 'fought from Heerlen now');
  assert.ok(callable(g, maas), 'Maastricht still on your list');
});

test('taking over another railroad, nearer than yours, leaves the war over Maastricht be', () => {
  const { g, x, maas } = stage();
  const y = g.rivals.find(r => r.active && r.id !== x.id);
  assert.ok(y, 'another railroad');
  y.stock.holders = { 0: y.stock.shares };
  assert.ok(takeOver(g, y.id).ok);
  for (let k = 0; k < 3; k++) { month(g); assert.ok(war(g, maas) && callable(g, maas), `month ${k + 1}: still at war, Maastricht on your list`); }
});

test('coming to control the railroad you are fighting makes peace, with the news, and your trains stop calling there', () => {
  const { g, x, maas, sittard } = stage();
  const t = buyTrain(g, availableLocos(g)[0].id, ['passengers'], [sittard.id, maas.id]);
  assert.ok(t.ok, t.error);
  x.stock.holders = { 0: Math.ceil(x.stock.shares * 0.6), [x.id]: x.stock.shares - Math.ceil(x.stock.shares * 0.6) };
  const news = month(g);
  assert.equal(war(g, maas), undefined, 'peace');
  assert.ok(news.some(n => /rate war in Maastricht is over/i.test(n) && /control/i.test(n)), news.join(' | '));
  assert.ok(!routeOf(t.train).includes(maas.id), 'no longer calls at their station');
});

test('a war over a station that has become yours ends, with the news', () => {
  const { g, maas } = stage();
  maas.owner = 0;
  const news = month(g);
  assert.equal(war(g, maas), undefined);
  assert.ok(news.some(n => /rate war in Maastricht is over/i.test(n)), news.join(' | '));
});

test('a war with no station left to fight from ends, with the news', () => {
  const { g, x, maas } = stage();
  for (const s of g.stations) if (s.owner === 0) s.owner = x.id === 1 ? 2 : 1;
  const news = month(g);
  assert.equal(war(g, maas), undefined);
  assert.ok(news.some(n => /rate war in Maastricht is over/i.test(n)), news.join(' | '));
});

test('taking over the railroad you are fighting ends the war, with the news, and its station is yours', () => {
  const { g, x, maas } = stage();
  x.stock.holders = { 0: x.stock.shares };
  const seen = g.news.length;
  assert.ok(takeOver(g, x.id).ok);
  const news = g.news.slice(seen).map(n => n.headline + ' ' + n.body);
  assert.equal(war(g, maas), undefined);
  assert.equal(maas.owner, 0);
  assert.ok(news.some(n => /rate war in Maastricht is over/i.test(n)), news.join(' | '));
});

// A rival dissolved in the middle of a rate war forfeits it: the other side wins at once, taking or keeping the station.
test('a rival dissolved while you challenge its station: you win, the station is yours and your trains go on calling there', () => {
  const { g, x, maas, sittard } = stage();
  const t = buyTrain(g, availableLocos(g)[0].id, ['passengers'], [sittard.id, maas.id]);
  assert.ok(t.ok, t.error);
  advance(g, 5);
  const before = bookValue(g), seen = g.news.length;
  dissolveRival(g, x);
  const news = g.news.slice(seen).map(n => n.headline + ' ' + n.body);
  assert.equal(war(g, maas), undefined, 'the war is over');
  assert.equal(maas.owner, 0, 'Maastricht is yours');
  assert.ok(!maas.gone, 'still on the map');
  assert.equal(g.world.stationAt[maas.y * g.world.w + maas.x], maas.id);
  assert.equal(bookValue(g) - before, maas.cost, 'on your books at what it cost');
  assert.ok(news.some(n => new RegExp(`${g.company} wins the rate war in Maastricht`).test(n) && new RegExp(`${x.name} has been dissolved`).test(n)), news.join(' | '));
  assert.ok(!news.some(n => /rate war in Maastricht is over/i.test(n)), 'one word on it: the win');
  assert.deepEqual(routeOf(t.train), [sittard.id, maas.id]);
  let called = false;
  for (let d = 0; d < 60; d += 0.5) { advance(g, 0.5); if (t.train.state !== 'moving' && standsAt(g, t.train)?.id === maas.id) called = true; }
  assert.notEqual(t.train.state, 'stuck', 'running');
  assert.ok(called, 'calling at Maastricht');
});

test('a rival dissolved while it challenges your station: you keep it, its line into it gone', () => {
  const { g, x, sittard, st } = stage();
  g.rateWars = [];
  // theirs: a station in a town near Sittard, with a line laid into Sittard
  const near = g.world.cities.filter(c => c.name !== 'Maastricht' && c.name !== 'Sittard').sort((a, b) => Math.hypot(a.x - sittard.x, a.y - sittard.y) - Math.hypot(b.x - sittard.x, b.y - sittard.y));
  let laid = null;
  for (const c of near.slice(0, 6)) {
    let theirs; try { theirs = st(c, x.id); } catch { continue; }
    const path = findBuildPath(g.world, theirs, sittard, x.id);
    if (path && (laid = layTrack(g, path, x.id)).ok) break;
  }
  assert.ok(laid.rateWar, 'they challenge Sittard');
  const seen = g.news.length;
  dissolveRival(g, x);
  const news = g.news.slice(seen).map(n => n.headline + ' ' + n.body);
  assert.equal(war(g, sittard), undefined);
  assert.equal(sittard.owner, 0, 'Sittard stays yours');
  assert.ok(news.some(n => new RegExp(`${g.company} wins the rate war in Sittard`).test(n) && new RegExp(`${x.name} has been dissolved`).test(n)), news.join(' | '));
  assert.ok(!g.world.trackOwner.includes(x.id), 'nothing of theirs left');
});
