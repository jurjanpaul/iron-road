// Saved games.
//
// Format: everything in the game state is saved generically, so state added in the
// future is included automatically. The land is not stored: it is the same in every game on a map, and is built
// again on loading. A save keeps its own towns and industries (VARIED: what the game's variation picked at its start,
// so a later change to how variation works leaves older saves as they were), and of the rest of the world only what
// differs from the fresh land (track, stations...). Large typed arrays travel as
// raw bytes after the JSON, and the lot is deflate-compressed, then base64'd for
// localStorage.
import { createGame, SCENARIOS, MONTHS, worldFor } from './game.js';
import { flatWorld } from './world.js';

const FORMAT = 'IH1:'; // container: deflated bytes, base64

// The game's version, shown with each save, and the save format number. Bump
// SAVE_FORMAT whenever saved state changes shape, and add a migration from the
// previous format. Saves older than MIN_SAVE_FORMAT can no longer be upgraded.
export const GAME_VERSION = '0.20.0';
export const SAVE_FORMAT = 14;
export const MIN_SAVE_FORMAT = 9; // earlier saves are no longer supported (before 9, saves did not keep their towns and industries)
// MIGRATIONS[n] turns a format-n state (plain data, before the game is rebuilt) into format n + 1;
// it also gets the map size { w, h }.
// Missing top-level fields are filled in from a fresh game, so migrations only fix what that can't.
export const MIGRATIONS = {
  // 9 → 10: a train's wagons and their loads, kept as two lists side by side (cars, cargo), become one list of wagons
  9: state => ({ ...state, trains: (state.trains ?? []).map(({ cars = [], cargo = [], ...t }) => ({ ...t, wagons: cars.map((type, k) => ({ type, load: cargo[k] ?? null })) })) }),
  // 10 → 11: a train's route, a list of station ids (stops), becomes a list of stops, each { station }
  10: state => ({ ...state, trains: (state.trains ?? []).map(t => Object.fromEntries(Object.entries(t).map(([k, v]) => (k === 'stops' ? ['route', v.map(station => ({ station }))] : [k, v])))) }),
  // 11 → 12: each stop names the wagons the train leaves it with (null: as it came). The first: the wagons the train
  // has, or was to have at its next stop (newCars, gone now); that next stop too, so it still changes there.
  11: state => ({ ...state, trains: (state.trains ?? []).map(({ newCars, ...t }) => {
    const first = newCars ?? t.wagons.map(w => w.type);
    const route = t.route.map((s, k) => ({ ...s, wagons: k === 0 ? [...first] : null }));
    if (newCars && t.state === 'moving' && route[t.nextIdx]) route[t.nextIdx].wagons = [...newCars];
    return { ...t, route };
  }) }),
  // 12 → 13: no more "same" stops (null: as it came): each gets the wagons of the stop before it, as the train had there.
  12: state => ({ ...state, trains: (state.trains ?? []).map(t => {
    let before = [];
    return { ...t, route: t.route.map(s => { before = s.wagons ?? before; return { ...s, wagons: [...before] }; }) };
  }) }),
  // 13 → 14: an annual report's news names its year (it was only in the headline)
  13: state => ({ ...state, news: (state.news ?? []).map(n => (n.kind === 'report' && n.year == null ? { ...n, year: +n.headline.match(/\d{4}/)?.[0] || null } : n)) }),
};
// Steps that need the rebuilt game: AFTER[n] runs after loading a format-n save (or older).
const AFTER = {};
const CURRENT = { format: SAVE_FORMAT, min: MIN_SAVE_FORMAT, migrations: MIGRATIONS, after: AFTER };
const TRANSIENT = new Set(['routeCache', 'events']); // rebuilt as needed; what the screen has yet to show
const TYPED = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array, Float32Array, Float64Array };
const isTyped = v => ArrayBuffer.isView(v) && !(v instanceof DataView);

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
const cloneFresh = world => Object.fromEntries(Object.entries(world).map(([k, v]) => [k, isTyped(v) ? v.slice() : structuredClone(v)]));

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
  if (value instanceof Set) return { $set: [...value].map(v => pack(v, blobs)) };
  if (value instanceof Map) return { $map: [...value].map(([k, v]) => [pack(k, blobs), pack(v, blobs)]) };
  if (Array.isArray(value)) return value.map(v => pack(v, blobs));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(value)))
      if (!d.get && typeof d.value !== 'function') out[k] = pack(d.value, blobs);
    return out;
  }
  return value;
}

function unpack(value, bytes, cursor) {
  if (Array.isArray(value)) return value.map(v => unpack(v, bytes, cursor));
  if (!value || typeof value !== 'object') return value;
  if (value.$ta) {
    const arr = new TYPED[value.$ta](bytes.slice(cursor.at, cursor.at + value.n).buffer);
    cursor.at += value.n;
    return arr;
  }
  if (value.$set) return new Set(value.$set.map(v => unpack(v, bytes, cursor)));
  if (value.$map) return new Map(value.$map.map(([k, v]) => [unpack(k, bytes, cursor), unpack(v, bytes, cursor)]));
  return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, unpack(v, bytes, cursor)]));
}

// ---------- bytes <-> text ----------
async function pipe(bytes, stream) {
  return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
}
function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromBase64 = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

export async function encodeGame(g, { format = SAVE_FORMAT } = {}) {
  const fresh = freshWorld(g.worldSpec, g.world.w, g.world.h);
  const world = {};
  for (const [k, v] of Object.entries(g.world)) if (VARIED.has(k) || !same(v, fresh[k])) world[k] = v;
  const state = {};
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(g)))
    if (!d.get && !TRANSIENT.has(k)) state[k] = d.value;
  state.world = world;
  state.scenario = g.scenario.id;
  const blobs = [];
  const json = new TextEncoder().encode(JSON.stringify({ format, version: GAME_VERSION, w: g.world.w, h: g.world.h, state: pack(state, blobs) }));
  const size = 4 + json.length + blobs.reduce((n, b) => n + b.byteLength, 0);
  const bytes = new Uint8Array(size);
  new DataView(bytes.buffer).setUint32(0, json.length);
  bytes.set(json, 4);
  let at = 4 + json.length;
  for (const b of blobs) { bytes.set(new Uint8Array(b.buffer, b.byteOffset, b.byteLength), at); at += b.byteLength; }
  return FORMAT + toBase64(await pipe(bytes, new CompressionStream('deflate-raw')));
}

async function readSave(text) {
  if (!text.startsWith(FORMAT)) throw new Error('Unknown save format');
  const bytes = await pipe(fromBase64(text.slice(FORMAT.length)), new DecompressionStream('deflate-raw'));
  const len = new DataView(bytes.buffer).getUint32(0);
  return { bytes, len, data: JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + len))) };
}

export async function readSaveHeader(text) {
  const { data } = await readSave(text);
  return { format: data.format, version: data.version };
}

// Can a save with this format be loaded by this version of the game?
export function saveCompatibility({ format, version }, current = CURRENT) {
  if (format > current.format) return { ok: false, reason: `Saved by a newer version (${version}) of the game` };
  if (format < current.min) return { ok: false, reason: `Saved by an older version (${version}) that is too old to load` };
  return { ok: true };
}

export async function decodeGame(text, current = CURRENT) {
  const { bytes, len, data } = await readSave(text);
  const compat = saveCompatibility(data, current);
  if (!compat.ok) throw new Error(compat.reason);
  let state = unpack(data.state, bytes, { at: 4 + len });
  for (let f = data.format; f < current.format; f++) state = current.migrations[f](state, { w: data.w, h: data.h });
  const fresh = freshWorld(state.worldSpec, data.w, data.h);
  const world = Object.assign(cloneFresh(Object.fromEntries(Object.entries(fresh).filter(([k]) => !VARIED.has(k)))), state.world);
  const g = createGame({ world, map: state.scenario });
  for (const [k, v] of Object.entries(state)) if (k !== 'world' && k !== 'scenario') g[k] = v;
  g.scenario = SCENARIOS[state.scenario] ?? SCENARIOS.us;
  for (let f = data.format; f < current.format; f++) current.after?.[f]?.(g);
  return g;
}

// ---------- the save list in localStorage ----------
const INDEX = 'ironhorse:saves';
const slot = id => `ironhorse:save:${id}`;

// (only games that are really there: one whose data has gone, whatever the reason, is dropped from the list)
export function listSaves(storage) {
  try {
    const all = JSON.parse(storage.getItem(INDEX) ?? '[]') ?? [];
    const there = all.filter(s => !!storage.getItem(slot(s.id))); // (empty: as good as gone)
    if (there.length < all.length) try { storage.setItem(INDEX, JSON.stringify(there)); } catch {}
    return there.sort((a, b) => b.savedAt - a.savedAt);
  } catch { return []; }
}

// (auto: the automatic save, one only, replaced each time: see ui.js)
export async function saveGame(storage, g, now = Date.now(), { auto = false } = {}) {
  const id = auto ? 'auto' : `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const meta = {
    id, map: g.scenario.name, company: g.company, savedAt: now, date: `${MONTHS[g.date.month]} ${g.date.year}`,
    format: SAVE_FORMAT, version: GAME_VERSION, ...(auto ? { auto: true } : {}),
  };
  let had = true; // (a failed save never takes away an earlier one under the same name: the autosave)
  try {
    had = !!storage.getItem(slot(id)); // (an empty one is as good as none: see listSaves)
    const text = await encodeGame(g);
    meta.size = text.length;
    storage.setItem(slot(id), text);
    storage.setItem(INDEX, JSON.stringify([...listSaves(storage).filter(s => s.id !== id), meta]));
    return { ok: true, ...meta };
  } catch (e) {
    if (!had) try { storage.removeItem(slot(id)); } catch {}
    return { ok: false, error: `Could not save: the browser's storage is full or unavailable (${e.message})` };
  }
}

export async function loadSave(storage, id) {
  const text = storage.getItem(slot(id));
  if (!text) throw new Error('That saved game is missing');
  return decodeGame(text);
}

export function deleteSave(storage, id) {
  try { storage.removeItem(slot(id)); } catch {}
  try { storage.setItem(INDEX, JSON.stringify(listSaves(storage).filter(s => s.id !== id))); } catch {}
}
