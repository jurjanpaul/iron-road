import { DIRS, opposite, isDiagonal, turnOk, stepLength } from './dirs.js';
import { T, isWater, NO_OWNER, YOU } from './world.js';
import { inBounds, tileIndex, tileIndexOf, tileX, tileY, tileXY } from './grid.js';
import { MinHeap } from './heap.js';
import { gradeFactor } from './rules.js';

export const TERRAIN_COST = { [T.CLEAR]: 4000, [T.WOODS]: 6000, [T.HILLS]: 12000, [T.MOUNTAINS]: 25000 };
export const BRIDGE_COST = 40000;
export const CITY_RIGHT_OF_WAY = 2000;
const NO_DIR = 8;

export function segmentCost(world, x, y, d) {
  const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
  if (!inBounds(world, x, y) || !inBounds(world, nx, ny)) return Infinity;
  const i = tileIndex(world, nx, ny);
  const terrain = world.terrain[i];
  if (isWater(world.terrain[tileIndex(world, x, y)]) || isWater(terrain) || world.industryAt[i] >= 0) return Infinity;
  let cost = TERRAIN_COST[terrain];
  if (isDiagonal(d)) cost *= 1.4;
  if (world.river[i]) cost += BRIDGE_COST;
  if (world.cityAt[i] >= 0) cost += CITY_RIGHT_OF_WAY;
  return Math.round(cost);
}

// Does `owner` have track or a station on this square?
export const hasTrack = (world, x, y, owner = YOU) => {
  if (!inBounds(world, x, y)) return false;
  const i = tileIndex(world, x, y);
  return world.trackOwner[i] === owner && (world.track[i] !== 0 || world.stationAt[i] >= 0);
};
const othersOwn = (world, i, owner) => world.trackOwner[i] !== NO_OWNER && world.trackOwner[i] !== owner;
const nextIndex = (world, x, y, d) => tileIndex(world, x + DIRS[d][0], y + DIRS[d][1]);

// A diagonal step from (x, y) in direction d crosses the other diagonal between the same four squares,
// if there is track along it: an X with no square of its own. Its direction, from (x + dx, y):
const crossDir = d => DIRS.findIndex(([dx, dy]) => dx === -DIRS[d][0] && dy === DIRS[d][1]);
const crossesDiagonal = (world, x, y, d) => isDiagonal(d) && linked(world, x + DIRS[d][0], y, crossDir(d));
// As in the original, a competitor's track may not be crossed at all: not through a square of it, and
// not diagonally across it either (between its squares).
export const crossesCompetitor = (world, x, y, d, owner) =>
  crossesDiagonal(world, x, y, d) && (othersOwn(world, tileIndex(world, x + DIRS[d][0], y), owner) || othersOwn(world, tileIndex(world, x, y + DIRS[d][1]), owner));

const octile = (ax, ay, bx, by) => {
  const dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
  return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
};

// Generic A* over (tile, incoming direction) states. `step(x, y, d, dirIn)` returns
// the cost of moving from (x,y) in direction d (having arrived going dirIn), or Infinity.
function search(world, from, to, step, hScale, startOk = () => true, endOk = () => true, pivot = () => false) {
  const start = tileIndexOf(world, from) * 9 + (from.dir ?? NO_DIR); // (from.dir: arriving there that way, as a train on its way)
  const goal = tileIndexOf(world, to);
  const gScore = new Map([[start, 0]]);
  const prev = new Map();
  const open = new MinHeap();
  open.push(start, 0);
  while (open.size) {
    const state = open.pop();
    const tile = Math.floor(state / 9), dirIn = state % 9;
    if (tile === goal) return unwind(world, prev, state, gScore.get(state));
    const x = tileX(world, tile), y = tileY(world, tile); // (not tileXY: no array for each square searched)
    const gHere = gScore.get(state);
    for (let d = 0; d < 8; d++) {
      if (dirIn === NO_DIR ? !startOk(d) : !turnOk(dirIn, d) && !pivot(tile)) continue;
      const cost = step(x, y, d, dirIn);
      if (cost === Infinity) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      const next = tileIndex(world, nx, ny);
      if (next === goal && !endOk(d)) continue;
      const nextState = next * 9 + d;
      const gNext = gHere + cost;
      if (gNext < (gScore.get(nextState) ?? Infinity)) {
        gScore.set(nextState, gNext);
        prev.set(nextState, state);
        open.push(nextState, gNext + hScale * octile(nx, ny, to.x, to.y));
      }
    }
  }
  return null;
}

function unwind(world, prev, state, cost) {
  const tiles = [], dirs = [];
  for (let cur = state; cur !== undefined; cur = prev.get(cur)) {
    const tile = Math.floor(cur / 9);
    tiles.push(tileXY(world, tile));
    if (cur % 9 !== NO_DIR) dirs.push(cur % 9);
  }
  return { tiles: tiles.reverse(), dirs: dirs.reverse(), cost };
}

export const linked = (world, x, y, d) => (world.track[tileIndex(world, x, y)] & (1 << d)) !== 0;
// A square's track as directions (each bit of world.track[i] a link to the next square that way), and that square.
const linksAt = (world, i) => [...Array(8).keys()].filter(d => world.track[i] & (1 << d));
const stepFrom = (world, i, d) => i + tileIndex(world, DIRS[d][0], DIRS[d][1]); // (a step's offset in the index)

// May new track leave (x,y) in direction d? Stations allow anything (trains
// reverse there); elsewhere a train arriving on existing rails must be able
// to carry on into d without a sharp corner.
export function canLeave(world, x, y, d) {
  const i = tileIndex(world, x, y), bits = world.track[i];
  if (world.stationAt[i] >= 0 || !bits) return true;
  for (let b = 0; b < 8; b++) if (bits & (1 << b) && b !== d && turnOk(opposite(b), d)) return true;
  return (bits & (1 << d)) !== 0;
}

// May new track arriving in direction d end on (x,y)? Joining a line only
// counts if trains can run on through without a sharp corner.
function canArrive(world, x, y, d) {
  const i = tileIndex(world, x, y), bits = world.track[i];
  if (world.stationAt[i] >= 0 || !bits) return true;
  for (let b = 0; b < 8; b++) if (bits & (1 << b) && b !== opposite(d) && turnOk(d, b)) return true;
  return false;
}

// What a suggested route weighs, besides what it costs to build: a railroad lives with its route for
// decades, so length counts (trains run it every day), and so do bends and crossings.
export const ROUTE = {
  length: 10000, // per square: a detour must save more than this in building costs
  bend: 2500,    // per 45° change of direction: straight lines, not zigzags
  join: 4000,    // new track meeting existing track
  crossing: 30000, // new track running straight across existing track (or diagonally across it)
  // a new line meeting a station's line: a right angle looks wrong; a sharp 45° V is often the
  // proper way to leave a station hemmed in by the coast or a hillside, so it costs far less
  stationRightAngle: 20000,
  stationSharp: 3000,
};

// At a station with track: what a new branch costs in looks. Natural is a train coming in along an
// existing branch running straight on into it, or with a gentle curve; then a sharp V; worst a right angle.
function branchPenalty(world, i, branch) {
  const bits = world.track[i];
  if (!bits || world.stationAt[i] < 0 || bits & (1 << branch)) return 0;
  let best = Infinity;
  for (let b = 0; b < 8; b++) {
    if (!(bits & (1 << b))) continue;
    const turn = Math.min((branch - opposite(b) + 8) % 8, (opposite(b) - branch + 8) % 8); // 0 straight … 4 back
    best = Math.min(best, turn <= 1 ? 0 : turn === 2 ? ROUTE.stationRightAngle : ROUTE.stationSharp);
  }
  return best;
}

// heading: the direction track arrives at `from` in (a waypoint on a longer route): it may only go on within 45°
export function findBuildPath(world, from, to, owner = YOU, { reuse = false, heading = null } = {}) {
  if (from.x === to.x && from.y === to.y) return null;
  // a competitor's track may not be crossed or joined, but a line may end in its station (a rate war)
  const goal = tileIndexOf(world, to);
  const blocked = i => othersOwn(world, i, owner) && !(i === goal && world.stationAt[i] >= 0);
  const hasRails = i => world.track[i] !== 0 || world.stationAt[i] >= 0;
  const step = (x, y, d, dirIn) => {
    const ni = nextIndex(world, x, y, d);
    if (blocked(ni) || crossesCompetitor(world, x, y, d, owner)) return Infinity;
    const len = stepLength(d);
    const bend = dirIn === NO_DIR || dirIn === d ? 0 : ROUTE.bend;
    if (linked(world, x, y, d)) return reuse ? ROUTE.length * len + bend : Infinity; // along existing track
    const build = segmentCost(world, x, y, d);
    if (build === Infinity) return Infinity;
    let extra = 0;
    const here = tileIndex(world, x, y);
    // no unnatural angles where new track leaves or reaches a station
    if (dirIn === NO_DIR) extra += branchPenalty(world, here, d);
    if (ni === goal) extra += branchPenalty(world, ni, opposite(d));
    // passing straight through a square of existing track (in on new rails, out on new rails) crosses it
    if (dirIn !== NO_DIR && world.track[here] && world.stationAt[here] < 0 && !linked(world, x, y, opposite(dirIn))) extra += ROUTE.crossing;
    if (hasRails(ni) && ni !== goal) extra += ROUTE.join;
    // a diagonal step across another diagonal (an X between four squares)
    if (crossesDiagonal(world, x, y, d)) extra += 2 * ROUTE.crossing; // your own: allowed, but worse (there is no square for a crossing)
    return build + ROUTE.length * len + bend + extra;
  };
  const res = search(world, from, to, step,
    ROUTE.length + (reuse ? 0 : 3900) - 100, // admissible: the cheapest square costs its length (+ $4k to build when new)
    d => (heading === null ? canLeave(world, from.x, from.y, d) : turnOk(heading, d)),
    d => canArrive(world, to.x, to.y, d));
  if (!res) return null;
  let cost = 0;
  res.tiles.slice(0, -1).forEach(([x, y], i) => {
    if (!linked(world, x, y, res.dirs[i])) cost += segmentCost(world, x, y, res.dirs[i]);
  });
  return { ...res, cost };
}

// A route through squares picked on the way (`via`, in order): leg by leg, each going on the way the last one
// arrived (except from a station, where trains can set off any way), joined into one. Null if a leg is impossible.
// prefix: a route already settled, ending at `from`, to go on from.
export function routeVia(world, from, via, to, owner = YOU, { prefix = null, ...opts } = {}) {
  const points = [from, ...via, to];
  let route = prefix?.dirs.length ? prefix : null;
  if (route && from.x === to.x && from.y === to.y && !via.length) return route;
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1], atStation = world.stationAt[tileIndexOf(world, a)] >= 0;
    const heading = route && !atStation ? route.dirs.at(-1) : null;
    const leg = findBuildPath(world, a, points[k], owner, { ...opts, heading });
    if (!leg) return null;
    route = route ? { tiles: [...route.tiles, ...leg.tiles.slice(1)], dirs: [...route.dirs, ...leg.dirs], cost: route.cost + leg.cost } : leg;
  }
  return route;
}

// The first squares of a route, up to square i (its cost: of the stretches in them still to build).
export function routeStart(world, route, i) {
  const tiles = route.tiles.slice(0, i + 1), dirs = route.dirs.slice(0, i);
  let cost = 0;
  dirs.forEach((d, k) => { if (!linked(world, ...tiles[k], d)) cost += segmentCost(world, ...tiles[k], d); });
  return { tiles, dirs, cost };
}

// Where a stretch of track's cost is kept: each stretch once, under the square it leaves going N, NE, E or SE.
export function segmentSlot(world, x, y, d) {
  if (d < 4) return tileIndex(world, x, y) * 4 + d;
  return tileIndex(world, x + DIRS[d][0], y + DIRS[d][1]) * 4 + opposite(d);
}

// What a railroad's track is on the books for: the stretches that are still there, at what they cost.
// A stretch belongs to the railroad that owns the square at its plain end (not a station: a line into
// a competitor's station is the builder's).
export function trackBookValue(world, owner) {
  const { track, trackOwner, stationAt, trackValue } = world;
  let total = 0;
  for (let i = 0; i < track.length; i++) {
    const bits = track[i];
    if (!bits) continue;
    for (let d = 0; d < 4; d++) {
      if (!(bits & (1 << d))) continue;
      const value = trackValue[i * 4 + d];
      if (!value) continue;
      const j = stepFrom(world, i, d);
      const end = stationAt[i] >= 0 && stationAt[j] < 0 ? j : i;
      if (trackOwner[end] === owner) total += value;
    }
  }
  return total;
}

export function buildPath(world, path, owner = YOU) {
  for (const [x, y] of path.tiles) if (!othersOwn(world, tileIndex(world, x, y), owner)) world.trackOwner[tileIndex(world, x, y)] = owner;
  path.tiles.slice(0, -1).forEach(([x, y], i) => {
    const d = path.dirs[i];
    const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    world.track[tileIndex(world, x, y)] |= 1 << d;
    world.track[tileIndex(world, nx, ny)] |= 1 << opposite(d);
  });
}

export function removeTrackAt(world, x, y) {
  const bits = world.track[tileIndex(world, x, y)];
  for (let d = 0; d < 8; d++) if (bits & (1 << d)) {
    const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    world.track[tileIndex(world, nx, ny)] &= ~(1 << opposite(d));
  }
  world.track[tileIndex(world, x, y)] = 0;
  if (world.stationAt[tileIndex(world, x, y)] < 0) world.trackOwner[tileIndex(world, x, y)] = NO_OWNER;
  return bits !== 0;
}

// Trains may reverse at any station on their way, as they do at their stops (a branch forking off
// one way along a line can then be reached from the other way too).
const atStation = world => tile => world.stationAt[tile] >= 0;

// The time a step takes, in squares on the flat: its length, slowed down on the square it runs into (hills to four
// fifths, mountains to three fifths of a train's speed, as trains.js trainSpeed has it; for every engine alike).
const stepTime = (world, x, y, d) => stepLength(d) / gradeFactor(world.terrain[nextIndex(world, x, y, d)]);
// how long a train takes along a path ([[x, y], …], each square next to the one before), in squares on the flat
export const pathTime = (world, path) => path.slice(1).reduce((time, [x, y], k) =>
  time + Math.hypot(x - path[k][0], y - path[k][1]) / gradeFactor(world.terrain[tileIndex(world, x, y)]), 0);
// a train's step along built rails onto a square `ok` lets it run on: its time (Infinity: no way)
const trainStep = (world, ok) => (x, y, d) => (linked(world, x, y, d) && ok(nextIndex(world, x, y, d)) ? stepTime(world, x, y, d) : Infinity);

// How long the fastest train route over owner's track takes, in squares on the flat (a diagonal √2, a hill square a
// quarter more, a mountain square two thirds more: stepTime), or null.
export function trainPathTime(world, from, to, owner = YOU) {
  const res = search(world, from, to, trainStep(world, i => world.trackOwner[i] === owner), 1, undefined, undefined, atStation(world));
  return res ? res.cost : null;
}

// A train's way: the fastest over built rails (not always the shortest: round the hills can be quicker). `from` may
// say the way a train arrives at it (`dir`): from a train on its way, which keeps on that way, reversing only
// at a station (one it calls at or passes through), the square it is heading into.
export function findTrainPath(world, from, to, owner = YOU, also = null) {
  const ok = i => world.trackOwner[i] === owner || !!also?.has(i);
  const res = search(world, from, to, trainStep(world, ok), 1, undefined, undefined, atStation(world));
  return res ? res.tiles : null;
}

// What a cut leaves behind goes too: stubs that now lead nowhere (followed back to where the line has somewhere to
// go), and any of the owner's track no longer joined to one of its stations (`stations`). Returns the squares cleared.
export function pruneTrack(world, owner, cuts, stations) {
  const removed = [], todo = [...cuts];
  const remove = i => { // its neighbours may be left as stubs in turn
    for (const d of linksAt(world, i)) { const j = stepFrom(world, i, d); world.track[j] &= ~(1 << opposite(d)); todo.push(j); }
    world.track[i] = 0; world.trackOwner[i] = NO_OWNER; removed.push(i);
  };
  const plain = i => world.trackOwner[i] === owner && world.stationAt[i] < 0 && world.track[i];
  const stubs = () => { while (todo.length) { const i = todo.pop(); if (plain(i) && linksAt(world, i).length <= 1) remove(i); } };
  stubs(); // from the cuts back
  // track cut off from all the owner's stations
  const reached = new Set();
  const stack = stations.map(station => tileIndexOf(world, station));
  stack.forEach(i => reached.add(i));
  while (stack.length) {
    const i = stack.pop();
    for (const d of linksAt(world, i)) { const j = stepFrom(world, i, d); if (!reached.has(j) && world.trackOwner[j] === owner) { reached.add(j); stack.push(j); } }
  }
  for (let i = 0; i < world.track.length; i++) if (plain(i) && !reached.has(i)) remove(i);
  stubs();
  return removed;
}

// After a lost rate war: the owner's track in the networks that were joined to square `from` (the station lost),
// stripped down to the fastest ways, as its trains run (findTrainPath), between its stations there (of `stations`, those still its).
// Spurs, loops, dead ends and its lines into the station go; its other networks stay. A link belongs to its plain end:
// another railroad's line into one of the owner's stations stays. Returns the squares cleared and the links cut
// ([i, j] pairs of squares, flat).
export function keepFastestWays(world, owner, from, stations) {
  const own = i => world.trackOwner[i] === owner;
  const there = new Set(), todo = [];
  const reach = i => { if (own(i) && !there.has(i)) { there.add(i); todo.push(i); } };
  for (const d of linksAt(world, from)) reach(stepFrom(world, from, d));
  while (todo.length) { const i = todo.pop(); for (const d of linksAt(world, i)) reach(stepFrom(world, i, d)); }
  // the links on the fastest ways between each two of its stations there
  const ends = stations.filter(station => there.has(tileIndexOf(world, station))), keep = new Set();
  for (let a = 0; a < ends.length; a++) for (let b = a + 1; b < ends.length; b++) {
    const path = findTrainPath(world, ends[a], ends[b], owner) ?? [];
    for (let k = 1; k < path.length; k++) {
      const i = tileIndex(world, ...path[k - 1]), j = tileIndex(world, ...path[k]);
      keep.add(`${i}>${j}`); keep.add(`${j}>${i}`);
    }
  }
  const cut = [], cleared = [];
  for (const i of there) for (const d of linksAt(world, i)) {
    const j = stepFrom(world, i, d);
    if (keep.has(`${i}>${j}`) || !own(world.stationAt[i] < 0 ? i : j)) continue;
    world.track[i] &= ~(1 << d); world.track[j] &= ~(1 << opposite(d));
    cut.push(i, j);
  }
  for (const i of there) if (world.stationAt[i] < 0 && !world.track[i]) { world.trackOwner[i] = NO_OWNER; cleared.push(i); }
  return { cleared, cut };
}

// All of a railroad's track taken up (a dissolved railroad's); returns, for each other railroad, its squares that
// were joined to it: owner -> squares.
export function removeOwnersTrack(world, owner) {
  const touched = new Map();
  for (let i = 0; i < world.track.length; i++) if (world.trackOwner[i] === owner) {
    for (const d of linksAt(world, i)) {
      const j = stepFrom(world, i, d), neighbourOwner = world.trackOwner[j];
      if (neighbourOwner !== owner && neighbourOwner !== NO_OWNER) touched.set(neighbourOwner, [...(touched.get(neighbourOwner) ?? []), j]);
    }
    removeTrackAt(world, ...tileXY(world, i));
    world.trackOwner[i] = NO_OWNER;
  }
  return touched;
}
