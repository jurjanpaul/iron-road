// Suggested routes for new track make sense: short and straight, not merely cheap to build;
// and rivals' new lines reuse their own track, branching off with smooth forks, crossing as little as possible.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, flatWorld, T } from '../src/world.js';
import { findBuildPath, buildPath, hasTrack, ROUTE } from '../src/track.js';
import { turnOk, opposite } from '../src/dirs.js';
import { tileIndex } from '../src/grid.js';

const lengthOf = path => path.dirs.reduce((length, dir) => length + (dir % 2 ? Math.SQRT2 : 1), 0);
const octile = (from, to) => { const dx = Math.abs(from.x - to.x), dy = Math.abs(from.y - to.y); return Math.max(dx, dy) + (Math.SQRT2 - 1) * Math.min(dx, dy); };
const bends = path => path.dirs.filter((dir, i) => i && dir !== path.dirs[i - 1]).length;

test('routes between towns are nearly as short as the crow flies', () => {
  const world = generateWorld({ seed: 'routes' });
  const ratios = [];
  for (const from of world.cities) for (const to of world.cities) {
    const distance = Math.hypot(from.x - to.x, from.y - to.y);
    if (from.id >= to.id || distance < 8 || distance > 25) continue;
    const path = findBuildPath(world, from, to);
    if (path) ratios.push(lengthOf(path) / octile(from, to));
  }
  ratios.sort((x, y) => x - y);
  const mean = ratios.reduce((x, y) => x + y, 0) / ratios.length;
  assert.ok(ratios.length > 30);
  assert.ok(mean < 1.05, `mean detour ${mean.toFixed(3)}`);
  assert.ok(ratios.at(-1) < 1.35, `worst detour ${ratios.at(-1).toFixed(2)}`);
});

test('on open land a route bends once, not in a zigzag', () => {
  const world = flatWorld(40, 30);
  const path = findBuildPath(world, { x: 3, y: 5 }, { x: 30, y: 17 });
  assert.ok(bends(path) <= 2, `${bends(path)} bends: ${path.dirs.join('')}`);
});

test('a short bridge beats a long way round', () => {
  const world = flatWorld(40, 30);
  for (let y = 0; y < 9; y++) world.river[y * 40 + 20] = 1; // a river, ending a few squares to the south
  const path = findBuildPath(world, { x: 10, y: 5 }, { x: 30, y: 5 });
  assert.ok(path.tiles.some(([x, y]) => x === 20 && y < 9), `went round: ${lengthOf(path).toFixed(1)} squares`);
});

test('a range of hills is crossed, not skirted far round', () => {
  const world = flatWorld(40, 30);
  for (let y = 0; y < 11; y++) for (let x = 18; x < 22; x++) world.terrain[y * 40 + x] = T.HILLS;
  const path = findBuildPath(world, { x: 10, y: 5 }, { x: 30, y: 5 });
  assert.ok(path.tiles.some(([x, y]) => x === 20 && y < 11), `went round: ${lengthOf(path).toFixed(1)} squares`);
});

// ---------- reusing your own track ----------
const OWNER = 1;
function network() {
  const world = flatWorld(60, 40);
  buildPath(world, findBuildPath(world, { x: 5, y: 10 }, { x: 45, y: 10 }, OWNER), OWNER); // a long east–west line
  world.stationAt[10 * 60 + 5] = 0; world.stationAt[10 * 60 + 45] = 1;
  return world;
}
const fresh = (world, path) => path.tiles.slice(0, -1).filter(([x, y], i) => !(world.track[tileIndex(world, x, y)] & (1 << path.dirs[i]))).length;

test('a new line follows its own track as far as it helps, then branches off with a smooth fork', () => {
  const world = network();
  const path = findBuildPath(world, { x: 5, y: 10 }, { x: 40, y: 25 }, OWNER, { reuse: true });
  assert.ok(fresh(world, path) < 20, `${fresh(world, path)} new squares (from scratch it would be ~35)`);
  assert.ok(path.cost < findBuildPath(world, { x: 5, y: 10 }, { x: 40, y: 25 }, OWNER).cost * 0.7, 'much cheaper');
  // where it leaves the old line, trains run on without a sharp corner
  path.tiles.slice(1, -1).forEach(([x, y], i) => {
    const onOld = world.track[tileIndex(world, x, y)] & (1 << opposite(path.dirs[i]));
    const leaves = !(world.track[tileIndex(world, x, y)] & (1 << path.dirs[i + 1]));
    if (onOld && leaves) assert.ok(turnOk(path.dirs[i], path.dirs[i + 1]), `smooth fork at ${x},${y}`);
  });
});

test('a new line does not cross existing track when it can go round', () => {
  const world = network();
  // from the middle of the line's south side to a town to the north-east: crossing is avoidable by forking
  const path = findBuildPath(world, { x: 20, y: 18 }, { x: 30, y: 2 }, OWNER, { reuse: true });
  const crossings = path.tiles.slice(1, -1).filter(([x, y], i) => {
    const bits = world.track[tileIndex(world, x, y)];
    return bits && !(bits & (1 << opposite(path.dirs[i]))) && !(bits & (1 << path.dirs[i + 1]));
  });
  assert.equal(crossings.length, 0, `crosses at ${JSON.stringify(crossings)}`);
  assert.ok(hasTrack(world, 5, 10, OWNER));
});

test('nor diagonally across it, in an X between four squares', () => {
  const world = flatWorld(30, 30);
  // a diagonal line from north-east to south-west
  buildPath(world, findBuildPath(world, { x: 20, y: 5 }, { x: 5, y: 20 }, OWNER), OWNER);
  const path = findBuildPath(world, { x: 5, y: 5 }, { x: 20, y: 20 }, OWNER); // must cross it somewhere: but on a square, not in an X
  const xs = path.tiles.slice(0, -1).filter(([x, y], i) => {
    const dir = path.dirs[i];
    if (dir % 2 === 0) return false;
    const [dx, dy] = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]][dir];
    const back = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]].findIndex(([stepX, stepY]) => stepX === -dx && stepY === dy);
    return (world.track[tileIndex(world, x + dx, y)] & (1 << back)) !== 0;
  });
  assert.equal(xs.length, 0);
});

// ---------- no right angles at stations, where it can be helped ----------
// A station on an east–west line; a new line from it to the south.
function stationOnLine() {
  const world = flatWorld(50, 40);
  buildPath(world, findBuildPath(world, { x: 15, y: 10 }, { x: 35, y: 10 }), 0);
  world.stationAt[10 * 50 + 15] = 0;
  return world;
}
const natural = (world, x, y, branch) => {
  const bits = world.track[tileIndex(world, x, y)];
  return [...Array(8).keys()].some(dir => bits & (1 << dir) && dir !== branch && turnOk(opposite(dir), branch));
};

test('a new line leaves a station in a natural direction: a curve, not a right angle', () => {
  for (const reuse of [false, true]) {
    const world = stationOnLine();
    const path = findBuildPath(world, { x: 15, y: 10 }, { x: 15, y: 30 }, 0, { reuse });
    assert.ok(natural(world, 15, 10, path.dirs[0]), `leaves in direction ${path.dirs[0]} (reuse: ${reuse})`);
  }
});

test('…and arrives at one the same way', () => {
  const world = stationOnLine();
  const path = findBuildPath(world, { x: 15, y: 30 }, { x: 15, y: 10 });
  assert.ok(natural(world, 15, 10, opposite(path.dirs.at(-1))), `arrives in direction ${path.dirs.at(-1)}`);
});

test('but a right angle is still allowed when nothing else will do', () => {
  const world = stationOnLine();
  // water all round the station's west side
  for (let y = 5; y < 16; y++) for (let x = 5; x < 15; x++) world.terrain[y * 50 + x] = T.LAKE;
  const path = findBuildPath(world, { x: 15, y: 10 }, { x: 15, y: 30 });
  assert.ok(path, 'still a route');
});

test('a sharp 45° fork at a station (a V, as at a station hemmed in by the coast) is a small matter next to a right angle', () => {
  assert.ok(ROUTE.stationRightAngle >= 4 * ROUTE.stationSharp, JSON.stringify(ROUTE));
  // the station is the west end of a line running east; a town lies to the north-east
  const world = flatWorld(50, 40);
  buildPath(world, findBuildPath(world, { x: 15, y: 20 }, { x: 35, y: 20 }), 0);
  world.stationAt[20 * 50 + 15] = 0;
  const path = findBuildPath(world, { x: 15, y: 20 }, { x: 25, y: 10 });
  assert.equal(path.dirs[0], 1, `straight off to the north-east in a V, not round about: ${path.dirs.join('')}`);
});
