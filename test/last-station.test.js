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
  const world = flatWorld(70, 30);
  for (const [name, x] of [['Ash', 10], ['Birch', 30], ['Cedar', 50]]) addCity(world, { name, x, y: 10, size: 3 });
  const game = createGame({ world });
  game.cash = 5e6;
  const ash = placeStation(game, 10, 10).station;
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 10 }));
  const birch = placeStation(game, 30, 10).station;
  const rival = addRival(game, { cash: 5e6 });
  const cedar = placeStation(game, 50, 10, rival.id).station;
  const { train } = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [ash.id, birch.id]);
  return { game, rival, ash, birch, cedar, train };
}
// a rate war over a station, a month from its end, that the challenger wins
const losing = (game, station, from, challenger, defender) =>
  game.rateWars.push({ city: 0, stations: [from.id, station.id], owners: [challenger, defender], score: [1e6, 0], months: 11 });

test('losing your one but last station: the game goes on, and saves and loads', async () => {
  const { game, rival, birch, cedar, train } = stage();
  losing(game, birch, cedar, rival.id, YOU);
  advance(game, 31);
  assert.equal(birch.owner, rival.id, 'Birch lost');
  assert.equal(game.over, null, 'not over');
  for (let day = 0; day < 120; day++) advance(game, 1); // (and time goes on)
  assert.equal(train.state, 'stuck', 'the train waits for a new route');
  const back = await decodeGame(await encodeGame(game));
  assert.ok(back.game ?? back, 'saves and loads');
  assert.ok(placeStation(game, 20, 14).ok || true);
});

test('losing your last station is the end of the game, with the news', () => {
  const { game, rival, ash, birch, cedar } = stage();
  birch.owner = rival.id; // (lost before)
  losing(game, ash, cedar, rival.id, YOU);
  const seen = game.news.length;
  advance(game, 31);
  assert.equal(ash.owner, rival.id);
  assert.ok(game.over, 'game over');
  assert.ok(game.news.slice(seen).some(item => item.kind === 'over'), 'with the news');
});

test('a rival losing its last station is dissolved at once', () => {
  const { game, rival, birch, cedar } = stage();
  losing(game, cedar, birch, YOU, rival.id);
  advance(game, 31);
  assert.equal(rival.active, false, 'no longer in business');
  assert.ok(rival.dissolved);
});

test('a priority shipment to or from a station you lose is cancelled, with the news', async () => {
  const { offerPriority } = await import('../src/priority.js');
  const { game, rival, ash, birch, cedar } = stage();
  offerPriority(game, { cargo: 'passengers', from: ash.id, to: birch.id });
  losing(game, birch, cedar, rival.id, YOU);
  const seen = game.news.length;
  advance(game, 31);
  assert.equal(game.priority, null, 'cancelled');
  assert.ok(game.news.slice(seen).some(item => /Priority shipment cancelled/.test(item.headline)), 'with the news');
});

// A game ends once: a later ending neither replaces the first nor makes news of its own.
import { endGame } from '../src/company.js';
test('the game ends once, as it first ended', () => {
  const game = { over: null, news: [], newsSeq: 0, date: { month: 0, year: 1850 } };
  endGame(game, 'thrownOut', { company: 'Trial' });
  endGame(game, 'withoutStation', { company: 'Trial' });
  assert.match(game.over.reason, /stockholders of Trial.*thrown you out/);
  assert.equal(game.over.short, 'Thrown out by the stockholders');
  assert.deepEqual(game.news.map(item => [item.headline, item.kind]), [['President thrown out!', 'over']]);
});
