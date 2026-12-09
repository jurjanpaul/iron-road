// Trains take the fastest way, not the shortest: hills slow them to four fifths, mountains to three fifths of their
// speed, so a longer way over flat land can be quicker. The same goes for what stays of the loser's track after a
// lost rate war: the fastest ways between its remaining stations.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, T } from '../src/world.js';
import { buildPath, findTrainPath, keepFastestWays } from '../src/track.js';
import { DIRS } from '../src/dirs.js';
import { tileIndex } from '../src/grid.js';

const OWNER = 1;
// track along squares, each the next step from the one before
const line = (w, squares) => buildPath(w, {
  tiles: squares,
  dirs: squares.slice(1).map(([x, y], k) => DIRS.findIndex(([dx, dy]) => dx === x - squares[k][0] && dy === y - squares[k][1])),
}, OWNER);
const run = (from, to) => { const out = [from]; let [x, y] = from; while (x !== to[0] || y !== to[1]) { x += Math.sign(to[0] - x); y += Math.sign(to[1] - y); out.push([x, y]); } return out; };
const way = (...points) => points.slice(1).reduce((all, p, k) => [...all, ...run(points[k], p).slice(1)], [points[0]]);

// A (5,10) and B (25,10): a straight line over hills (20 squares, 15 of them hills), and a detour north over flat land
// (about 23.3 squares, all flat): slower to run straight, at a quarter more time a hill square.
function twoWays() {
  const w = flatWorld(40, 24);
  for (let x = 8; x <= 22; x++) w.terrain[tileIndex(w, x, 10)] = T.HILLS;
  const A = { x: 5, y: 10 }, B = { x: 25, y: 10 };
  for (const s of [A, B]) w.stationAt[tileIndex(w, s.x, s.y)] = 0;
  line(w, way([5, 10], [25, 10]));
  line(w, way([6, 10], [10, 6], [20, 6], [24, 10]));
  return { w, A, B };
}

test('a train takes the fastest way: round the hills on the flat, though it is longer', () => {
  const { w, A, B } = twoWays();
  const path = findTrainPath(w, A, B, OWNER);
  assert.ok(path, 'a way');
  assert.ok(path.some(([, y]) => y === 6), `over the flat detour (${path.map(p => p.join(',')).join(' ')})`);
});

test('on the flat the shortest way is the fastest: the straight line', () => {
  const { w, A, B } = twoWays();
  for (let x = 8; x <= 22; x++) w.terrain[tileIndex(w, x, 10)] = T.CLEAR;
  assert.ok(findTrainPath(w, A, B, OWNER).every(([, y]) => y === 10), 'straight along');
});

test('after a lost rate war the loser keeps the fastest way, the one over the hills goes', () => {
  const { w, A, B } = twoWays();
  // a third station of its, L, on a branch off the straight line: lost
  line(w, way([13, 10], [15, 12], [15, 14]));
  const L = { x: 15, y: 14 };
  w.stationAt[tileIndex(w, L.x, L.y)] = 2; w.trackOwner[tileIndex(w, L.x, L.y)] = 0;
  keepFastestWays(w, OWNER, tileIndex(w, L.x, L.y), [A, B]);
  assert.ok(findTrainPath(w, A, B, OWNER).some(([, y]) => y === 6), 'the detour stays');
  for (let x = 8; x <= 22; x++) assert.equal(w.track[tileIndex(w, x, 10)], 0, `the hill line goes (${x})`);
  assert.equal(w.track[tileIndex(w, 15, 12)], 0, 'and the branch to the lost station');
});
