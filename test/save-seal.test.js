// Every save is sealed: a hash of its contents, mixed with a key of the game's own, travels inside it. A save changed
// afterwards (in the browser's storage, or as a .sav file) no longer matches its seal and is refused, as altered. Saves
// from before there were seals are refused as too old.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inflateRawSync, deflateRawSync } from 'node:zlib';
import { createGame } from '../src/game.js';
import { encodeGame, decodeGame, readSaveHeader, saveGame, loadSave, listSaves, encodeSaveFile, importSave } from '../src/save.js';
import { memoryStorage } from './helpers.js';

const aGame = () => { const game = createGame({ seed: 'seal', company: 'Honest Railroad' }); game.cash = 123456; return game; };

// What a tinkerer would do: unpack the save, change the cash (as many digits, so nothing else moves), pack it again.
function tamper(text, change = bytes => {
  const json = Buffer.from(bytes).toString('latin1'), at = json.indexOf('"cash":123456');
  assert.ok(at >= 0, 'the cash is there to find');
  bytes[at + '"cash":'.length] = '9'.charCodeAt(0);
}) {
  const prefix = text.slice(0, text.indexOf(':') + 1);
  const bytes = new Uint8Array(inflateRawSync(Buffer.from(text.slice(prefix.length), 'base64')));
  change(bytes);
  return prefix + Buffer.from(deflateRawSync(bytes)).toString('base64');
}

test('a sealed save loads as it was', async () => {
  const back = await decodeGame(await encodeGame(aGame()));
  assert.equal(back.cash, 123456);
});

test('a save with its cash changed is refused, as altered', async () => {
  const text = tamper(await encodeGame(aGame()));
  await assert.rejects(decodeGame(text), /altered/);
  await assert.rejects(readSaveHeader(text), /altered/);
});

test('any byte changed counts: in the raw data after the text too', async () => {
  const text = await encodeGame(aGame());
  const last = tamper(text, bytes => { bytes[bytes.length - 1] ^= 1; });
  await assert.rejects(decodeGame(last), /altered/);
  const first = tamper(text, bytes => { bytes[0] ^= 1; });
  await assert.rejects(decodeGame(first), /altered/);
});

test('a save in the browser\'s storage, edited there: refused', async () => {
  const store = memoryStorage(), game = aGame();
  const { id } = await saveGame(store, game);
  const key = Array.from({ length: store.length }, (_, k) => store.key(k)).find(name => name.endsWith(`:${id}`));
  store.setItem(key, tamper(store.getItem(key)));
  await assert.rejects(loadSave(store, id), /altered/);
});

test('a .sav file, edited: not imported', async () => {
  const store = memoryStorage();
  const file = encodeSaveFile(tamper(await encodeGame(aGame())));
  await assert.rejects(importSave(store, file), /altered/);
  assert.deepEqual(listSaves(store), [], 'nothing added');
});

test('saves from before the seal: refused as too old, in the storage and as files', async () => {
  const text = await encodeGame(aGame());
  const old = `IH1:${text.slice(text.indexOf(':') + 1)}`;
  await assert.rejects(decodeGame(old), /too old/);
  const oldFile = Uint8Array.of(0x4d, 0x49, 0x52, 0x31, 1, 2, 3); // ('MIR1': the file's old marker)
  await assert.rejects(importSave(memoryStorage(), oldFile), /too old/);
});

test('a save so damaged that it cannot be unpacked is refused as altered too, not in the browser’s own words', async () => {
  const text = await encodeGame(aGame()), half = text.length >> 1;
  for (const damaged of [text.slice(0, half), text.slice(0, half) + '!!' + text.slice(half), text.slice(0, 40) + 'AAAAAAAA' + text.slice(48)]) {
    await assert.rejects(decodeGame(damaged), /altered/);
    await assert.rejects(readSaveHeader(damaged), /altered/);
  }
});
