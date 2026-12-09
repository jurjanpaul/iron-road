// Where trains go: the path to a stop, and a new way for a train on its way. A train reverses only at a station (one it
// calls at or passes through), never on open track. A train sent to another stop, given a new route, or whose track
// is torn up, goes on from where it is; with no way on at all (or no track under it), it is put at a station.
import { findTrainPath, trainPathTime } from './track.js';
import { DIRS } from './dirs.js';
import { openStations } from './company.js';
import { YOU } from './world.js';
import { gradeFactor } from './rules.js';
import { routeOf } from './plans.js';
import { tileIndex, tileIndexOf, pathLength } from './grid.js';

// A train on its way takes up a route anew from where it is: for the first of `first` (stop numbers) it can reach,
// else the stop it can reach soonest; never reversing on open track (wayFrom). Says if it found a way.
export function headOn(g, train, stops, first = []) {
  for (const k of first) { const way = wayFrom(g, train, stops[k]); if (way) { goOn(g, train, way.path, k); return true; } }
  let best = null;
  stops.forEach((id, k) => { const way = wayFrom(g, train, id); if (way && (!best || way.len < best.len)) best = { ...way, k }; });
  if (best) goOn(g, train, best.path, best.k);
  return !!best;
}
// The way from a train on its way to a station: on to the end of the stretch it is on (the square it is heading
// into), then by rail, reversing only at a station, one it calls at or passes through. { path, len } (len: from where
// it is), or null.
export function wayFrom(g, train, id) {
  const a = train.path[train.seg], b = train.path[train.seg + 1] ?? a;
  const dir = DIRS.findIndex(([dx, dy]) => dx === b[0] - a[0] && dy === b[1] - a[1]);
  const tiles = findTrainPath(g.world, { x: b[0], y: b[1], dir: dir < 0 ? undefined : dir }, g.stations[id], YOU, contestedFor(g));
  if (!tiles) return null;
  const path = b === a ? tiles : [a, ...tiles];
  return { path, len: pathLength(path) - (b === a ? 0 : train.segPos) };
}
// on along a new path from where it is (the path starts at the square behind it), for stop k
export function goOn(g, train, path, k) {
  const at = path.length > 1 && train.path ? train.segPos : 0;
  setPath(train, path, k);
  train.segPos = Math.min(at, train.lengths[0] ?? 0);
  train.stopIdx = (k - 1 + train.route.length) % train.route.length; // (the stop it last left, as the route shows it)
}
// Your stations by rail from a train on its way, nearest first (as the track lies now): nearest in time, by the
// fastest ways (hills and mountains slow it down), its own stretch to either end of the square it is on included.
export function nearestByRail(g, train) {
  const a = train.path[train.seg], b = train.path[train.seg + 1] ?? a, f = train.lengths[train.seg] ? train.segPos / train.lengths[train.seg] : 0;
  const L = (train.lengths[train.seg] ?? 0) / gradeFactor(g.world.terrain[tileIndex(g.world, ...b)]), mine = openStations(g).filter(s => s.owner === YOU);
  const far = s => {
    const d = [[a, f * L], [b, (1 - f) * L]].map(([[x, y], extra]) => { const n = trainPathTime(g.world, { x, y }, s, YOU); return n == null ? Infinity : n + extra; });
    return Math.min(...d);
  };
  return mine.map(s => ({ id: s.id, d: far(s) })).filter(x => x.d < Infinity).sort((p, q) => p.d - q.d).map(x => x.id);
}
// Each of your trains on its way: your stations nearest it by rail, nearest first, as the track lies now (taken before
// track is torn up: where a train is put if its way goes from under it). train id -> station ids
export const nearestBefore = g => new Map(g.trains.filter(t => t.state === 'moving').map(t => [t.id, nearestByRail(g, t)]));

// Track torn up (`cleared` squares, `cut` links as [i, j] pairs, flat): your trains on their way over it go another
// way from where they are, or are put at the station that was nearest (`nearest`, from nearestBefore). A train on a
// link taken out, between two squares that stay, is as one on track gone from under it.
export function trainsOffGoneTrack(g, cleared, cut, nearest) {
  const removed = new Set(cleared), gone = new Set();
  for (let k = 0; k < cut.length; k += 2) gone.add(`${cut[k]}>${cut[k + 1]}`).add(`${cut[k + 1]}>${cut[k]}`);
  if (!cut.length) return;
  for (const t of g.trains) {
    if (t.state !== 'moving' || !t.path) continue;
    const at = t.path.map(([x, y]) => tileIndex(g.world, x, y));
    if (!at.some((i, k) => removed.has(i) || (k && gone.has(`${at[k - 1]}>${i}`)))) continue;
    const under = gone.has(`${at[t.seg]}>${at[t.seg + 1]}`) ? new Set([...removed, at[t.seg], at[t.seg + 1]]) : removed;
    trackLost(g, t, under, nearest.get(t.id) ?? []);
  }
}

// Put at a station (the track under it gone, or no way on it may take): out of sight there; from there it sets off
// as a new train would, if its route takes it anywhere (departFrom), and otherwise waits, out of sight, for one that
// does. No station at all: it waits where it is, out of sight.
export function relocate(g, train, id) {
  train.path = null; train.state = 'stuck'; train.timer = 1; train.vanished = true;
  delete train.goTo;
  if (id != null) train.at = id;
}
// Track torn up (a rate war lost) on a train's way: under it, it is put at the station of yours that was nearest by
// rail before (`nearest`, as the track lay then); further on, it takes up its route anew from where it is, if it can.
export function trackLost(g, train, removed, nearest) {
  const gone = ([x, y]) => removed.has(tileIndex(g.world, x, y));
  const under = gone(train.path[train.seg]) || gone(train.path[train.seg + 1] ?? train.path[train.seg]);
  if (!under && headOn(g, train, routeOf(train), [train.nextIdx])) return;
  relocate(g, train, nearest.find(id => g.stations[id].owner === YOU && g.world.track[tileIndexOf(g.world, g.stations[id])]));
}

// Of a route's stops, the one nearest by rail from a place: { k, path } or null.
export function nearestStop(g, from, stops) {
  let best = null;
  stops.forEach((id, k) => {
    const path = findTrainPath(g.world, from, g.stations[id], YOU, contestedFor(g));
    const len = path && pathLength(path);
    if (path && (!best || len < best.len)) best = { k, path, len };
  });
  return best;
}
const contestedFor = g => new Set(g.rateWars.filter(w => w.owners[0] === YOU).map(w => g.stations[w.stations[1]]).map(s => tileIndexOf(g.world, s)));
export function setPath(train, path, nextIdx) {
  if (path.length < 2) path = [path[0], path[0]]; // (already there, as after turning at its station: it arrives at once)
  train.path = path;
  train.lengths = path.slice(1).map(([x, y], k) => Math.hypot(x - path[k][0], y - path[k][1]));
  train.pos = 0; train.seg = 0; train.segPos = 0;
  train.nextIdx = nextIdx;
  train.state = 'moving';
  delete train.vanished; // (on its way: in sight)
}


// Routes between stations are reused until the track changes.
export function trainRoute(g, from, to) {
  if (g.routeCache.version !== g.trackVersion) { g.routeCache.clear(); g.routeCache.version = g.trackVersion; }
  const key = `${from.id}>${to.id}`;
  if (!g.routeCache.has(key)) {
    // a station you are fighting a rate war for is on the defender's ground, but your trains may run in
    g.routeCache.set(key, findTrainPath(g.world, from, to, YOU, contestedFor(g)));
  }
  return g.routeCache.get(key);
}
