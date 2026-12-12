import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeStation, layTrack, buyTrain, advance, availableLocos, issueBond, buyImprovement, upgradeStation, announce, bookValue } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { encodeGame, decodeGame, saveGame, listSaves, loadSave, deleteSave, rememberFresh } from '../src/save.js';

// A game in full swing on the default generated map.
function busyGame() {
  const game = createGame({ seed: 'savegame', company: 'Atlantic & Western Railroad' });
  const cs = game.world.cities;
  let pair;
  for (const city of cs) for (const other of cs) { const distance = Math.hypot(city.x - other.x, city.y - other.y); if (!pair && city !== other && distance > 12 && distance < 18 && findBuildPath(game.world, city, other)) pair = [city, other]; }
  const [from, to] = pair;
  placeStation(game, from.x, from.y);
  layTrack(game, findBuildPath(game.world, from, to));
  placeStation(game, to.x, to.y);
  upgradeStation(game, 1);
  buyImprovement(game, 0, 'postoffice');
  issueBond(game);
  buyTrain(game, availableLocos(game)[0].id, ['mail', 'passengers', 'passengers'], [0, 1]);
  buyTrain(game, availableLocos(game)[0].id, ['passengers'], [1, 0]);
  from.served = 200; // so the town grows at the year end
  advance(game, 400);
  announce(game, 'A headline of our own', 'With a body.', 'news'); // for the news archive
  return game;
}

// The parts of a game that matter, in comparable form.
const snapshot = game => JSON.stringify({
  cash: game.cash, day: game.day, date: game.date, bonds: game.bondList, ledger: game.ledger, reports: game.reports, company: game.company,
  stations: game.stations.map(station => ({ ...station, demand: [...station.demand] })),
  trains: game.trains.map(train => ({ ...train, loco: train.loco.id })),
  cities: game.world.cities, industries: game.world.industries,
  track: Array.from(game.world.track), cityAt: Array.from(game.world.cityAt), stationAt: Array.from(game.world.stationAt),
  scenario: game.scenario.id, trackVersion: game.trackVersion, news: game.news, newsSeq: game.newsSeq,
});

test('a saved game comes back exactly as it was', async () => {
  const game = busyGame();
  assert.ok(game.world.cities.some(city => city.tiles.length > 1 && city.served === 0), 'a town grew');
  const g2 = await decodeGame(await encodeGame(game));
  assert.equal(snapshot(g2), snapshot(game));
  assert.equal(g2.bonds, game.bonds, 'derived totals still work');
});

test('a restored game plays on identically', async () => {
  const game = busyGame();
  const g2 = await decodeGame(await encodeGame(game));
  advance(game, 300); advance(g2, 300);
  assert.equal(snapshot(g2), snapshot(game));
});

test('saves are compact: the map is regenerated, only changes are stored', async () => {
  const game = busyGame();
  const text = await encodeGame(game);
  assert.ok(text.length < 12000, `${text.length} characters`);
});

test('Great Britain saves restore too', async () => {
  const game = createGame({ map: 'gb', company: 'Grand Junction Railway' });
  const liv = game.world.cities.find(city => city.name === 'Liverpool');
  placeStation(game, liv.x, liv.y);
  const g2 = await decodeGame(await encodeGame(game));
  assert.equal(g2.world.region, 'gb');
  assert.equal(g2.scenario.currency, '£');
  assert.equal(snapshot(g2), snapshot(game));
});

function memoryStorage() {
  const entries = new Map();
  return {
    getItem: key => (entries.has(key) ? entries.get(key) : null), setItem: (key, value) => entries.set(key, String(value)), removeItem: key => entries.delete(key),
    get length() { return entries.size; }, key: index => [...entries.keys()][index],
  };
}

test('the save list names each save clearly, newest first; saves load and delete', async () => {
  const store = memoryStorage();
  const game = busyGame();
  const first = await saveGame(store, game, Date.UTC(2026, 10, 20, 9, 0));
  advance(game, 60);
  const second = await saveGame(store, game, Date.UTC(2026, 10, 20, 10, 0));
  const list = listSaves(store);
  assert.deepEqual(list.map(save => save.id), [second.id, first.id]);
  assert.equal(list[0].map, 'Eastern United States');
  assert.equal(list[0].company, 'Atlantic & Western Railroad');
  assert.equal(list[0].savedAt, Date.UTC(2026, 10, 20, 10, 0));
  assert.match(list[0].date, /^[A-Z][a-z]+ 18\d\d$/);
  const back = await loadSave(store, first.id);
  assert.ok(back.cash !== undefined && back.stations.filter(station => station.owner === 0).length === 2);
  deleteSave(store, first.id);
  assert.deepEqual(listSaves(store).map(save => save.id), [second.id]);
  assert.equal(store.getItem(`ironhorse:save:${first.id}`), null, 'its data is gone too');
});

test('the automatic save: one, always the latest, kept apart from the saves made by hand', async () => {
  const store = memoryStorage();
  const game = busyGame();
  const mine = await saveGame(store, game, Date.UTC(2026, 10, 20, 9, 0));
  const a1 = await saveGame(store, game, Date.UTC(2026, 10, 20, 9, 5), { auto: true });
  advance(game, 60);
  const a2 = await saveGame(store, game, Date.UTC(2026, 10, 20, 9, 10), { auto: true });
  assert.equal(a1.id, 'auto'); assert.equal(a2.id, 'auto');
  const list = listSaves(store);
  assert.deepEqual(list.map(save => [save.id, !!save.auto]), [['auto', true], [mine.id, false]], 'one automatic save, the latest');
  assert.equal(list[0].savedAt, Date.UTC(2026, 10, 20, 9, 10));
  const back = await loadSave(store, 'auto');
  assert.equal(back.day, game.day, 'the latest game');
});

test('a full storage reports failure instead of throwing', async () => {
  const store = memoryStorage();
  store.setItem = () => { throw new Error('QuotaExceededError'); };
  const result = await saveGame(store, busyGame());
  assert.equal(result.ok, false);
  assert.match(result.error, /storage/i);
});

import { SAVE_FORMAT, GAME_VERSION, saveCompatibility, readSaveHeader } from '../src/save.js';

test('saves carry the game version and save format, in the data and in the list', async () => {
  const store = memoryStorage();
  const game = createGame({ seed: 'v' });
  const text = await encodeGame(game);
  assert.deepEqual(await readSaveHeader(text), { format: SAVE_FORMAT, version: GAME_VERSION });
  await saveGame(store, game);
  const [meta] = listSaves(store);
  assert.equal(meta.format, SAVE_FORMAT);
  assert.equal(meta.version, GAME_VERSION);
  assert.deepEqual(saveCompatibility(meta), { ok: true });
});

test('older formats are upgraded step by step; newer and too-old ones are refused', async () => {
  const game = createGame({ seed: 'v' });
  const text = await encodeGame(game); // written in the current format
  // pretend the game has moved on two formats, each step adding something
  const later = {
    format: SAVE_FORMAT + 2, min: SAVE_FORMAT,
    migrations: {
      [SAVE_FORMAT]: state => ({ ...state, weather: 'fair' }),
      [SAVE_FORMAT + 1]: state => ({ ...state, weather: `${state.weather}, then rain` }),
    },
  };
  const g2 = await decodeGame(text, later);
  assert.equal(g2.weather, 'fair, then rain');
  await assert.rejects(decodeGame(text, { format: SAVE_FORMAT - 1, min: 0, migrations: {} }), /newer version/);
  await assert.rejects(decodeGame(text, { format: SAVE_FORMAT + 2, min: SAVE_FORMAT + 1, migrations: later.migrations }), /too old/);
  assert.match(saveCompatibility({ format: SAVE_FORMAT + 1, version: '9.9.9' }).reason, /newer version \(9\.9\.9\)/);
});


test('the books survive a save: book value comes back the same', async () => {
  const game = busyGame();
  const g2 = await decodeGame(await encodeGame(game));
  assert.equal(bookValue(g2), bookValue(game));
});

test('what the screen still has to draw (towns grown, industries opened) is not saved', async () => {
  const game = createGame({ map: 'us', vary: 'events' });
  game.events.push({ kind: 'town', cityId: 0, tiles: [] }, { kind: 'industry', id: 0 });
  const back = await decodeGame(await encodeGame(game));
  assert.deepEqual(back.events, []);
});

test('saves from before towns and industries were kept in them (format 8 and older) are refused as too old', async () => {
  const game = createGame({ seed: 'v' });
  await assert.rejects(decodeGame(await encodeGame(game, { format: 8 })), /too old/);
  assert.equal(SAVE_FORMAT, 14);
});

test('a save from before an annual report’s news named its year (format 13) loads with the year in it', async () => {
  const game = createGame({ seed: 'books' });
  advance(game, 360);
  for (const item of game.news) delete item.year;
  const back = await decodeGame(await encodeGame(game, { format: 13 }));
  assert.deepEqual(back.news.filter(item => item.kind === 'report').map(item => item.year), game.reports.map(report => report.year));
  assert.ok(back.news.filter(item => item.kind !== 'report').every(item => item.year === undefined), 'other news as it was');
});

test('a save from before wagons and their loads became one list (format 9) loads with them in one list', async () => {
  const game = busyGame();
  const train = game.trains[0], wagons = train.wagons.map(wagon => ({ ...wagon }));
  wagons[0].load = { type: wagons[0].type, from: game.stations[0].id, loadedDay: 3 };
  // as format 9 kept it: two lists side by side
  game.trains = game.trains.map(({ wagons: ws, ...rest }, k) => ({ ...rest, cars: (k ? ws : wagons).map(wagon => wagon.type), cargo: (k ? ws : wagons).map(wagon => wagon.load) }));
  game.trains = game.trains.map(({ route, ...rest }) => ({ ...rest, stops: route.map(stop => stop.station) })); // (and its route as format 10 kept it)
  const back = await decodeGame(await encodeGame(game, { format: 9 }));
  assert.deepEqual(back.trains[0].wagons, wagons);
  assert.ok(back.trains.every(train => !('cars' in train) && !('cargo' in train)));
});

test('a save from before routes became lists of stops (format 10) loads with each stop its station', async () => {
  const game = busyGame();
  const route = game.trains[0].route.map(stop => ({ ...stop }));
  game.trains = game.trains.map(({ route: trainRoute, ...rest }) => ({ ...rest, stops: trainRoute.map(stop => stop.station) }));
  const back = await decodeGame(await encodeGame(game, { format: 10 }));
  assert.deepEqual(back.trains[0].route.map(stop => stop.station), route.map(stop => stop.station));
  assert.ok(back.trains.every(train => !('stops' in train)));
});

test('a save from before stops named their wagons (format 11): the first stop names the wagons the train has', async () => {
  const game = busyGame();
  const train = game.trains[0], cars = train.wagons.map(wagon => wagon.type);
  game.trains = game.trains.map(({ route: trainRoute, ...rest }) => ({ ...rest, route: trainRoute.map(stop => ({ station: stop.station })) }));
  const back = await decodeGame(await encodeGame(game, { format: 11 }));
  assert.deepEqual(back.trains[0].route[0].wagons, cars);
  assert.ok(back.trains[0].route.slice(1).every(stop => stop.wagons.join() === cars.join()), 'the other stops: the same (as it came)');
});

// A save keeps its own towns and industries; only the land is built again from the map. So a change to how a game's
// variation is picked (which works are open, town sizes) leaves the saves made before it as they were.
test('a save brings back its own towns and industries, whatever variation the map would get now', async () => {
  const game = createGame({ map: 'nl', vary: 'mine' });
  const text = await encodeGame(game);
  rememberFresh({ map: 'nl', vary: 'other' }, createGame({ map: 'nl', vary: 'other' }).world); // as if variation worked differently now
  const back = await decodeGame(text);
  for (const key of ['cities', 'industries']) assert.deepEqual(back.world[key], game.world[key], key);
  for (const key of ['cityAt', 'industryAt', 'terrain', 'elev']) assert.deepEqual([...back.world[key]], [...game.world[key]], key);
  assert.equal(back.world.vary, 'mine');
});

test('even a brand-new game\'s save holds its towns and industries', async () => {
  const { inflateRawSync } = await import('node:zlib');
  const game = createGame({ map: 'us', vary: 'fresh' });
  const bytes = inflateRawSync(Buffer.from((await encodeGame(game)).slice(4), 'base64'));
  const { state } = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)).toString());
  for (const key of ['cities', 'industries', 'cityAt', 'industryAt', 'vary']) assert.ok(key in state.world, key);
  assert.ok(!('terrain' in state.world), 'not the land');
});

test('a failed autosave keeps the previous one, still listed and loadable', async () => {
  const store = memoryStorage();
  const game = busyGame();
  assert.ok((await saveGame(store, game, Date.UTC(2026, 10, 20), { auto: true })).ok);
  // the storage now refuses writes (full, or the browser says no)
  const set = store.setItem; store.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal((await saveGame(store, game, Date.UTC(2026, 10, 21), { auto: true })).ok, false);
  store.setItem = set;
  assert.deepEqual(listSaves(store).map(save => save.id), ['auto']);
  assert.ok(await loadSave(store, 'auto'), 'the earlier autosave still there');
});

test('the save list shows only games that are really there, and tidies itself', async () => {
  const store = memoryStorage();
  const game = busyGame();
  const first = await saveGame(store, game, Date.UTC(2026, 10, 20));
  const second = await saveGame(store, game, Date.UTC(2026, 10, 21));
  store.removeItem(`ironhorse:save:${first.id}`); // (gone, whatever the reason)
  assert.deepEqual(listSaves(store).map(save => save.id), [second.id]);
  assert.ok(!store.getItem('ironhorse:saves').includes(first.id), 'and no longer in the index');
});

test('a game whose data comes back empty is not listed either (seen inside the Claude app on an iPhone)', async () => {
  const store = memoryStorage();
  const game = busyGame();
  const first = await saveGame(store, game, Date.UTC(2026, 11, 2));
  const second = await saveGame(store, game, Date.UTC(2026, 11, 3));
  store.setItem(`ironhorse:save:${first.id}`, ''); // there, but empty: it could not be loaded
  assert.deepEqual(listSaves(store).map(save => save.id), [second.id]);
});

test('a failed autosave over an empty one (as good as none) leaves nothing behind', async () => {
  const store = memoryStorage();
  const game = busyGame();
  store.setItem('ironhorse:save:auto', ''); // there, but empty
  const set = store.setItem; store.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal((await saveGame(store, game, Date.UTC(2026, 11, 2), { auto: true })).ok, false);
  store.setItem = set;
  assert.equal(store.getItem('ironhorse:save:auto'), null, 'the empty leftover tidied away');
});
