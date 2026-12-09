import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeStation, layTrack, buyTrain, advance, availableLocos, issueBond, buyImprovement, upgradeStation, announce, bookValue } from '../src/game.js';
import { findBuildPath } from '../src/track.js';
import { encodeGame, decodeGame, saveGame, listSaves, loadSave, deleteSave, rememberFresh } from '../src/save.js';

// A game in full swing on the default generated map.
function busyGame() {
  const g = createGame({ seed: 'savegame', company: 'Atlantic & Western Railroad' });
  const cs = g.world.cities;
  let pair;
  for (const a of cs) for (const b of cs) { const d = Math.hypot(a.x - b.x, a.y - b.y); if (!pair && a !== b && d > 12 && d < 18 && findBuildPath(g.world, a, b)) pair = [a, b]; }
  const [a, b] = pair;
  placeStation(g, a.x, a.y);
  layTrack(g, findBuildPath(g.world, a, b));
  placeStation(g, b.x, b.y);
  upgradeStation(g, 1);
  buyImprovement(g, 0, 'postoffice');
  issueBond(g);
  buyTrain(g, availableLocos(g)[0].id, ['mail', 'passengers', 'passengers'], [0, 1]);
  buyTrain(g, availableLocos(g)[0].id, ['passengers'], [1, 0]);
  a.served = 200; // so the town grows at the year end
  advance(g, 400);
  announce(g, 'A headline of our own', 'With a body.', 'news'); // for the news archive
  return g;
}

// The parts of a game that matter, in comparable form.
const snapshot = g => JSON.stringify({
  cash: g.cash, day: g.day, date: g.date, bonds: g.bondList, ledger: g.ledger, reports: g.reports, company: g.company,
  stations: g.stations.map(s => ({ ...s, demand: [...s.demand] })),
  trains: g.trains.map(t => ({ ...t, loco: t.loco.id })),
  cities: g.world.cities, industries: g.world.industries,
  track: Array.from(g.world.track), cityAt: Array.from(g.world.cityAt), stationAt: Array.from(g.world.stationAt),
  scenario: g.scenario.id, trackVersion: g.trackVersion, news: g.news, newsSeq: g.newsSeq,
});

test('a saved game comes back exactly as it was', async () => {
  const g = busyGame();
  assert.ok(g.world.cities.some(c => c.tiles.length > 1 && c.served === 0), 'a town grew');
  const g2 = await decodeGame(await encodeGame(g));
  assert.equal(snapshot(g2), snapshot(g));
  assert.equal(g2.bonds, g.bonds, 'derived totals still work');
});

test('a restored game plays on identically', async () => {
  const g = busyGame();
  const g2 = await decodeGame(await encodeGame(g));
  advance(g, 300); advance(g2, 300);
  assert.equal(snapshot(g2), snapshot(g));
});

test('saves are compact: the map is regenerated, only changes are stored', async () => {
  const g = busyGame();
  const text = await encodeGame(g);
  assert.ok(text.length < 12000, `${text.length} characters`);
});

test('Great Britain saves restore too', async () => {
  const g = createGame({ map: 'gb', company: 'Grand Junction Railway' });
  const liv = g.world.cities.find(c => c.name === 'Liverpool');
  placeStation(g, liv.x, liv.y);
  const g2 = await decodeGame(await encodeGame(g));
  assert.equal(g2.world.region, 'gb');
  assert.equal(g2.scenario.currency, '£');
  assert.equal(snapshot(g2), snapshot(g));
});

function memoryStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k),
    get length() { return m.size; }, key: i => [...m.keys()][i],
  };
}

test('the save list names each save clearly, newest first; saves load and delete', async () => {
  const store = memoryStorage();
  const g = busyGame();
  const first = await saveGame(store, g, Date.UTC(2026, 10, 20, 9, 0));
  advance(g, 60);
  const second = await saveGame(store, g, Date.UTC(2026, 10, 20, 10, 0));
  const list = listSaves(store);
  assert.deepEqual(list.map(s => s.id), [second.id, first.id]);
  assert.equal(list[0].map, 'Eastern United States');
  assert.equal(list[0].company, 'Atlantic & Western Railroad');
  assert.equal(list[0].savedAt, Date.UTC(2026, 10, 20, 10, 0));
  assert.match(list[0].date, /^[A-Z][a-z]+ 18\d\d$/);
  const back = await loadSave(store, first.id);
  assert.ok(back.cash !== undefined && back.stations.filter(s => s.owner === 0).length === 2);
  deleteSave(store, first.id);
  assert.deepEqual(listSaves(store).map(s => s.id), [second.id]);
  assert.equal(store.getItem(`ironhorse:save:${first.id}`), null, 'its data is gone too');
});

test('the automatic save: one, always the latest, kept apart from the saves made by hand', async () => {
  const store = memoryStorage();
  const g = busyGame();
  const mine = await saveGame(store, g, Date.UTC(2026, 10, 20, 9, 0));
  const a1 = await saveGame(store, g, Date.UTC(2026, 10, 20, 9, 5), { auto: true });
  advance(g, 60);
  const a2 = await saveGame(store, g, Date.UTC(2026, 10, 20, 9, 10), { auto: true });
  assert.equal(a1.id, 'auto'); assert.equal(a2.id, 'auto');
  const list = listSaves(store);
  assert.deepEqual(list.map(s => [s.id, !!s.auto]), [['auto', true], [mine.id, false]], 'one automatic save, the latest');
  assert.equal(list[0].savedAt, Date.UTC(2026, 10, 20, 9, 10));
  const back = await loadSave(store, 'auto');
  assert.equal(back.day, g.day, 'the latest game');
});

test('a full storage reports failure instead of throwing', async () => {
  const store = memoryStorage();
  store.setItem = () => { throw new Error('QuotaExceededError'); };
  const r = await saveGame(store, busyGame());
  assert.equal(r.ok, false);
  assert.match(r.error, /storage/i);
});

import { SAVE_FORMAT, GAME_VERSION, saveCompatibility, readSaveHeader } from '../src/save.js';

test('saves carry the game version and save format, in the data and in the list', async () => {
  const store = memoryStorage();
  const g = createGame({ seed: 'v' });
  const text = await encodeGame(g);
  assert.deepEqual(await readSaveHeader(text), { format: SAVE_FORMAT, version: GAME_VERSION });
  await saveGame(store, g);
  const [meta] = listSaves(store);
  assert.equal(meta.format, SAVE_FORMAT);
  assert.equal(meta.version, GAME_VERSION);
  assert.deepEqual(saveCompatibility(meta), { ok: true });
});

test('older formats are upgraded step by step; newer and too-old ones are refused', async () => {
  const g = createGame({ seed: 'v' });
  const text = await encodeGame(g); // written in the current format
  // pretend the game has moved on two formats, each step adding something
  const later = {
    format: SAVE_FORMAT + 2, min: SAVE_FORMAT,
    migrations: {
      [SAVE_FORMAT]: s => ({ ...s, weather: 'fair' }),
      [SAVE_FORMAT + 1]: s => ({ ...s, weather: `${s.weather}, then rain` }),
    },
  };
  const g2 = await decodeGame(text, later);
  assert.equal(g2.weather, 'fair, then rain');
  await assert.rejects(decodeGame(text, { format: SAVE_FORMAT - 1, min: 0, migrations: {} }), /newer version/);
  await assert.rejects(decodeGame(text, { format: SAVE_FORMAT + 2, min: SAVE_FORMAT + 1, migrations: later.migrations }), /too old/);
  assert.match(saveCompatibility({ format: SAVE_FORMAT + 1, version: '9.9.9' }).reason, /newer version \(9\.9\.9\)/);
});


test('the books survive a save: book value comes back the same', async () => {
  const g = busyGame();
  const g2 = await decodeGame(await encodeGame(g));
  assert.equal(bookValue(g2), bookValue(g));
});

test('what the screen still has to draw (towns grown, industries opened) is not saved', async () => {
  const g = createGame({ map: 'us', vary: 'events' });
  g.events.push({ kind: 'town', cityId: 0, tiles: [] }, { kind: 'industry', id: 0 });
  const back = await decodeGame(await encodeGame(g));
  assert.deepEqual(back.events, []);
});

test('saves from before towns and industries were kept in them (format 8 and older) are refused as too old', async () => {
  const g = createGame({ seed: 'v' });
  await assert.rejects(decodeGame(await encodeGame(g, { format: 8 })), /too old/);
  assert.equal(SAVE_FORMAT, 14);
});

test('a save from before an annual report’s news named its year (format 13) loads with the year in it', async () => {
  const g = createGame({ seed: 'books' });
  advance(g, 360);
  for (const n of g.news) delete n.year;
  const back = await decodeGame(await encodeGame(g, { format: 13 }));
  assert.deepEqual(back.news.filter(n => n.kind === 'report').map(n => n.year), g.reports.map(r => r.year));
  assert.ok(back.news.filter(n => n.kind !== 'report').every(n => n.year === undefined), 'other news as it was');
});

test('a save from before wagons and their loads became one list (format 9) loads with them in one list', async () => {
  const g = busyGame();
  const t = g.trains[0], wagons = t.wagons.map(w => ({ ...w }));
  wagons[0].load = { type: wagons[0].type, from: g.stations[0].id, loadedDay: 3 };
  // as format 9 kept it: two lists side by side
  g.trains = g.trains.map(({ wagons: ws, ...rest }, k) => ({ ...rest, cars: (k ? ws : wagons).map(w => w.type), cargo: (k ? ws : wagons).map(w => w.load) }));
  g.trains = g.trains.map(({ route, ...rest }) => ({ ...rest, stops: route.map(s => s.station) })); // (and its route as format 10 kept it)
  const back = await decodeGame(await encodeGame(g, { format: 9 }));
  assert.deepEqual(back.trains[0].wagons, wagons);
  assert.ok(back.trains.every(x => !('cars' in x) && !('cargo' in x)));
});

test('a save from before routes became lists of stops (format 10) loads with each stop its station', async () => {
  const g = busyGame();
  const route = g.trains[0].route.map(s => ({ ...s }));
  g.trains = g.trains.map(({ route: r, ...rest }) => ({ ...rest, stops: r.map(s => s.station) }));
  const back = await decodeGame(await encodeGame(g, { format: 10 }));
  assert.deepEqual(back.trains[0].route.map(s => s.station), route.map(s => s.station));
  assert.ok(back.trains.every(x => !('stops' in x)));
});

test('a save from before stops named their wagons (format 11): the first stop names the wagons the train has', async () => {
  const g = busyGame();
  const t = g.trains[0], cars = t.wagons.map(w => w.type);
  g.trains = g.trains.map(({ route: r, ...rest }) => ({ ...rest, route: r.map(s => ({ station: s.station })) }));
  const back = await decodeGame(await encodeGame(g, { format: 11 }));
  assert.deepEqual(back.trains[0].route[0].wagons, cars);
  assert.ok(back.trains[0].route.slice(1).every(s => s.wagons.join() === cars.join()), 'the other stops: the same (as it came)');
});

// A save keeps its own towns and industries; only the land is built again from the map. So a change to how a game's
// variation is picked (which works are open, town sizes) leaves the saves made before it as they were.
test('a save brings back its own towns and industries, whatever variation the map would get now', async () => {
  const g = createGame({ map: 'nl', vary: 'mine' });
  const text = await encodeGame(g);
  rememberFresh({ map: 'nl', vary: 'other' }, createGame({ map: 'nl', vary: 'other' }).world); // as if variation worked differently now
  const back = await decodeGame(text);
  for (const k of ['cities', 'industries']) assert.deepEqual(back.world[k], g.world[k], k);
  for (const k of ['cityAt', 'industryAt', 'terrain', 'elev']) assert.deepEqual([...back.world[k]], [...g.world[k]], k);
  assert.equal(back.world.vary, 'mine');
});

test('even a brand-new game\'s save holds its towns and industries', async () => {
  const { inflateRawSync } = await import('node:zlib');
  const g = createGame({ map: 'us', vary: 'fresh' });
  const bytes = inflateRawSync(Buffer.from((await encodeGame(g)).slice(4), 'base64'));
  const { state } = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)).toString());
  for (const k of ['cities', 'industries', 'cityAt', 'industryAt', 'vary']) assert.ok(k in state.world, k);
  assert.ok(!('terrain' in state.world), 'not the land');
});

test('a failed autosave keeps the previous one, still listed and loadable', async () => {
  const store = memoryStorage();
  const g = busyGame();
  assert.ok((await saveGame(store, g, Date.UTC(2026, 10, 20), { auto: true })).ok);
  // the storage now refuses writes (full, or the browser says no)
  const set = store.setItem; store.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal((await saveGame(store, g, Date.UTC(2026, 10, 21), { auto: true })).ok, false);
  store.setItem = set;
  assert.deepEqual(listSaves(store).map(s => s.id), ['auto']);
  assert.ok(await loadSave(store, 'auto'), 'the earlier autosave still there');
});

test('the save list shows only games that are really there, and tidies itself', async () => {
  const store = memoryStorage();
  const g = busyGame();
  const a = await saveGame(store, g, Date.UTC(2026, 10, 20));
  const b = await saveGame(store, g, Date.UTC(2026, 10, 21));
  store.removeItem(`ironhorse:save:${a.id}`); // (gone, whatever the reason)
  assert.deepEqual(listSaves(store).map(s => s.id), [b.id]);
  assert.ok(!store.getItem('ironhorse:saves').includes(a.id), 'and no longer in the index');
});

test('a game whose data comes back empty is not listed either (seen inside the Claude app on an iPhone)', async () => {
  const store = memoryStorage();
  const g = busyGame();
  const a = await saveGame(store, g, Date.UTC(2026, 11, 2));
  const b = await saveGame(store, g, Date.UTC(2026, 11, 3));
  store.setItem(`ironhorse:save:${a.id}`, ''); // there, but empty: it could not be loaded
  assert.deepEqual(listSaves(store).map(s => s.id), [b.id]);
});

test('a failed autosave over an empty one (as good as none) leaves nothing behind', async () => {
  const store = memoryStorage();
  const g = busyGame();
  store.setItem('ironhorse:save:auto', ''); // there, but empty
  const set = store.setItem; store.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal((await saveGame(store, g, Date.UTC(2026, 11, 2), { auto: true })).ok, false);
  store.setItem = set;
  assert.equal(store.getItem('ironhorse:save:auto'), null, 'the empty leftover tidied away');
});
