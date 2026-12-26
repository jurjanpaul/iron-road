// Real games saved in format 15 (test/saves: *.save, by the game as it was then; *.json, all it said on loading them):
// everything reads as it did, in English; and in Dutch what the game itself named is Dutch, while the old news keeps its
// words. A save holds no language: one made in Dutch opens in English, and the other way round.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { decodeGame, encodeGame, listSaves, saveFileName } from '../src/save.js';
import { advance, createGame, placeStation, layTrack, buyTrain, availableLocos, stationsOf } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { speak, sayDate } from '../src/lang/index.js';
import { memoryStorage } from './helpers.js';

const here = new URL('./saves/', import.meta.url), games = readdirSync(here).filter(file => file.endsWith('.save')).map(file => file.slice(0, -5));
const open = name => decodeGame(readFileSync(new URL(`${name}.save`, here), 'utf8'));
const said = game => ({
  company: game.company, day: game.day, cash: game.cash, cities: game.world.cities.map(city => city.name), stations: game.stations.map(station => [station.name, sayDate(station.built)]),
  industries: game.world.industries.map(industry => industry.name), trains: game.trains.map(train => train.name), rivals: game.rivals.map(rival => rival.name),
  news: game.news.map(item => [sayDate(item.date), item.headline, item.body, item.kind]), over: game.over && [game.over.reason, game.over.short],
});
async function inDutch(what) { speak('nl'); try { return await what(); } finally { speak('en'); } }

for (const name of games) test(`an old save, ${name}: all it says as it was, and it plays on and saves again`, async () => {
  const was = JSON.parse(readFileSync(new URL(`${name}.json`, here), 'utf8')), game = await open(name);
  assert.deepEqual(said(game), was);
  // every name the game gave is a title again (only the train the player renamed is called something of its own)
  const called = [...game.world.cities, ...game.world.industries, ...game.stations, ...game.trains].filter(thing => thing.called != null).map(thing => thing.name);
  assert.deepEqual(called, name === 'us' ? ['Flying Trial'] : []);
  assert.deepEqual(said(await decodeGame(await encodeGame(game))), was, 'and saved again');
  advance(game, 400);
  assert.ok(game.over || game.news.length > was.news.length, 'and more news comes');
});

test('an old save in Dutch: its names and dates Dutch, its old news as it was, its new news Dutch', () => inDutch(async () => {
  const eu = await open('eu'), us = await open('us');
  const cities = eu.world.cities.map(city => city.name);
  for (const town of ['Londen', 'Parijs', 'Sint-Petersburg', 'Luik', 'Lille']) assert.ok(cities.includes(town), town);
  assert.ok(eu.world.industries.some(industry => /^Kolenmijn /.test(industry.name)), eu.world.industries[0].name);
  assert.deepEqual(us.trains.slice(0, 2).map(train => train.name), ['Nr. 1 Grasshopper', 'Flying Trial']);
  assert.match(sayDate(us.news[0].date), /^(januari|februari|maart|april|mei|juni|juli|augustus|september|oktober|november|december) 18\d\d$/);
  const old = us.news.length, words = us.news.map(item => item.headline);
  advance(us, 720);
  assert.deepEqual(us.news.slice(0, old).map(item => item.headline), words);
  assert.ok(us.news.slice(old).some(item => /^Jaarverslag over 18/.test(item.headline)), us.news.slice(old).map(item => item.headline).join(' | '));
}));

// a line, a train and ten years with rivals, on a map
function tenYears(map, years = 10) {
  const game = createGame({ map, vary: 'languages', company: 'Proef & Trial' });
  const [biggest, next] = game.world.cities.slice().sort((p, q) => q.size - p.size);
  placeStation(game, biggest.x, biggest.y);
  layTrack(game, findBuildPath(game.world, biggest, next));
  placeStation(game, next.x, next.y);
  buyTrain(game, availableLocos(game)[0].id, ['mail', 'passengers'], stationsOf(game, 0).map(station => station.id));
  advance(game, 360 * years);
  return game;
}
// what a game holds, as it is kept (nothing said)
const held = game => JSON.stringify(game, (key, value) => (key === 'routeCache' ? undefined : value instanceof Set || value instanceof Map ? [...value] : ArrayBuffer.isView(value) ? [...value]
  : value && typeof value === 'object' && !Array.isArray(value) ? { ...value } : value));

for (const map of ['gb', 'nl']) test(`ten years in Dutch and in English are the same game to the last detail (${map})`, async () => {
  const english = tenYears(map), dutch = await inDutch(() => tenYears(map));
  assert.equal(held(dutch), held(english));
  assert.notDeepEqual((await inDutch(() => said(dutch))).news, said(dutch).news, 'only told differently');
  // saved in the one language, opened in the other
  const text = await inDutch(() => encodeGame(dutch)), back = await decodeGame(text);
  assert.deepEqual(JSON.parse(held(back)), JSON.parse(held(english)));
  assert.deepEqual(said(back), said(english));
  assert.deepEqual(await inDutch(async () => said(await decodeGame(await encodeGame(english)))), await inDutch(() => said(dutch)));
});

test('in Europe too, but for the names of the rivals, which are in the language spoken at their founding', async () => {
  const english = tenYears('eu', 5), dutch = await inDutch(() => tenYears('eu', 5));
  assert.ok(dutch.rivals.length >= 2);
  const renamed = dutch.rivals.reduce((text, rival, k) => text.replaceAll(rival.name, english.rivals[k].name), held(dutch));
  assert.notEqual(held(dutch), held(english));
  assert.equal(renamed, held(english));
});

test('the list of saved games: lines written before say their map and date in the language spoken; files keep English names', async () => {
  const storage = memoryStorage();
  storage.setItem('ironhorse:save:a', 'x');
  storage.setItem('ironhorse:saves', JSON.stringify([{ id: 'a', map: 'Great Britain', company: 'Kent & Hull', savedAt: 1, date: 'March 1831', format: 15, version: '0.21.0' }]));
  const [save] = listSaves(storage);
  assert.deepEqual([save.map, save.date], ['gb', { month: 2, year: 1831 }]);
  assert.equal(await inDutch(() => saveFileName(save)), 'magnate-kent-hull-march-1831.sav');
  // words it does not know stay
  storage.setItem('ironhorse:saves', JSON.stringify([{ id: 'a', map: 'Great Britain, 1828', company: 'Kent & Hull', savedAt: 1, date: 'Spring 1831', format: 12, version: '0.9.0' }]));
  assert.deepEqual([listSaves(storage)[0].map, listSaves(storage)[0].date], ['Great Britain, 1828', 'Spring 1831']);
});
