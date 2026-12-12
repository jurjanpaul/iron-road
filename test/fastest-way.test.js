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
const line = (world, squares) => buildPath(world, {
  tiles: squares,
  dirs: squares.slice(1).map(([x, y], k) => DIRS.findIndex(([dx, dy]) => dx === x - squares[k][0] && dy === y - squares[k][1])),
}, OWNER);
const run = (from, to) => { const out = [from]; let [x, y] = from; while (x !== to[0] || y !== to[1]) { x += Math.sign(to[0] - x); y += Math.sign(to[1] - y); out.push([x, y]); } return out; };
const way = (...points) => points.slice(1).reduce((all, point, k) => [...all, ...run(points[k], point).slice(1)], [points[0]]);

// west (5,10) and east (25,10): a straight line over hills (20 squares, 15 of them hills), and a detour north over flat land
// (about 23.3 squares, all flat): slower to run straight, at a quarter more time a hill square.
function twoWays() {
  const world = flatWorld(40, 24);
  for (let x = 8; x <= 22; x++) world.terrain[tileIndex(world, x, 10)] = T.HILLS;
  const west = { x: 5, y: 10 }, east = { x: 25, y: 10 };
  for (const station of [west, east]) world.stationAt[tileIndex(world, station.x, station.y)] = 0;
  line(world, way([5, 10], [25, 10]));
  line(world, way([6, 10], [10, 6], [20, 6], [24, 10]));
  return { world, west, east };
}

test('a train takes the fastest way: round the hills on the flat, though it is longer', () => {
  const { world, west, east } = twoWays();
  const path = findTrainPath(world, west, east, OWNER);
  assert.ok(path, 'a way');
  assert.ok(path.some(([, y]) => y === 6), `over the flat detour (${path.map(square => square.join(',')).join(' ')})`);
});

test('on the flat the shortest way is the fastest: the straight line', () => {
  const { world, west, east } = twoWays();
  for (let x = 8; x <= 22; x++) world.terrain[tileIndex(world, x, 10)] = T.CLEAR;
  assert.ok(findTrainPath(world, west, east, OWNER).every(([, y]) => y === 10), 'straight along');
});

test('after a lost rate war the loser keeps the fastest way, the one over the hills goes', () => {
  const { world, west, east } = twoWays();
  // a third station of its, lost, on a branch off the straight line: lost
  line(world, way([13, 10], [15, 12], [15, 14]));
  const lost = { x: 15, y: 14 };
  world.stationAt[tileIndex(world, lost.x, lost.y)] = 2; world.trackOwner[tileIndex(world, lost.x, lost.y)] = 0;
  keepFastestWays(world, OWNER, tileIndex(world, lost.x, lost.y), [west, east]);
  assert.ok(findTrainPath(world, west, east, OWNER).some(([, y]) => y === 6), 'the detour stays');
  for (let x = 8; x <= 22; x++) assert.equal(world.track[tileIndex(world, x, 10)], 0, `the hill line goes (${x})`);
  assert.equal(world.track[tileIndex(world, 15, 12)], 0, 'and the branch to the lost station');
});

// How long the fastest way takes, in squares on the flat: what rivals' modelled trains and "nearest by rail" go by.
import { trainPathTime } from '../src/track.js';
test('the time of the fastest way: its length, a hill square counting a quarter more', () => {
  const { world, west, east } = twoWays();
  const time = trainPathTime(world, west, east, OWNER);
  assert.ok(time > 23 && time < 23.75, `the flat detour, about 23.3 (${time})`);
  for (let x = 8; x <= 22; x++) world.terrain[tileIndex(world, x, 10)] = T.CLEAR;
  assert.equal(trainPathTime(world, west, east, OWNER), 20, 'on the flat: the straight line, 20');
});

// A rival's line between two towns: the same line over hills earns it less (its loads arrive later, so pay less)
// than over flat land.
import { createGame, placeStation, layTrack } from '../src/game.js';
import { addCity } from '../src/world.js';
import { addRival } from '../src/rivals.js';
import { network, earnings } from '../src/rival-network.js';
import { findBuildPath } from '../src/track.js';
function rivalLine(hills) {
  const world = flatWorld(60, 24);
  addCity(world, { name: 'Ash', x: 10, y: 10, size: 3 }); addCity(world, { name: 'Elm', x: 40, y: 10, size: 3 });
  const game = createGame({ world });
  const rival = addRival(game); rival.cash = 5e6;
  const ash = placeStation(game, 10, 10, rival.id).station;
  assert.ok(layTrack(game, findBuildPath(world, ash, { x: 40, y: 10 }, rival.id), rival.id).ok);
  const elm = placeStation(game, 40, 10, rival.id).station;
  // (the same line either way: the hills come after it is laid)
  if (hills) { for (let x = 14; x <= 36; x++) for (let y = 8; y <= 12; y++) world.terrain[tileIndex(world, x, y)] = T.HILLS; game.trackVersion++; }
  return { game, rival, ash, elm };
}
test("a rival's trains take the time its line takes: over hills its towns are further apart, and it earns less", () => {
  const flat = rivalLine(false), hilly = rivalLine(true);
  const distance = line => network(line.game, line.rival)(line.ash, line.elm);
  assert.ok(distance(hilly) > distance(flat) * 1.15, `over hills it takes longer (${distance(hilly)} vs ${distance(flat)})`);
  const month = line => { const before = line.rival.cash; earnings(line.game, line.rival); return line.rival.cash - before; };
  assert.ok(month(hilly) < month(flat), `and earns less (${month(hilly)} vs ${month(flat)})`);
});
