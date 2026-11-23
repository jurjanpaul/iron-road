import { DIRS, opposite, isDiagonal, turnOk } from './dirs.js';
import { T, isWater, inBounds, NO_OWNER } from './world.js';
import { MinHeap } from './heap.js';

export const TERRAIN_COST = { [T.CLEAR]: 4000, [T.WOODS]: 6000, [T.HILLS]: 12000, [T.MOUNTAINS]: 25000 };
export const BRIDGE_COST = 40000;
export const CITY_RIGHT_OF_WAY = 2000;
const NO_DIR = 8;

export function segmentCost(world, x, y, d) {
  const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
  if (!inBounds(world, x, y) || !inBounds(world, nx, ny)) return Infinity;
  const i = ny * world.w + nx;
  const t = world.terrain[i];
  if (isWater(world.terrain[y * world.w + x]) || isWater(t) || world.industryAt[i] >= 0) return Infinity;
  let cost = TERRAIN_COST[t];
  if (isDiagonal(d)) cost *= 1.4;
  if (world.river[i]) cost += BRIDGE_COST;
  if (world.cityAt[i] >= 0) cost += CITY_RIGHT_OF_WAY;
  return Math.round(cost);
}

// Does `owner` have track or a station on this square?
export const hasTrack = (world, x, y, owner = 0) => {
  if (!inBounds(world, x, y)) return false;
  const i = y * world.w + x;
  return world.trackOwner[i] === owner && (world.track[i] !== 0 || world.stationAt[i] >= 0);
};
const othersOwn = (world, i, owner) => world.trackOwner[i] !== NO_OWNER && world.trackOwner[i] !== owner;
const nextIndex = (world, x, y, d) => (y + DIRS[d][1]) * world.w + x + DIRS[d][0];

const octile = (ax, ay, bx, by) => {
  const dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
  return Math.max(dx, dy) + 0.414 * Math.min(dx, dy);
};

// Generic A* over (tile, incoming direction) states. `step(x, y, d, dirIn)` returns
// the cost of moving from (x,y) in direction d (having arrived going dirIn), or Infinity.
function search(world, from, to, step, hScale, startOk = () => true, endOk = () => true, pivot = () => false) {
  const { w } = world;
  const start = (from.y * w + from.x) * 9 + NO_DIR;
  const goal = to.y * w + to.x;
  const g = new Map([[start, 0]]);
  const prev = new Map();
  const open = new MinHeap();
  open.push(start, 0);
  while (open.size) {
    const s = open.pop();
    const tile = Math.floor(s / 9), dirIn = s % 9;
    if (tile === goal) return unwind(prev, s, g.get(s), w);
    const x = tile % w, y = Math.floor(tile / w);
    const gs = g.get(s);
    for (let d = 0; d < 8; d++) {
      if (dirIn === NO_DIR ? !startOk(d) : !turnOk(dirIn, d) && !pivot(tile)) continue;
      const c = step(x, y, d, dirIn);
      if (c === Infinity) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (ny * w + nx === goal && !endOk(d)) continue;
      const ns = (ny * w + nx) * 9 + d;
      const ng = gs + c;
      if (ng < (g.get(ns) ?? Infinity)) {
        g.set(ns, ng);
        prev.set(ns, s);
        open.push(ns, ng + hScale * octile(nx, ny, to.x, to.y));
      }
    }
  }
  return null;
}

function unwind(prev, s, cost, w) {
  const tiles = [], dirs = [];
  for (let cur = s; cur !== undefined; cur = prev.get(cur)) {
    const tile = Math.floor(cur / 9);
    tiles.push([tile % w, Math.floor(tile / w)]);
    if (cur % 9 !== NO_DIR) dirs.push(cur % 9);
  }
  return { tiles: tiles.reverse(), dirs: dirs.reverse(), cost };
}

const linked = (world, x, y, d) => (world.track[y * world.w + x] & (1 << d)) !== 0;

// May new track leave (x,y) in direction d? Stations allow anything (trains
// reverse there); elsewhere a train arriving on existing rails must be able
// to carry on into d without a sharp corner.
export function canLeave(world, x, y, d) {
  const i = y * world.w + x, bits = world.track[i];
  if (world.stationAt[i] >= 0 || !bits) return true;
  for (let b = 0; b < 8; b++) if (bits & (1 << b) && b !== d && turnOk(opposite(b), d)) return true;
  return (bits & (1 << d)) !== 0;
}

// May new track arriving in direction d end on (x,y)? Joining a line only
// counts if trains can run on through without a sharp corner.
export function canArrive(world, x, y, d) {
  const i = y * world.w + x, bits = world.track[i];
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
  stationAngle: 20000, // a new line meeting a station's line at a right angle or sharper
};

// At a station with track, a new branch is natural when a train coming in along one of the existing
// branches could run straight on into it, or with a gentle curve.
function naturalBranch(world, i, branch) {
  const bits = world.track[i];
  if (!bits || world.stationAt[i] < 0) return true;
  for (let b = 0; b < 8; b++) if (bits & (1 << b) && b !== branch && turnOk(opposite(b), branch)) return true;
  return !!(bits & (1 << branch)); // along an existing branch: nothing new
}

// The best route for new track from the railhead: short, straight and affordable. Without `reuse` it
// may cross or join existing lines but never runs along them, so clicking your own network closes a
// loop. With `reuse` it follows the owner's own track where that helps, branching off with smooth
// forks (a train running along the old line can take the new one without a sharp corner).
export function findBuildPath(world, from, to, owner = 0, { reuse = false } = {}) {
  if (from.x === to.x && from.y === to.y) return null;
  // a competitor's track may not be crossed or joined, but a line may end in its station (a rate war)
  const goal = to.y * world.w + to.x;
  const blocked = i => othersOwn(world, i, owner) && !(i === goal && world.stationAt[i] >= 0);
  const hasRails = i => world.track[i] !== 0 || world.stationAt[i] >= 0;
  const step = (x, y, d, dirIn) => {
    const ni = nextIndex(world, x, y, d);
    if (blocked(ni)) return Infinity;
    const len = isDiagonal(d) ? Math.SQRT2 : 1;
    const bend = dirIn === NO_DIR || dirIn === d ? 0 : ROUTE.bend;
    if (linked(world, x, y, d)) return reuse ? ROUTE.length * len + bend : Infinity; // along existing track
    const build = segmentCost(world, x, y, d);
    if (build === Infinity) return Infinity;
    let extra = 0;
    const here = y * world.w + x;
    // no unnatural angles where new track leaves or reaches a station
    if (dirIn === NO_DIR && !naturalBranch(world, here, d)) extra += ROUTE.stationAngle;
    if (ni === goal && !naturalBranch(world, ni, opposite(d))) extra += ROUTE.stationAngle;
    // passing straight through a square of existing track (in on new rails, out on new rails) crosses it
    if (dirIn !== NO_DIR && world.track[here] && world.stationAt[here] < 0 && !linked(world, x, y, opposite(dirIn))) extra += ROUTE.crossing;
    if (hasRails(ni) && ni !== goal) extra += ROUTE.join;
    // a diagonal step across another diagonal (an X between four squares)
    if (isDiagonal(d) && linked(world, x + DIRS[d][0], y, DIRS.findIndex(([dx, dy]) => dx === -DIRS[d][0] && dy === DIRS[d][1]))) extra += 2 * ROUTE.crossing; // (worse: there is no square for a crossing)
    return build + ROUTE.length * len + bend + extra;
  };
  const res = search(world, from, to, step,
    ROUTE.length + (reuse ? 0 : 3900) - 100, // admissible: the cheapest square costs its length (+ $4k to build when new)
    d => canLeave(world, from.x, from.y, d),
    d => canArrive(world, to.x, to.y, d));
  if (!res) return null;
  let cost = 0;
  res.tiles.slice(0, -1).forEach(([x, y], i) => {
    if (!linked(world, x, y, res.dirs[i])) cost += segmentCost(world, x, y, res.dirs[i]);
  });
  return { ...res, cost };
}

export function buildPath(world, path, owner = 0) {
  for (const [x, y] of path.tiles) if (!othersOwn(world, y * world.w + x, owner)) world.trackOwner[y * world.w + x] = owner;
  path.tiles.slice(0, -1).forEach(([x, y], i) => {
    const d = path.dirs[i];
    const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    world.track[y * world.w + x] |= 1 << d;
    world.track[ny * world.w + nx] |= 1 << opposite(d);
  });
}

export function removeTrackAt(world, x, y) {
  const bits = world.track[y * world.w + x];
  for (let d = 0; d < 8; d++) if (bits & (1 << d)) {
    const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
    world.track[ny * world.w + nx] &= ~(1 << opposite(d));
  }
  world.track[y * world.w + x] = 0;
  if (world.stationAt[y * world.w + x] < 0) world.trackOwner[y * world.w + x] = NO_OWNER;
  return bits !== 0;
}

// Trains may reverse at any station on their way, as they do at their stops (a branch forking off
// one way along a line can then be reached from the other way too).
const atStation = world => tile => world.stationAt[tile] >= 0;

// Route along built rails only. Returns list of [x,y] tiles or null.
// The length (in squares, diagonals counting √2) of the shortest train route over owner's track, or null.
export function trainPathLength(world, from, to, owner = 0) {
  const res = search(world, from, to,
    (x, y, d) => (linked(world, x, y, d) && world.trackOwner[nextIndex(world, x, y, d)] === owner ? (isDiagonal(d) ? 1.414 : 1) : Infinity), 1,
    undefined, undefined, atStation(world));
  return res ? res.cost : null;
}

export function findTrainPath(world, from, to, owner = 0, also = null) {
  const ok = i => world.trackOwner[i] === owner || !!also?.has(i);
  const res = search(world, from, to,
    (x, y, d) => (linked(world, x, y, d) && ok(nextIndex(world, x, y, d)) ? (isDiagonal(d) ? 1.414 : 1) : Infinity), 1,
    undefined, undefined, atStation(world));
  return res ? res.tiles : null;
}
