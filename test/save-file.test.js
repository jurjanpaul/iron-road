import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame } from '../src/game.js';
import { encodeGame, decodeGame, saveGame, listSaves, loadSave,
  encodeSaveFile, decodeSaveFile, saveFileName, exportSave, importSave } from '../src/save.js';

const fakeStore = () => {
  const entries = new Map();
  return { getItem: key => (entries.has(key) ? entries.get(key) : null), setItem: (key, value) => entries.set(key, String(value)), removeItem: key => entries.delete(key) };
};
// A quick game on the default generated map; the ampersand in the name tests filename sanitising.
const aGame = () => createGame({ seed: 'savefile', company: 'Baltimore & Ohio' });

test('a .sav file is a binary round-trip of the save text, and smaller than it', async () => {
  const text = await encodeGame(aGame());
  const bytes = encodeSaveFile(text);
  assert.ok(bytes instanceof Uint8Array, 'bytes are a Uint8Array');
  assert.ok(bytes.length < text.length, `binary (${bytes.length}) is smaller than the base64 text (${text.length})`);
  assert.equal(decodeSaveFile(bytes), text, 'decodes back to exactly the same save text');
});

test('a game survives a trip through a .sav file unchanged', async () => {
  const game = aGame();
  const g2 = await decodeGame(decodeSaveFile(encodeSaveFile(await encodeGame(game))));
  assert.equal(g2.company, game.company);
  assert.equal(g2.scenario.id, game.scenario.id);
  assert.equal(g2.cash, game.cash);
});

test('decodeSaveFile rejects data that is not one of our save files', () => {
  assert.throws(() => decodeSaveFile(new Uint8Array([1, 2, 3, 4, 5, 6])), /save file/i);
  assert.throws(() => decodeSaveFile(new Uint8Array(0)), /save file/i);
});

test('saveFileName is a sanitised .sav name carrying company and date', () => {
  const name = saveFileName({ company: 'Baltimore & Ohio', date: 'March 1831' });
  assert.match(name, /\.sav$/);
  assert.match(name, /baltimore-ohio/);
  assert.match(name, /1831/);
  assert.ok(!/[^\w.-]/.test(name), 'only safe filename characters');
});

test('exportSave returns bytes and a .sav filename for a stored game', async () => {
  const store = fakeStore();
  const meta = await saveGame(store, aGame(), Date.UTC(2026, 10, 20));
  const { bytes, name } = exportSave(store, meta.id);
  assert.ok(bytes instanceof Uint8Array && bytes.length > 0);
  assert.match(name, /\.sav$/);
  assert.match(name, /baltimore-ohio/);
  assert.equal(decodeSaveFile(bytes), store.getItem(`ironhorse:save:${meta.id}`), 'the file is that game');
});

test('exportSave throws for a missing game', () => {
  assert.throws(() => exportSave(fakeStore(), 'nope'), /missing/i);
});

test('importSave adds a new game without overwriting, and can be repeated', async () => {
  const store = fakeStore();
  const original = await saveGame(store, aGame(), Date.UTC(2026, 10, 20));
  const { bytes } = exportSave(store, original.id);
  const before = listSaves(store).length;

  const first = await importSave(store, bytes, Date.UTC(2026, 10, 21));
  assert.equal(listSaves(store).length, before + 1, 'one more save');
  assert.notEqual(first.id, original.id, 'a fresh id, not the original');
  assert.equal(first.company, 'Baltimore & Ohio');
  assert.ok(first.map, 'it carries the map name');

  const second = await importSave(store, bytes, Date.UTC(2026, 10, 22));
  assert.notEqual(second.id, first.id, 'importing again makes a distinct entry');
  assert.equal(listSaves(store).length, before + 2);

  const loaded = await loadSave(store, first.id);
  assert.equal(loaded.company, 'Baltimore & Ohio', 'the imported game loads');
});

test('importSave rejects a file that is not a save', async () => {
  await assert.rejects(importSave(fakeStore(), new Uint8Array([9, 9, 9, 9, 9])), /save file/i);
});
