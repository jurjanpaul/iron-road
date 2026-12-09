// Steering new track: a route through squares the player picked on the way (waypoints), smooth at each of them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { findBuildPath, routeVia, routeStart } from '../src/track.js';
import { turnOk } from '../src/dirs.js';
import { tileIndex } from '../src/grid.js';

const through = (p, pt) => p.tiles.some(([x, y]) => x === pt.x && y === pt.y);
const smooth = p => p.dirs.every((d, i) => i === 0 || turnOk(p.dirs[i - 1], d));
const E = 2; // directions: 0 N, 1 NE, 2 E, …

test('a leg may be told the way it is heading: it leaves within 45° of that', () => {
  const w = flatWorld(40, 40);
  // heading east, to a square due north: no turning back on itself
  const p = findBuildPath(w, { x: 20, y: 30 }, { x: 20, y: 10 }, 0, { heading: E });
  assert.ok(p);
  assert.ok(turnOk(E, p.dirs[0]), `leaves heading ${p.dirs[0]}`);
});

test('a route through waypoints passes through each, in order, without a sharp turn at any of them', () => {
  const w = flatWorld(60, 40);
  const from = { x: 5, y: 20 }, via = [{ x: 20, y: 8 }, { x: 35, y: 30 }], to = { x: 52, y: 20 };
  const p = routeVia(w, from, via, to);
  assert.ok(p, 'a route');
  assert.deepEqual(p.tiles[0], [from.x, from.y]);
  assert.deepEqual(p.tiles.at(-1), [to.x, to.y]);
  for (const v of via) assert.ok(through(p, v), `through ${v.x},${v.y}`);
  const at = v => p.tiles.findIndex(([x, y]) => x === v.x && y === v.y);
  assert.ok(at(via[0]) < at(via[1]), 'in order');
  assert.ok(smooth(p), 'gentle curves all the way, waypoints included');
  assert.equal(p.dirs.length, p.tiles.length - 1);
  // its cost is the legs' costs together
  const direct = findBuildPath(w, from, to);
  assert.ok(p.cost > direct.cost, 'the detour costs more than the direct line');
});

test('no waypoints: the same as the direct route; an impossible waypoint: no route', () => {
  const w = flatWorld(40, 40);
  const direct = findBuildPath(w, { x: 5, y: 5 }, { x: 30, y: 30 });
  assert.deepEqual(routeVia(w, { x: 5, y: 5 }, [], { x: 30, y: 30 }).tiles, direct.tiles);
  w.terrain[tileIndex(w, 20, 20)] = 0; // water: no track there
  assert.equal(routeVia(w, { x: 5, y: 5 }, [{ x: 20, y: 20 }], { x: 30, y: 30 }), null);
});

test('a route cut short keeps its first part exactly, and goes on smoothly from there', () => {
  const w = flatWorld(60, 40);
  const whole = routeVia(w, { x: 5, y: 20 }, [{ x: 20, y: 8 }], { x: 52, y: 20 });
  const i = 25, start = routeStart(w, whole, i), [x, y] = whole.tiles[i];
  assert.deepEqual(start.tiles, whole.tiles.slice(0, i + 1));
  assert.equal(start.dirs.length, i);
  assert.ok(start.cost > 0 && start.cost < whole.cost);
  const on = routeVia(w, { x, y }, [], { x: 30, y: 35 }, 0, { prefix: start });
  assert.deepEqual(on.tiles.slice(0, i + 1), start.tiles);
  assert.ok(through(on, { x: 30, y: 35 }) && smooth(on), 'on to the new square, gently');
  assert.equal(routeVia(w, { x, y }, [], { x, y }, 0, { prefix: start }), start, 'or ending at the cut');
});
