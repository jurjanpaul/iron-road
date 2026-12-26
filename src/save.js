// Saved games.
//
// Format: everything in the game state is saved generically, so state added in the
// future is included automatically. The land is not stored: it is the same in every game on a map, and is built
// again on loading. A save keeps its own towns and industries (VARIED: what the game's variation picked at its start,
// so a later change to how variation works leaves older saves as they were), and of the rest of the world only what
// differs from the fresh land (track, stations...). Large typed arrays travel as
// raw bytes after the JSON, and the lot is deflate-compressed, then base64'd for
// localStorage. In front of it all, a seal (sealOf): a save changed afterwards no longer matches it, and is refused.
import { createGame, SCENARIOS, worldFor } from './game.js';
import { thisMonth } from './company.js';
import { nameAll } from './titles.js';
import { titlesFromNames, metaFromWords } from './old-saves.js';
import { flatWorld } from './world.js';
import { english, say } from './lang/index.js';

const FORMAT = 'IH2:'; // container: deflated bytes, base64 (IH1: before saves were sealed)
const UNSEALED = 'IH1:';

// The game's version, shown with each save, and the save format number. Bump
// SAVE_FORMAT whenever saved state changes shape, and add a migration from the
// previous format. Saves older than MIN_SAVE_FORMAT can no longer be upgraded.
export const GAME_VERSION = '0.22.0';
export const SAVE_FORMAT = 16;
const MIN_SAVE_FORMAT = 15; // earlier saves are no longer supported (before 15, saves were not sealed)
// MIGRATIONS[n] turns a format-n state (plain data, before the game is rebuilt) into format n + 1;
// it also gets the map size { w, h }.
// Missing top-level fields are filled in from a fresh game, so migrations only fix what that can't.
const MIGRATIONS = {
  15: titlesFromNames, // names, dates and news were kept in English words
};
// Steps that need the rebuilt game: AFTER[n] runs after loading a format-n save (or older).
const AFTER = {};
const CURRENT = { format: SAVE_FORMAT, min: MIN_SAVE_FORMAT, migrations: MIGRATIONS, after: AFTER };
const TRANSIENT = new Set(['routeCache', 'events']); // rebuilt as needed; what the screen has yet to show
const TYPED = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
const isTyped = value => ArrayBuffer.isView(value) && !(value instanceof DataView);

// ---------- regenerating maps (cached: the same map is often saved many times) ----------
// What a game's variation picks, kept in every save; the rest of a fresh map is its land, the same in every game.
const VARIED = new Set(['cities', 'industries', 'cityAt', 'industryAt', 'vary']);
const landSpec = ({ vary, ...spec }) => spec;
const freshCache = new Map();
// The fresh land of a map: of any game on it, before play (its towns and industries are not used: see VARIED)
function freshWorld(spec, w, h) {
  const key = JSON.stringify(spec ? landSpec(spec) : { flat: [w, h] });
  if (!freshCache.has(key)) {
    freshCache.clear();
    freshCache.set(key, !spec ? flatWorld(w, h) : worldFor(landSpec(spec)));
  }
  return freshCache.get(key);
}
// A new game's map, as it was before play: kept (a copy), so the first save needn't draw the map again (which takes
// a moment, and memory, on a phone: the automatic save comes unasked). Its land is the land of every game on it.
export function rememberFresh(spec, world) {
  if (!spec) return;
  freshCache.clear();
  freshCache.set(JSON.stringify(landSpec(spec)), cloneFresh(world));
}
const cloneFresh = world => Object.fromEntries(Object.entries(world).map(([key, value]) => [key, isTyped(value) ? value.slice() : structuredClone(value)]));

function same(a, b) {
  if (isTyped(a)) {
    if (!isTyped(b) || a.constructor !== b.constructor || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && !(a[i] !== a[i] && b[i] !== b[i])) return false;
    return true;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

// ---------- generic packing: typed arrays to a binary tail, Sets and Maps tagged ----------
function pack(value, blobs) {
  if (isTyped(value)) { blobs.push(value); return { $ta: value.constructor.name, n: value.byteLength }; }
  if (value instanceof Set) return { $set: [...value].map(item => pack(item, blobs)) };
  if (value instanceof Map) return { $map: [...value].map(([key, val]) => [pack(key, blobs), pack(val, blobs)]) };
  if (Array.isArray(value)) return value.map(item => pack(item, blobs));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value)))
      if (!descriptor.get && typeof descriptor.value !== 'function') out[key] = pack(descriptor.value, blobs);
    return out;
  }
  return value;
}

function unpack(value, bytes, cursor) {
  if (Array.isArray(value)) return value.map(item => unpack(item, bytes, cursor));
  if (!value || typeof value !== 'object') return value;
  if (value.$ta) {
    const arr = new TYPED[value.$ta](bytes.slice(cursor.at, cursor.at + value.n).buffer);
    cursor.at += value.n;
    return arr;
  }
  if (value.$set) return new Set(value.$set.map(item => unpack(item, bytes, cursor)));
  if (value.$map) return new Map(value.$map.map(([key, val]) => [unpack(key, bytes, cursor), unpack(val, bytes, cursor)]));
  return Object.fromEntries(Object.entries(value).map(([key, val]) => [key, unpack(val, bytes, cursor)]));
}

// ---------- bytes <-> text ----------
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}
const fromBase64 = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));

export async function encodeGame(game, { format = SAVE_FORMAT } = {}) {
  const fresh = freshWorld(game.worldSpec, game.world.w, game.world.h);
  const world = {};
  for (const [key, value] of Object.entries(game.world)) if (VARIED.has(key) || !same(value, fresh[key])) world[key] = value;
  const state = {};
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(game)))
    if (!descriptor.get && !TRANSIENT.has(key)) state[key] = descriptor.value;
  state.world = world;
  state.scenario = game.scenario.id;
  const blobs = [];
  const json = new TextEncoder().encode(JSON.stringify({ format, version: GAME_VERSION, w: game.world.w, h: game.world.h, state: pack(state, blobs) }));
  const size = 4 + json.length + blobs.reduce((sum, blob) => sum + blob.byteLength, 0);
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, json.length);
  bytes.set(json, 4);
  let at = 4 + json.length;
  for (const blob of blobs) { bytes.set(new Uint8Array(blob.buffer, blob.byteOffset, blob.byteLength), at); at += blob.byteLength; }
  const sealed = new Uint8Array(SEAL + size);
  sealed.set(bytes, SEAL);
  sealed.set(sealOf(bytes));
  return FORMAT + toBase64(await pipe(sealed, new CompressionStream('deflate-raw')));
}

// The seal: a hash of the save's bytes, begun with a key of the game's own, so that one can't simply be worked out
// again for a changed save. (Not proof against someone who digs the key out of the game's code: only against
// changing a save by hand.) Four 32-bit lanes, each byte mixed into all of them, then mixed together at the end.
const SEAL = 16; // bytes
const KEY = new TextEncoder().encode('Magnate of the Iron Road · sealed by the Board of Directors, 1830');
function sealOf(bytes) {
  let h1 = 0x9e3779b9, h2 = 0x85ebca6b, h3 = 0xc2b2ae35, h4 = 0x27d4eb2f;
  const mix = byte => {
    h1 = h2 ^ Math.imul(h1 ^ byte, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ byte, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ byte, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ byte, 2716044179);
  };
  for (const byte of KEY) mix(byte);
  for (let i = 0; i < bytes.length; i++) mix(bytes[i]);
  mix(bytes.length & 0xff); mix((bytes.length >>> 8) & 0xff); mix((bytes.length >>> 16) & 0xff); mix(bytes.length >>> 24);
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067); h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213); h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4; h2 ^= h1; h3 ^= h1; h4 ^= h1;
  const seal = new Uint8Array(SEAL), view = new DataView(seal.buffer);
  [h1, h2, h3, h4].forEach((lane, k) => view.setUint32(4 * k, lane >>> 0));
  return seal;
}
const sameBytes = (a, b) => a.length === b.length && a.every((byte, i) => byte === b[i]);

// (damaged so that it cannot be unpacked: nothing, so not as it was sealed; the browser's own words for it would say
// nothing to a player)
async function unsealed(text) {
  try { return await pipe(fromBase64(text), new DecompressionStream('deflate-raw')); } catch { return new Uint8Array(); }
}
async function readSave(text) {
  if (text.startsWith(UNSEALED)) throw new Error(say('saves.tooOld'));
  if (!text.startsWith(FORMAT)) throw new Error(say('saves.unknownFormat'));
  const sealed = await unsealed(text.slice(FORMAT.length));
  const bytes = sealed.slice(SEAL);
  if (sealed.length < SEAL + 4 || !sameBytes(sealed.subarray(0, SEAL), sealOf(bytes))) throw new Error(say('saves.altered'));
  const len = new DataView(bytes.buffer).getUint32(0);
  return { bytes, len, data: JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len))) };
}

export async function readSaveHeader(text) {
  const { data } = await readSave(text);
  return { format: data.format, version: data.version };
}

// Can a save with this format be loaded by this version of the game?
export function saveCompatibility({ format, version }, current = CURRENT) {
  if (format > current.format) return { ok: false, reason: say('saves.newer', { version }) };
  if (format < current.min) return { ok: false, reason: say('saves.older', { version }) };
  return { ok: true };
}

export async function decodeGame(text, current = CURRENT) {
  const { bytes, len, data } = await readSave(text);
  const compat = saveCompatibility(data, current);
  if (!compat.ok) throw new Error(compat.reason);
  let state = unpack(data.state, bytes, { at: 4 + len });
  for (let fmt = data.format; fmt < current.format; fmt++) state = current.migrations[fmt](state, { w: data.w, h: data.h });
  const fresh = freshWorld(state.worldSpec, data.w, data.h);
  const world = Object.assign(cloneFresh(Object.fromEntries(Object.entries(fresh).filter(([key]) => !VARIED.has(key)))), state.world);
  const game = createGame({ world, map: state.scenario });
  for (const [key, value] of Object.entries(state)) if (key !== 'world' && key !== 'scenario') game[key] = value;
  game.scenario = SCENARIOS[state.scenario] ?? SCENARIOS.us;
  nameAll(game);
  for (let fmt = data.format; fmt < current.format; fmt++) current.after?.[fmt]?.(game);
  return game;
}

// ---------- the save list in localStorage ----------
const INDEX = 'ironhorse:saves';
const slot = id => `ironhorse:save:${id}`;

// (only games that are really there: one whose data has gone, whatever the reason, is dropped from the list)
export function listSaves(storage) {
  try {
    const all = JSON.parse(storage.getItem(INDEX) ?? '[]') ?? [];
    const there = all.filter(save => !!storage.getItem(slot(save.id))); // (empty: as good as gone)
    if (there.length < all.length) try { storage.setItem(INDEX, JSON.stringify(there)); } catch {}
    return there.map(metaFromWords).sort((a, b) => b.savedAt - a.savedAt);
  } catch { return []; }
}

// (auto: the automatic save, one only, replaced each time: see ui.js)
export async function saveGame(storage, game, now = Date.now(), { auto = false } = {}) {
  const id = auto ? 'auto' : `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const meta = {
    id, map: game.scenario.id, company: game.company, savedAt: now, date: thisMonth(game),
    format: SAVE_FORMAT, version: GAME_VERSION, ...(auto ? { auto: true } : {}),
  };
  let had = true; // (a failed save never takes away an earlier one under the same name: the autosave)
  try {
    had = !!storage.getItem(slot(id)); // (an empty one is as good as none: see listSaves)
    const text = await encodeGame(game);
    meta.size = text.length;
    storage.setItem(slot(id), text);
    storage.setItem(INDEX, JSON.stringify([...listSaves(storage).filter(save => save.id !== id), meta]));
    return { ok: true, ...meta };
  } catch (e) {
    if (!had) try { storage.removeItem(slot(id)); } catch {}
    return { ok: false, error: say('saves.noRoomToSave', { detail: e.message }) };
  }
}

export async function loadSave(storage, id) {
  const text = storage.getItem(slot(id));
  if (!text) throw new Error(say('saves.missing'));
  return decodeGame(text);
}

export function deleteSave(storage, id) {
  try { storage.removeItem(slot(id)); } catch {}
  try { storage.setItem(INDEX, JSON.stringify(listSaves(storage).filter(save => save.id !== id))); } catch {}
}

// ---------- a saved game as a downloadable binary file (.sav) ----------
// The file is the save's own payload — the bytes the base64 in localStorage stands for — behind a short magic, so an
// imported file can be told apart from anything else. The save already carries its metadata (version, map, company,
// date), so the container needs nothing more.
const FILE_MAGIC = Uint8Array.of(0x4d, 0x49, 0x52, 0x32); // 'MIR2' (MIR1: before saves were sealed)
const UNSEALED_MAGIC = Uint8Array.of(0x4d, 0x49, 0x52, 0x31);
const hasMagic = (bytes, magic = FILE_MAGIC) => bytes.length >= magic.length && magic.every((byte, i) => bytes[i] === byte);

export function encodeSaveFile(saveText) {
  if (!saveText?.startsWith(FORMAT)) throw new Error(say('saves.noSave'));
  const payload = fromBase64(saveText.slice(FORMAT.length));
  const bytes = new Uint8Array(FILE_MAGIC.length + payload.length);
  bytes.set(FILE_MAGIC);
  bytes.set(payload, FILE_MAGIC.length);
  return bytes;
}

export function decodeSaveFile(data) {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (hasMagic(bytes, UNSEALED_MAGIC)) throw new Error(say('saves.tooOld'));
  if (!hasMagic(bytes)) throw new Error(say('saves.noSaveFile'));
  return FORMAT + toBase64(bytes.subarray(FILE_MAGIC.length));
}

// A safe, telling filename: the game name, the company and the in-game date.
const fileWord = text => String(text).normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
export function saveFileName(meta) {
  return ['magnate', fileWord(meta.company), meta.date && fileWord(typeof meta.date === 'object' ? english.say('date', meta.date) : meta.date)].filter(Boolean).join('-') + '.sav';
}

// The bytes of a stored game and a filename for them.
export function exportSave(storage, id) {
  const text = storage.getItem(slot(id));
  if (!text) throw new Error(say('saves.missing'));
  const meta = listSaves(storage).find(save => save.id === id) ?? { company: 'game' };
  return { bytes: encodeSaveFile(text), name: saveFileName(meta) };
}

// Bring a .sav file in as a new saved game (never overwriting one). Rejects anything that is not a save this version
// can load. Returns the new save's meta.
export async function importSave(storage, data, now = Date.now()) {
  const text = decodeSaveFile(data);
  const header = await readSaveHeader(text);
  const compat = saveCompatibility(header);
  if (!compat.ok) throw new Error(compat.reason);
  const game = await decodeGame(text); // proves it really loads, and gives its details
  const id = `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const meta = { id, map: game.scenario.id, company: game.company, savedAt: now, date: thisMonth(game),
    format: header.format, version: header.version, size: text.length };
  try {
    storage.setItem(slot(id), text);
    storage.setItem(INDEX, JSON.stringify([...listSaves(storage).filter(save => save.id !== id), meta]));
  } catch (e) {
    try { storage.removeItem(slot(id)); } catch {}
    throw new Error(say('saves.noRoomToImport', { detail: e.message }));
  }
  return meta;
}
