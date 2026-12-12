import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, flatWorld, T } from '../src/world.js';
import { DIRS, opposite, turnOk } from '../src/dirs.js';
import { canLeave, segmentCost, findBuildPath, buildPath, findTrainPath, hasTrack } from '../src/track.js';
import { catchment, revenueFor } from '../src/economy.js';
import { createGame, placeStation, buyTrain, advance, availableLocos, carTypes, routeOf } from '../src/game.js';

// ---------- world ----------
test('world generation is deterministic per seed', () => {
  const first = generateWorld({ seed: 'x', w: 60, h: 40 });
  const second = generateWorld({ seed: 'x', w: 60, h: 40 });
  assert.deepEqual(Array.from(first.terrain), Array.from(second.terrain));
  assert.deepEqual(first.cities.map(city => city.name), second.cities.map(city => city.name));
});

test('eastern seaboard: the east edge is mostly ocean, the west mostly land', () => {
  const world = generateWorld({ seed: 'coast', w: 96, h: 64 });
  let eastSea = 0, westSea = 0;
  for (let y = 0; y < world.h; y++) {
    if (world.terrain[tileIndex(world, world.w, y) - 1] === T.OCEAN) eastSea++;
    if (world.terrain[y * world.w] === T.OCEAN) westSea++;
  }
  assert.ok(eastSea > world.h * 0.7, `east sea ${eastSea}`);
  assert.ok(westSea < world.h * 0.1, `west sea ${westSea}`);
});

test('cities and industries sit on dry land with unique names', () => {
  const world = generateWorld({ seed: 'towns', w: 96, h: 64 });
  assert.ok(world.cities.length >= 10);
  assert.ok(world.industries.length >= 12);
  for (const city of world.cities) for (const [x, y] of city.tiles) assert.notEqual(world.terrain[tileIndex(world, x, y)], T.OCEAN);
  for (const i of world.industries) assert.ok(![T.OCEAN, T.LAKE].includes(world.terrain[tileIndexOf(world, i)]));
  assert.equal(new Set(world.cities.map(city => city.name)).size, world.cities.length);
  assert.ok(world.river.some(isRiver => isRiver), 'has rivers');
});

// ---------- directions ----------
test('directions: opposite and turn limits', () => {
  assert.equal(DIRS.length, 8);
  assert.equal(opposite(0), 4);
  assert.equal(opposite(7), 3);
  assert.ok(turnOk(0, 0));
  assert.ok(turnOk(0, 1) && turnOk(0, 7), '45° is a gentle curve');
  assert.ok(!turnOk(0, 2) && !turnOk(0, 6), '90° is a sharp corner');
  assert.ok(!turnOk(0, 3) && !turnOk(0, 5) && !turnOk(0, 4));
});

// ---------- track ----------
test('segment cost depends on terrain, diagonals and bridges', () => {
  const world = flatWorld(10, 10);
  const clear = segmentCost(world, 1, 1, 2);
  assert.ok(clear > 0);
  assert.ok(segmentCost(world, 1, 1, 3) > clear, 'diagonal dearer');
  world.terrain[1 * 10 + 3] = T.MOUNTAINS;
  assert.ok(segmentCost(world, 2, 1, 2) > clear * 3, 'mountain dearer');
  world.river[5 * 10 + 3] = 1;
  assert.ok(segmentCost(world, 2, 5, 2) >= 40000, 'bridge');
  world.terrain[8 * 10 + 3] = T.OCEAN;
  assert.equal(segmentCost(world, 2, 8, 2), Infinity);
});

test('build path routes around water and charges once per new segment', () => {
  const world = flatWorld(20, 10);
  for (let y = 0; y < 8; y++) world.terrain[y * 20 + 10] = T.LAKE;
  const path = findBuildPath(world, { x: 2, y: 2 }, { x: 18, y: 2 });
  assert.ok(path, 'found');
  assert.deepEqual(path.tiles[0], [2, 2]);
  assert.deepEqual(path.tiles.at(-1), [18, 2]);
  assert.ok(path.tiles.every(([x, y]) => world.terrain[y * 20 + x] !== T.LAKE));
  // consecutive tiles adjacent, turns never sharper than 90 degrees
  for (let i = 1; i < path.dirs.length; i++) assert.ok(turnOk(path.dirs[i - 1], path.dirs[i]));
  const before = path.cost;
  buildPath(world, path);
  assert.ok(hasTrack(world, 2, 2) && hasTrack(world, 18, 2));
  assert.ok(before > 0);
});

test('track bits are symmetric between neighbours', () => {
  const world = flatWorld(8, 8);
  buildPath(world, findBuildPath(world, { x: 1, y: 1 }, { x: 5, y: 4 }));
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const bits = world.track[y * 8 + x];
    for (let dir = 0; dir < 8; dir++) if (bits & (1 << dir)) {
      const nx = x + DIRS[dir][0], ny = y + DIRS[dir][1];
      assert.ok(world.track[ny * 8 + nx] & (1 << opposite(dir)));
    }
  }
});

test('train path follows only built track and respects curves', () => {
  const world = flatWorld(20, 10);
  buildPath(world, findBuildPath(world, { x: 1, y: 5 }, { x: 15, y: 5 }));
  const path = findTrainPath(world, { x: 1, y: 5 }, { x: 15, y: 5 });
  assert.equal(path.length, 15);
  assert.equal(findTrainPath(world, { x: 1, y: 5 }, { x: 15, y: 8 }), null);
});

// ---------- economy ----------
test('catchment gathers supply and demand from city and industry tiles', () => {
  const game = createGame({ seed: 'econ' });
  const city = game.world.cities.find(city => city.size >= 2);
  const area = catchment(game.world, city.x, city.y, 3);
  assert.ok(area.supply.passengers > 0 && area.supply.mail > 0);
  assert.ok(area.demand.has('passengers') && area.demand.has('mail'));
  const mine = game.world.industries.find(industry => industry.type === 'coalmine');
  assert.ok(catchment(game.world, mine.x, mine.y, 2).supply.coal > 0);
});

test('revenue grows with distance and shrinks with slow delivery', () => {
  const fast = revenueFor('passengers', 30, 10);
  assert.ok(revenueFor('passengers', 60, 20) > fast);
  assert.ok(revenueFor('passengers', 30, 80) < fast);
  assert.ok(revenueFor('mail', 30, 10) > fast, 'mail pays more');
  assert.ok(revenueFor('passengers', 30, 1000) > 0, 'never negative');
});

// ---------- game ----------
test('first station is free-standing, later stations must be on track', () => {
  const game = createGame({ seed: 'rules' });
  const [from, to] = game.world.cities;
  const s1 = placeStation(game, from.x, from.y);
  assert.ok(s1.ok, s1.error);
  const s2 = placeStation(game, to.x, to.y);
  assert.ok(!s2.ok, 'must be on track');
  assert.match(s2.error, /track/i);
});

test('end to end: two connected stations, a train delivers and earns revenue', () => {
  const game = createGame({ seed: 'e2e' });
  const [from, to] = pickPair(game.world);
  assert.ok(placeStation(game, from.x, from.y).ok);
  const path = findBuildPath(game.world, { x: from.x, y: from.y }, { x: to.x, y: to.y });
  assert.ok(path, 'route between cities');
  const cashBefore = game.cash;
  buildPath(game.world, path); game.cash -= path.cost;
  assert.ok(placeStation(game, to.x, to.y).ok);
  const loco = availableLocos(game)[0];
  const train = buyTrain(game, loco.id, ['mail', 'passengers', 'passengers'], game.stations.map(station => station.id));
  assert.ok(train.ok, train.error);
  assert.ok(game.cash < cashBefore);
  advance(game, 400);
  assert.ok(game.revenueTotal > 0, 'earned money');
  assert.ok(game.news.some(item => /first train/i.test(item.headline)), 'first-train headline');
  assert.ok(game.date.year >= 1831);
});

function pickPair(world) {
  const cs = world.cities;
  let best = null;
  for (const city of cs) for (const other of cs) {
    if (city === other) continue;
    const distance = Math.hypot(city.x - other.x, city.y - other.y);
    if (distance > 12 && distance < 25 && (!best || distance < best.distance)) best = { city, other, distance };
  }
  return [best.city, best.other];
}

test('render data: ordered river courses and a signed shoreline field', () => {
  const world = generateWorld({ seed: 'render', w: 96, h: 64 });
  assert.ok(world.rivers.length > 0);
  for (const course of world.rivers)
    for (let k = 1; k < course.length; k++) {
      const from = course[k - 1], to = course[k];
      const [ax, ay] = tileXY(world, from), [bx, by] = tileXY(world, to), dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
      assert.equal(dx + dy, 1, 'river steps are 4-adjacent');
    }
  for (let i = 0; i < world.w * world.h; i++) {
    const water = world.terrain[i] === T.OCEAN || world.terrain[i] === T.LAKE;
    assert.equal(world.shore[i] < 0, water);
  }
  assert.equal(world.wet.length, world.w * world.h);
});

import { layTrack, tearUp, layStep } from '../src/game.js';

test('laying track charges cash and needs a connected railhead', () => {
  const game = createGame({ seed: 'lay' });
  const [start, target] = pickPair(game.world);
  const p0 = findBuildPath(game.world, start, target);
  assert.ok(!layTrack(game, p0).ok, 'no station yet: nothing to build from');
  placeStation(game, start.x, start.y);
  const path = findBuildPath(game.world, start, target);
  const cash = game.cash;
  const result = layTrack(game, path);
  assert.ok(result.ok, result.error);
  assert.equal(game.cash, cash - path.cost);
  assert.equal(game.ledger.track, path.cost);
});

test('layStep extends one segment from the railhead (numpad style)', () => {
  const game = createGame({ world: flatWorld(10, 10) });
  placeStation(game, 2, 2);
  const result = layStep(game, { x: 2, y: 2 }, 2);
  assert.ok(result.ok);
  assert.deepEqual(result.railhead, { x: 3, y: 2 });
  assert.ok(hasTrack(game.world, 3, 2));
});

test('tearing up track removes rails but never a station', () => {
  const game = createGame({ world: flatWorld(10, 10) });
  placeStation(game, 2, 2);
  layStep(game, { x: 2, y: 2 }, 2); layStep(game, { x: 3, y: 2 }, 2);
  assert.ok(tearUp(game, 3, 2).ok);
  assert.ok(!hasTrack(game.world, 3, 2));
  assert.ok(!tearUp(game, 2, 2).ok);
});

import { issueBond, repayBond, nextBondRate, BOND_SIZE } from '../src/game.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

test('bonds: start with one, issue more at rising rates, up to a limit', () => {
  const game = createGame({ world: flatWorld(10, 10) });
  assert.equal(game.bondList.length, 1);
  assert.equal(game.bonds, BOND_SIZE);
  const cash = game.cash, rate = nextBondRate(game);
  assert.ok(issueBond(game).ok);
  assert.equal(game.cash, cash + BOND_SIZE);
  assert.equal(game.bondList.at(-1).rate, rate);
  assert.ok(nextBondRate(game) > rate, 'credit gets dearer');
  while (issueBond(game).ok);
  assert.ok(!issueBond(game).ok, 'limit reached');
});

test('bonds: repaying retires the dearest bond and needs the cash', () => {
  const game = createGame({ world: flatWorld(10, 10) });
  issueBond(game); issueBond(game);
  const dearest = Math.max(...game.bondList.map(bond => bond.rate));
  assert.ok(repayBond(game).ok);
  assert.ok(game.bondList.every(bond => bond.rate < dearest));
  game.cash = 1000;
  assert.match(repayBond(game).error, /cash/i);
});

test('bonds: yearly interest is the sum over outstanding bonds', () => {
  const game = createGame({ world: flatWorld(10, 10) });
  issueBond(game);
  const expected = game.bondList.reduce((sum, bond) => sum + bond.amount * bond.rate, 0);
  advance(game, 360);
  assert.equal(game.reports[0].interest, Math.round(expected));
});

test('diagonal track: a right-angle bend is spread over 45° steps', () => {
  const world = flatWorld(20, 20);
  const path = findBuildPath(world, { x: 2, y: 10 }, { x: 10, y: 2 });
  assert.ok(path.dirs.some(dir => dir % 2 === 1), 'uses diagonals');
  for (let i = 1; i < path.dirs.length; i++) assert.ok(turnOk(path.dirs[i - 1], path.dirs[i]));
});

test('branching off a line never starts with a sharp corner', () => {
  const game = createGame({ world: flatWorld(20, 20) });
  placeStation(game, 1, 10);
  layTrack(game, findBuildPath(game.world, { x: 1, y: 10 }, { x: 15, y: 10 }));
  const path = findBuildPath(game.world, { x: 8, y: 10 }, { x: 8, y: 3 });
  assert.ok([1, 7].includes(path.dirs[0]), `branch leaves at 45°, got ${path.dirs[0]}`);
  assert.ok(layTrack(game, path).ok);
  assert.ok(findTrainPath(game.world, { x: 1, y: 10 }, { x: 8, y: 3 }) || findTrainPath(game.world, { x: 15, y: 10 }, { x: 8, y: 3 }),
    'trains from one end of the line can take the branch');
  assert.ok(!layStep(game, { x: 12, y: 10 }, 0).ok, 'numpad refuses a 90° spur');
  assert.ok(layStep(game, { x: 12, y: 10 }, 1).ok, 'numpad allows a 45° spur');
});

test('stations allow any departure direction (trains reverse there)', () => {
  const game = createGame({ world: flatWorld(20, 20) });
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 16, y: 10 }));
  assert.ok(canLeave(game.world, 10, 10, 0), 'straight north out of the station is allowed…');
  assert.ok(!canLeave(game.world, 16, 10, 0), '…where the end of a plain line allows no right angle');
  assert.ok(findBuildPath(game.world, { x: 10, y: 10 }, { x: 10, y: 4 }), '(the surveyor prefers a curve: test/track-routes.test.js)');
});

const runsAlongExisting = (world, path) => path.tiles.slice(0, -1).some(([x, y], i) => world.track[tileIndex(world, x, y)] & (1 << path.dirs[i]));

test('closing a loop: a second route between connected points is new track', () => {
  const game = createGame({ world: flatWorld(30, 24) });
  placeStation(game, 4, 12);
  layTrack(game, findBuildPath(game.world, { x: 4, y: 12 }, { x: 20, y: 12 }));
  const loop = findBuildPath(game.world, { x: 20, y: 12 }, { x: 4, y: 12 });
  assert.ok(loop, 'a loop back to the station exists');
  assert.ok(loop.cost > 0);
  assert.ok(!runsAlongExisting(game.world, loop), 'never runs along existing rails');
  assert.ok(layTrack(game, loop).ok);
});

test('joining a line mid-way arrives at an angle trains can run through', () => {
  const game = createGame({ world: flatWorld(30, 24) });
  placeStation(game, 2, 12);
  layTrack(game, findBuildPath(game.world, { x: 2, y: 12 }, { x: 25, y: 12 }));
  placeStation(game, 13, 4);
  const spur = findBuildPath(game.world, { x: 13, y: 4 }, { x: 13, y: 12 });
  assert.ok([3, 5].includes(spur.dirs.at(-1)), `arrives diagonally, got ${spur.dirs.at(-1)}`);
});

test('the default map is large, with towns spread out to leave room for growth', () => {
  const world = generateWorld({ seed: 'roomy' });
  assert.ok(world.w >= 140 && world.h >= 90, `${world.w}×${world.h}`);
  assert.ok(world.cities.length >= 18, `${world.cities.length} towns`);
  for (const city of world.cities) for (const other of world.cities)
    if (city !== other) assert.ok(Math.hypot(city.x - other.x, city.y - other.y) >= 12, `${city.name}–${other.name} too close`);
  assert.ok(world.industries.filter(industry => industry.type === 'coalmine').length >= 14, 'industries scale with the map');
});

test('train routes are cached but follow track changes', () => {
  const game = createGame({ world: flatWorld(30, 12) });
  placeStation(game, 2, 5);
  layTrack(game, findBuildPath(game.world, { x: 2, y: 5 }, { x: 20, y: 5 }));
  placeStation(game, 20, 5);
  const version = game.trackVersion;
  const train = buyTrain(game, availableLocos(game)[0].id, ['mail'], [0, 1]).train;
  advance(game, 120);
  assert.ok(train.state !== 'stuck');
  assert.ok(tearUp(game, 11, 5).ok);
  assert.ok(game.trackVersion > version, 'track changes bump the version');
  advance(game, 200);
  assert.equal(train.state, 'stuck', 'the cached route is dropped once the line is cut');
});

test('an annual report keeps the year-end cash and bonds, to read back later', () => {
  const game = createGame({ seed: 'books' });
  advance(game, 360);
  const report = game.reports.at(-1);
  assert.equal(report.cash, game.cash);
  assert.equal(report.bonds, game.bonds);
  assert.equal(game.news.findLast(item => item.kind === 'report').year, report.year, 'its news names its year (the back issues open it)');
});

test('a locomotive may run on its own, without any wagons: bought so, or refitted to none', async () => {
  const { refitTrain } = await import('../src/trains.js');
  const game = createGame({ seed: 'e2e' });
  const [from, to] = pickPair(game.world);
  placeStation(game, from.x, from.y);
  const path = findBuildPath(game.world, { x: from.x, y: from.y }, { x: to.x, y: to.y });
  buildPath(game.world, path);
  placeStation(game, to.x, to.y);
  const loco = availableLocos(game)[0];
  const cash = game.cash;
  const train = buyTrain(game, loco.id, [], game.stations.map(station => station.id));
  assert.ok(train.ok, train.error);
  assert.equal(cash - game.cash, loco.price, 'only the engine is paid for');
  const calls = new Set();
  for (let day = 0; day < 400; day++) { advance(game, 1); calls.add(train.train.stopIdx); }
  assert.deepEqual([...calls].sort(), [0, 1], 'it runs its route, calling at both stops');
  game.cash = 1e7;
  const bought = buyTrain(game, loco.id, ['mail'], routeOf(train.train));
  assert.ok(bought.ok, bought.error);
  const other = bought.train;
  assert.ok(refitTrain(game, other, { cars: [], stops: routeOf(other) }).ok, 'refitted to no wagons');
  advance(game, 60);
  assert.deepEqual(carTypes(other), []);
  assert.equal(buyTrain(game, loco.id, Array(9).fill('mail'), routeOf(train.train)).ok, false, 'still at most eight');
});
