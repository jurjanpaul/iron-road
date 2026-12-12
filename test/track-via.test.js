// Steering new track: a route through squares the player picked on the way (waypoints), smooth at each of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { findBuildPath, routeVia, routeStart } from '../src/track.js';
import { turnOk } from '../src/dirs.js';
import { tileIndex } from '../src/grid.js';

const through = (path, pt) => path.tiles.some(([x, y]) => x === pt.x && y === pt.y);
const smooth = path => path.dirs.every((dir, i) => i === 0 || turnOk(path.dirs[i - 1], dir));
const EAST = 2; // directions: 0 N, 1 NE, 2 E, …

test('a leg may be told the way it is heading: it leaves within 45° of that', () => {
  const world = flatWorld(40, 40);
  // heading east, to a square due north: no turning back on itself
  const path = findBuildPath(world, { x: 20, y: 30 }, { x: 20, y: 10 }, 0, { heading: EAST });
  assert.ok(path);
  assert.ok(turnOk(EAST, path.dirs[0]), `leaves heading ${path.dirs[0]}`);
});

test('a route through waypoints passes through each, in order, without a sharp turn at any of them', () => {
  const world = flatWorld(60, 40);
  const from = { x: 5, y: 20 }, via = [{ x: 20, y: 8 }, { x: 35, y: 30 }], to = { x: 52, y: 20 };
  const path = routeVia(world, from, via, to);
  assert.ok(path, 'a route');
  assert.deepEqual(path.tiles[0], [from.x, from.y]);
  assert.deepEqual(path.tiles.at(-1), [to.x, to.y]);
  for (const waypoint of via) assert.ok(through(path, waypoint), `through ${waypoint.x},${waypoint.y}`);
  const at = waypoint => path.tiles.findIndex(([x, y]) => x === waypoint.x && y === waypoint.y);
  assert.ok(at(via[0]) < at(via[1]), 'in order');
  assert.ok(smooth(path), 'gentle curves all the way, waypoints included');
  assert.equal(path.dirs.length, path.tiles.length - 1);
  // its cost is the legs' costs together
  const direct = findBuildPath(world, from, to);
  assert.ok(path.cost > direct.cost, 'the detour costs more than the direct line');
});

test('no waypoints: the same as the direct route; an impossible waypoint: no route', () => {
  const world = flatWorld(40, 40);
  const direct = findBuildPath(world, { x: 5, y: 5 }, { x: 30, y: 30 });
  assert.deepEqual(routeVia(world, { x: 5, y: 5 }, [], { x: 30, y: 30 }).tiles, direct.tiles);
  world.terrain[tileIndex(world, 20, 20)] = 0; // water: no track there
  assert.equal(routeVia(world, { x: 5, y: 5 }, [{ x: 20, y: 20 }], { x: 30, y: 30 }), null);
});

test('a route cut short keeps its first part exactly, and goes on smoothly from there', () => {
  const world = flatWorld(60, 40);
  const whole = routeVia(world, { x: 5, y: 20 }, [{ x: 20, y: 8 }], { x: 52, y: 20 });
  const i = 25, start = routeStart(world, whole, i), [x, y] = whole.tiles[i];
  assert.deepEqual(start.tiles, whole.tiles.slice(0, i + 1));
  assert.equal(start.dirs.length, i);
  assert.ok(start.cost > 0 && start.cost < whole.cost);
  const on = routeVia(world, { x, y }, [], { x: 30, y: 35 }, 0, { prefix: start });
  assert.deepEqual(on.tiles.slice(0, i + 1), start.tiles);
  assert.ok(through(on, { x: 30, y: 35 }) && smooth(on), 'on to the new square, gently');
  assert.equal(routeVia(world, { x, y }, [], { x, y }, 0, { prefix: start }), start, 'or ending at the cut');
});
