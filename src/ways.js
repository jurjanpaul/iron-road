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
export function headOn(game, train, stops, first = []) {
  for (const k of first) { const way = wayFrom(game, train, stops[k]); if (way) { goOn(game, train, way.path, k); return true; } }
  let best = null;
  stops.forEach((id, k) => { const way = wayFrom(game, train, id); if (way && (!best || way.len < best.len)) best = { ...way, k }; });
  if (best) goOn(game, train, best.path, best.k);
  return !!best;
}
// The way from a train on its way to a station: on to the end of the stretch it is on (the square it is heading
// into), then by rail, reversing only at a station, one it calls at or passes through. { path, len } (len: from where
// it is), or null.
export function wayFrom(game, train, id) {
  const behind = train.path[train.seg], ahead = train.path[train.seg + 1] ?? behind;
  const dir = DIRS.findIndex(([dx, dy]) => dx === ahead[0] - behind[0] && dy === ahead[1] - behind[1]);
  const tiles = findTrainPath(game.world, { x: ahead[0], y: ahead[1], dir: dir < 0 ? undefined : dir }, game.stations[id], YOU, contestedFor(game));
  if (!tiles) return null;
  const path = ahead === behind ? tiles : [behind, ...tiles];
  return { path, len: pathLength(path) - (ahead === behind ? 0 : train.segPos) };
}
// on along a new path from where it is (the path starts at the square behind it), for stop k
export function goOn(game, train, path, k) {
  const pos = path.length > 1 && train.path ? train.segPos : 0;
  setPath(train, path, k);
  train.segPos = Math.min(pos, train.lengths[0] ?? 0);
  train.stopIdx = (k - 1 + train.route.length) % train.route.length; // (the stop it last left, as the route shows it)
}
// Your stations by rail from a train on its way, nearest first (as the track lies now): nearest in time, by the
// fastest ways (hills and mountains slow it down), its own stretch to either end of the square it is on included.
export function nearestByRail(game, train) {
  const behind = train.path[train.seg], ahead = train.path[train.seg + 1] ?? behind, frac = train.lengths[train.seg] ? train.segPos / train.lengths[train.seg] : 0;
  const legTime = (train.lengths[train.seg] ?? 0) / gradeFactor(game.world.terrain[tileIndex(game.world, ...ahead)]), mine = openStations(game).filter(station => station.owner === YOU);
  const far = station => {
    const times = [[behind, frac * legTime], [ahead, (1 - frac) * legTime]].map(([[x, y], extra]) => { const time = trainPathTime(game.world, { x, y }, station, YOU); return time == null ? Infinity : time + extra; });
    return Math.min(...times);
  };
  return mine.map(station => ({ id: station.id, d: far(station) })).filter(rec => rec.d < Infinity).sort((left, right) => left.d - right.d).map(rec => rec.id);
}
// Each of your trains on its way: your stations nearest it by rail, nearest first, as the track lies now (taken before
// track is torn up: where a train is put if its way goes from under it). train id -> station ids
export const nearestBefore = game => new Map(game.trains.filter(train => train.state === 'moving').map(train => [train.id, nearestByRail(game, train)]));

// Track torn up (`cleared` squares, `cut` links as [i, j] pairs, flat): your trains on their way over it go another
// way from where they are, or are put at the station that was nearest (`nearest`, from nearestBefore). A train on a
// link taken out, between two squares that stay, is as one on track gone from under it.
export function trainsOffGoneTrack(game, cleared, cut, nearest) {
  const removed = new Set(cleared), gone = new Set();
  for (let k = 0; k < cut.length; k += 2) gone.add(`${cut[k]}>${cut[k + 1]}`).add(`${cut[k + 1]}>${cut[k]}`);
  if (!cut.length) return;
  for (const train of game.trains) {
    if (train.state !== 'moving' || !train.path) continue;
    const tiles = train.path.map(([x, y]) => tileIndex(game.world, x, y));
    if (!tiles.some((i, k) => removed.has(i) || (k && gone.has(`${tiles[k - 1]}>${i}`)))) continue;
    const under = gone.has(`${tiles[train.seg]}>${tiles[train.seg + 1]}`) ? new Set([...removed, tiles[train.seg], tiles[train.seg + 1]]) : removed;
    trackLost(game, train, under, nearest.get(train.id) ?? []);
  }
}

// Put at a station (the track under it gone, or no way on it may take): out of sight there; from there it sets off
// as a new train would, if its route takes it anywhere (departFrom), and otherwise waits, out of sight, for one that
// does. No station at all: it waits where it is, out of sight.
export function relocate(game, train, id) {
  train.path = null; train.state = 'stuck'; train.timer = 1; train.vanished = true;
  delete train.goTo;
  if (id != null) train.at = id;
}
// Track torn up (a rate war lost) on a train's way: under it, it is put at the station of yours that was nearest by
// rail before (`nearest`, as the track lay then); further on, it takes up its route anew from where it is, if it can.
export function trackLost(game, train, removed, nearest) {
  const gone = ([x, y]) => removed.has(tileIndex(game.world, x, y));
  const under = gone(train.path[train.seg]) || gone(train.path[train.seg + 1] ?? train.path[train.seg]);
  if (!under && headOn(game, train, routeOf(train), [train.nextIdx])) return;
  relocate(game, train, nearest.find(id => game.stations[id].owner === YOU && game.world.track[tileIndexOf(game.world, game.stations[id])]));
}

// Of a route's stops, the one nearest by rail from a place: { k, path } or null.
export function nearestStop(game, from, stops) {
  let best = null;
  stops.forEach((id, k) => {
    const path = findTrainPath(game.world, from, game.stations[id], YOU, contestedFor(game));
    const len = path && pathLength(path);
    if (path && (!best || len < best.len)) best = { k, path, len };
  });
  return best;
}
const contestedFor = game => new Set(game.rateWars.filter(war => war.owners[0] === YOU).map(war => game.stations[war.stations[1]]).map(station => tileIndexOf(game.world, station)));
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
export function trainRoute(game, from, to) {
  if (game.routeCache.version !== game.trackVersion) { game.routeCache.clear(); game.routeCache.version = game.trackVersion; }
  const key = `${from.id}>${to.id}`;
  if (!game.routeCache.has(key)) {
    // a station you are fighting a rate war for is on the defender's ground, but your trains may run in
    game.routeCache.set(key, findTrainPath(game.world, from, to, YOU, contestedFor(game)));
  }
  return game.routeCache.get(key);
}
