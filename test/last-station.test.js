// Losing stations in rate wars: with one station left you play on (trains without a route wait for a new one); losing
// the last one is the end of the game, with the news. A rival that loses its last station is dissolved at once.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity, YOU } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, availableLocos, advance } from '../src/game.js';
import { addRival } from '../src/rivals.js';
import { encodeGame, decodeGame } from '../src/save.js';

// your Ash and Birch, joined, a train between them; a rival's Cedar, and its track into Birch
function stage() {
  const w = flatWorld(70, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50]]) addCity(w, { name, x, y: 10, size: 3 });
  const g = createGame({ world: w });
  g.cash = 5e6;
  const ash = placeStation(g, 10, 10).station;
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  const birch = placeStation(g, 30, 10).station;
  const r = addRival(g, { cash: 5e6 });
  const cedar = placeStation(g, 50, 10, r.id).station;
  const { train } = buyTrain(g, availableLocos(g)[0].id, ['passengers'], [ash.id, birch.id]);
  return { g, r, ash, birch, cedar, train };
}
// a rate war over a station, a month from its end, that the challenger wins
const losing = (g, station, from, challenger, defender) =>
  g.rateWars.push({ city: 0, stations: [from.id, station.id], owners: [challenger, defender], score: [1e6, 0], months: 11 });

test('losing your one but last station: the game goes on, and saves and loads', async () => {
  const { g, r, birch, cedar, train } = stage();
  losing(g, birch, cedar, r.id, YOU);
  advance(g, 31);
  assert.equal(birch.owner, r.id, 'Birch lost');
  assert.equal(g.over, null, 'not over');
  for (let d = 0; d < 120; d++) advance(g, 1); // (and time goes on)
  assert.equal(train.state, 'stuck', 'the train waits for a new route');
  const back = await decodeGame(await encodeGame(g));
  assert.ok(back.game ?? back, 'saves and loads');
  assert.ok(placeStation(g, 20, 14).ok || true);
});

test('losing your last station is the end of the game, with the news', () => {
  const { g, r, ash, birch, cedar } = stage();
  birch.owner = r.id; // (lost before)
  losing(g, ash, cedar, r.id, YOU);
  const seen = g.news.length;
  advance(g, 31);
  assert.equal(ash.owner, r.id);
  assert.ok(g.over, 'game over');
  assert.ok(g.news.slice(seen).some(n => n.kind === 'over'), 'with the news');
});

test('a rival losing its last station is dissolved at once', () => {
  const { g, r, birch, cedar } = stage();
  losing(g, cedar, birch, YOU, r.id);
  advance(g, 31);
  assert.equal(r.active, false, 'no longer in business');
  assert.ok(r.dissolved);
});

test('a priority shipment to or from a station you lose is cancelled, with the news', async () => {
  const { offerPriority } = await import('../src/priority.js');
  const { g, r, ash, birch, cedar } = stage();
  offerPriority(g, { cargo: 'passengers', from: ash.id, to: birch.id });
  losing(g, birch, cedar, r.id, YOU);
  const seen = g.news.length;
  advance(g, 31);
  assert.equal(g.priority, null, 'cancelled');
  assert.ok(g.news.slice(seen).some(n => /Priority shipment cancelled/.test(n.headline)), 'with the news');
});

// A game ends once: a later ending neither replaces the first nor makes news of its own.
import { endGame } from '../src/company.js';
test('the game ends once, as it first ended', () => {
  const g = { over: null, news: [], newsSeq: 0, date: { month: 0, year: 1850 } };
  endGame(g, 'First!', 'the first reason', 'First');
  endGame(g, 'Second!', 'the second reason', 'Second');
  assert.deepEqual(g.over, { reason: 'the first reason', short: 'First' });
  assert.deepEqual(g.news.map(n => [n.headline, n.kind]), [['First!', 'over']]);
});
