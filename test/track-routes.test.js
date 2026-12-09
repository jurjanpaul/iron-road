// Suggested routes for new track make sense: short and straight, not merely cheap to build;
// and rivals' new lines reuse their own track, branching off with smooth forks, crossing as little as possible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, flatWorld, T } from '../src/world.js';
import { findBuildPath, buildPath, hasTrack, ROUTE } from '../src/track.js';
import { turnOk, opposite } from '../src/dirs.js';
import { tileIndex } from '../src/grid.js';

const lengthOf = p => p.dirs.reduce((n, d) => n + (d % 2 ? Math.SQRT2 : 1), 0);
const octile = (a, b) => { const dx = Math.abs(a.x - b.x), dy = Math.abs(a.y - b.y); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
const bends = p => p.dirs.filter((d, i) => i && d !== p.dirs[i - 1]).length;

test('routes between towns are nearly as short as the crow flies', () => {
  const w = generateWorld({ seed: 'routes' });
  const ratios = [];
  for (const a of w.cities) for (const b of w.cities) {
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (a.id >= b.id || d < 8 || d > 25) continue;
    const p = findBuildPath(w, a, b);
    if (p) ratios.push(lengthOf(p) / octile(a, b));
  }
  ratios.sort((x, y) => x - y);
  const mean = ratios.reduce((x, y) => x + y, 0) / ratios.length;
  assert.ok(ratios.length > 30);
  assert.ok(mean < 1.05, `mean detour ${mean.toFixed(3)}`);
  assert.ok(ratios.at(-1) < 1.35, `worst detour ${ratios.at(-1).toFixed(2)}`);
});

test('on open land a route bends once, not in a zigzag', () => {
  const w = flatWorld(40, 30);
  const p = findBuildPath(w, { x: 3, y: 5 }, { x: 30, y: 17 });
  assert.ok(bends(p) <= 2, `${bends(p)} bends: ${p.dirs.join('')}`);
});

test('a short bridge beats a long way round', () => {
  const w = flatWorld(40, 30);
  for (let y = 0; y < 9; y++) w.river[y * 40 + 20] = 1; // a river, ending a few squares to the south
  const p = findBuildPath(w, { x: 10, y: 5 }, { x: 30, y: 5 });
  assert.ok(p.tiles.some(([x, y]) => x === 20 && y < 9), `went round: ${lengthOf(p).toFixed(1)} squares`);
});

test('a range of hills is crossed, not skirted far round', () => {
  const w = flatWorld(40, 30);
  for (let y = 0; y < 11; y++) for (let x = 18; x < 22; x++) w.terrain[y * 40 + x] = T.HILLS;
  const p = findBuildPath(w, { x: 10, y: 5 }, { x: 30, y: 5 });
  assert.ok(p.tiles.some(([x, y]) => x === 20 && y < 11), `went round: ${lengthOf(p).toFixed(1)} squares`);
});

// ---------- reusing your own track ----------
const R = 1;
function network() {
  const w = flatWorld(60, 40);
  buildPath(w, findBuildPath(w, { x: 5, y: 10 }, { x: 45, y: 10 }, R), R); // a long east–west line
  w.stationAt[10 * 60 + 5] = 0; w.stationAt[10 * 60 + 45] = 1;
  return w;
}
const fresh = (w, p) => p.tiles.slice(0, -1).filter(([x, y], i) => !(w.track[tileIndex(w, x, y)] & (1 << p.dirs[i]))).length;

test('a new line follows its own track as far as it helps, then branches off with a smooth fork', () => {
  const w = network();
  const p = findBuildPath(w, { x: 5, y: 10 }, { x: 40, y: 25 }, R, { reuse: true });
  assert.ok(fresh(w, p) < 20, `${fresh(w, p)} new squares (from scratch it would be ~35)`);
  assert.ok(p.cost < findBuildPath(w, { x: 5, y: 10 }, { x: 40, y: 25 }, R).cost * 0.7, 'much cheaper');
  // where it leaves the old line, trains run on without a sharp corner
  p.tiles.slice(1, -1).forEach(([x, y], i) => {
    const onOld = w.track[tileIndex(w, x, y)] & (1 << opposite(p.dirs[i]));
    const leaves = !(w.track[tileIndex(w, x, y)] & (1 << p.dirs[i + 1]));
    if (onOld && leaves) assert.ok(turnOk(p.dirs[i], p.dirs[i + 1]), `smooth fork at ${x},${y}`);
  });
});

test('a new line does not cross existing track when it can go round', () => {
  const w = network();
  // from the middle of the line's south side to a town to the north-east: crossing is avoidable by forking
  const p = findBuildPath(w, { x: 20, y: 18 }, { x: 30, y: 2 }, R, { reuse: true });
  const crossings = p.tiles.slice(1, -1).filter(([x, y], i) => {
    const bits = w.track[tileIndex(w, x, y)];
    return bits && !(bits & (1 << opposite(p.dirs[i]))) && !(bits & (1 << p.dirs[i + 1]));
  });
  assert.equal(crossings.length, 0, `crosses at ${JSON.stringify(crossings)}`);
  assert.ok(hasTrack(w, 5, 10, R));
});

test('nor diagonally across it, in an X between four squares', () => {
  const w = flatWorld(30, 30);
  // a diagonal line from north-east to south-west
  buildPath(w, findBuildPath(w, { x: 20, y: 5 }, { x: 5, y: 20 }, R), R);
  const p = findBuildPath(w, { x: 5, y: 5 }, { x: 20, y: 20 }, R); // must cross it somewhere: but on a square, not in an X
  const xs = p.tiles.slice(0, -1).filter(([x, y], i) => {
    const d = p.dirs[i];
    if (d % 2 === 0) return false;
    const [dx, dy] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]][d];
    const back = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].findIndex(([a, b]) => a === -dx && b === dy);
    return (w.track[tileIndex(w, x + dx, y)] & (1 << back)) !== 0;
  });
  assert.equal(xs.length, 0);
});

// ---------- no right angles at stations, where it can be helped ----------
// A station on an east–west line; a new line from it to the south.
function stationOnLine() {
  const w = flatWorld(50, 40);
  buildPath(w, findBuildPath(w, { x: 15, y: 10 }, { x: 35, y: 10 }), 0);
  w.stationAt[10 * 50 + 15] = 0;
  return w;
}
const natural = (w, x, y, branch) => {
  const bits = w.track[tileIndex(w, x, y)];
  return [...Array(8).keys()].some(b => bits & (1 << b) && b !== branch && turnOk(opposite(b), branch));
};

test('a new line leaves a station in a natural direction: a curve, not a right angle', () => {
  for (const reuse of [false, true]) {
    const w = stationOnLine();
    const p = findBuildPath(w, { x: 15, y: 10 }, { x: 15, y: 30 }, 0, { reuse });
    assert.ok(natural(w, 15, 10, p.dirs[0]), `leaves in direction ${p.dirs[0]} (reuse: ${reuse})`);
  }
});

test('…and arrives at one the same way', () => {
  const w = stationOnLine();
  const p = findBuildPath(w, { x: 15, y: 30 }, { x: 15, y: 10 });
  assert.ok(natural(w, 15, 10, opposite(p.dirs.at(-1))), `arrives in direction ${p.dirs.at(-1)}`);
});

test('but a right angle is still allowed when nothing else will do', () => {
  const w = stationOnLine();
  // water all round the station's west side
  for (let y = 5; y < 16; y++) for (let x = 5; x < 15; x++) w.terrain[y * 50 + x] = T.LAKE;
  const p = findBuildPath(w, { x: 15, y: 10 }, { x: 15, y: 30 });
  assert.ok(p, 'still a route');
});

test('a sharp 45° fork at a station (a V, as at a station hemmed in by the coast) is a small matter next to a right angle', () => {
  assert.ok(ROUTE.stationRightAngle >= 4 * ROUTE.stationSharp, JSON.stringify(ROUTE));
  // the station is the west end of a line running east; a town lies to the north-east
  const w = flatWorld(50, 40);
  buildPath(w, findBuildPath(w, { x: 15, y: 20 }, { x: 35, y: 20 }), 0);
  w.stationAt[20 * 50 + 15] = 0;
  const p = findBuildPath(w, { x: 15, y: 20 }, { x: 25, y: 10 });
  assert.equal(p.dirs[0], 1, `straight off to the north-east in a V, not round about: ${p.dirs.join('')}`);
});
