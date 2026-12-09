import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateWorld, flatWorld, T } from '../src/world.js';
import { DIRS, opposite, turnOk } from '../src/dirs.js';
import { canLeave, segmentCost, findBuildPath, buildPath, findTrainPath, hasTrack } from '../src/track.js';
import { catchment, revenueFor } from '../src/economy.js';
import { createGame, placeStation, buyTrain, advance, availableLocos, carTypes, routeOf } from '../src/game.js';

// ---------- world ----------
test('world generation is deterministic per seed', () => {
  const a = generateWorld({ seed: 'x', w: 60, h: 40 });
  const b = generateWorld({ seed: 'x', w: 60, h: 40 });
  assert.deepEqual(Array.from(a.terrain), Array.from(b.terrain));
  assert.deepEqual(a.cities.map(c => c.name), b.cities.map(c => c.name));
});

test('eastern seaboard: the east edge is mostly ocean, the west mostly land', () => {
  const w = generateWorld({ seed: 'coast', w: 96, h: 64 });
  let eastSea = 0, westSea = 0;
  for (let y = 0; y < w.h; y++) {
    if (w.terrain[tileIndex(w, w.w, y) - 1] === T.OCEAN) eastSea++;
    if (w.terrain[y * w.w] === T.OCEAN) westSea++;
  }
  assert.ok(eastSea > w.h * 0.7, `east sea ${eastSea}`);
  assert.ok(westSea < w.h * 0.1, `west sea ${westSea}`);
});

test('cities and industries sit on dry land with unique names', () => {
  const w = generateWorld({ seed: 'towns', w: 96, h: 64 });
  assert.ok(w.cities.length >= 10);
  assert.ok(w.industries.length >= 12);
  for (const c of w.cities) for (const [x, y] of c.tiles) assert.notEqual(w.terrain[tileIndex(w, x, y)], T.OCEAN);
  for (const i of w.industries) assert.ok(![T.OCEAN, T.LAKE].includes(w.terrain[tileIndexOf(w, i)]));
  assert.equal(new Set(w.cities.map(c => c.name)).size, w.cities.length);
  assert.ok(w.river.some(v => v), 'has rivers');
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
  const w = flatWorld(10, 10);
  const clear = segmentCost(w, 1, 1, 2);
  assert.ok(clear > 0);
  assert.ok(segmentCost(w, 1, 1, 3) > clear, 'diagonal dearer');
  w.terrain[1 * 10 + 3] = T.MOUNTAINS;
  assert.ok(segmentCost(w, 2, 1, 2) > clear * 3, 'mountain dearer');
  w.river[5 * 10 + 3] = 1;
  assert.ok(segmentCost(w, 2, 5, 2) >= 40000, 'bridge');
  w.terrain[8 * 10 + 3] = T.OCEAN;
  assert.equal(segmentCost(w, 2, 8, 2), Infinity);
});

test('build path routes around water and charges once per new segment', () => {
  const w = flatWorld(20, 10);
  for (let y = 0; y < 8; y++) w.terrain[y * 20 + 10] = T.LAKE;
  const p = findBuildPath(w, { x: 2, y: 2 }, { x: 18, y: 2 });
  assert.ok(p, 'found');
  assert.deepEqual(p.tiles[0], [2, 2]);
  assert.deepEqual(p.tiles.at(-1), [18, 2]);
  assert.ok(p.tiles.every(([x, y]) => w.terrain[y * 20 + x] !== T.LAKE));
  // consecutive tiles adjacent, turns never sharper than 90 degrees
  for (let i = 1; i < p.dirs.length; i++) assert.ok(turnOk(p.dirs[i - 1], p.dirs[i]));
  const before = p.cost;
  buildPath(w, p);
  assert.ok(hasTrack(w, 2, 2) && hasTrack(w, 18, 2));
  assert.ok(before > 0);
});

test('track bits are symmetric between neighbours', () => {
  const w = flatWorld(8, 8);
  buildPath(w, findBuildPath(w, { x: 1, y: 1 }, { x: 5, y: 4 }));
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
    const bits = w.track[y * 8 + x];
    for (let d = 0; d < 8; d++) if (bits & (1 << d)) {
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      assert.ok(w.track[ny * 8 + nx] & (1 << opposite(d)));
    }
  }
});

test('train path follows only built track and respects curves', () => {
  const w = flatWorld(20, 10);
  buildPath(w, findBuildPath(w, { x: 1, y: 5 }, { x: 15, y: 5 }));
  const p = findTrainPath(w, { x: 1, y: 5 }, { x: 15, y: 5 });
  assert.equal(p.length, 15);
  assert.equal(findTrainPath(w, { x: 1, y: 5 }, { x: 15, y: 8 }), null);
});

// ---------- economy ----------
test('catchment gathers supply and demand from city and industry tiles', () => {
  const g = createGame({ seed: 'econ' });
  const city = g.world.cities.find(c => c.size >= 2);
  const c = catchment(g.world, city.x, city.y, 3);
  assert.ok(c.supply.passengers > 0 && c.supply.mail > 0);
  assert.ok(c.demand.has('passengers') && c.demand.has('mail'));
  const mine = g.world.industries.find(i => i.type === 'coalmine');
  assert.ok(catchment(g.world, mine.x, mine.y, 2).supply.coal > 0);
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
  const g = createGame({ seed: 'rules' });
  const [a, b] = g.world.cities;
  const s1 = placeStation(g, a.x, a.y);
  assert.ok(s1.ok, s1.error);
  const s2 = placeStation(g, b.x, b.y);
  assert.ok(!s2.ok, 'must be on track');
  assert.match(s2.error, /track/i);
});

test('end to end: two connected stations, a train delivers and earns revenue', () => {
  const g = createGame({ seed: 'e2e' });
  const [a, b] = pickPair(g.world);
  assert.ok(placeStation(g, a.x, a.y).ok);
  const path = findBuildPath(g.world, { x: a.x, y: a.y }, { x: b.x, y: b.y });
  assert.ok(path, 'route between cities');
  const cashBefore = g.cash;
  buildPath(g.world, path); g.cash -= path.cost;
  assert.ok(placeStation(g, b.x, b.y).ok);
  const loco = availableLocos(g)[0];
  const t = buyTrain(g, loco.id, ['mail', 'passengers', 'passengers'], g.stations.map(s => s.id));
  assert.ok(t.ok, t.error);
  assert.ok(g.cash < cashBefore);
  advance(g, 400);
  assert.ok(g.revenueTotal > 0, 'earned money');
  assert.ok(g.news.some(n => /first train/i.test(n.headline)), 'first-train headline');
  assert.ok(g.date.year >= 1831);
});

function pickPair(world) {
  const cs = world.cities;
  let best = null;
  for (const a of cs) for (const b of cs) {
    if (a === b) continue;
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d > 12 && d < 25 && (!best || d < best.d)) best = { a, b, d };
  }
  return [best.a, best.b];
}

test('render data: ordered river courses and a signed shoreline field', () => {
  const w = generateWorld({ seed: 'render', w: 96, h: 64 });
  assert.ok(w.rivers.length > 0);
  for (const course of w.rivers)
    for (let k = 1; k < course.length; k++) {
      const a = course[k - 1], b = course[k];
      const [ax, ay] = tileXY(w, a), [bx, by] = tileXY(w, b), dx = Math.abs(ax - bx), dy = Math.abs(ay - by);
      assert.equal(dx + dy, 1, 'river steps are 4-adjacent');
    }
  for (let i = 0; i < w.w * w.h; i++) {
    const water = w.terrain[i] === T.OCEAN || w.terrain[i] === T.LAKE;
    assert.equal(w.shore[i] < 0, water);
  }
  assert.equal(w.wet.length, w.w * w.h);
});

import { layTrack, tearUp, layStep } from '../src/game.js';

test('laying track charges cash and needs a connected railhead', () => {
  const g = createGame({ seed: 'lay' });
  const [a, target] = pickPair(g.world);
  const p0 = findBuildPath(g.world, a, target);
  assert.ok(!layTrack(g, p0).ok, 'no station yet: nothing to build from');
  placeStation(g, a.x, a.y);
  const p = findBuildPath(g.world, a, target);
  const cash = g.cash;
  const r = layTrack(g, p);
  assert.ok(r.ok, r.error);
  assert.equal(g.cash, cash - p.cost);
  assert.equal(g.ledger.track, p.cost);
});

test('layStep extends one segment from the railhead (numpad style)', () => {
  const g = createGame({ world: flatWorld(10, 10) });
  placeStation(g, 2, 2);
  const r = layStep(g, { x: 2, y: 2 }, 2);
  assert.ok(r.ok);
  assert.deepEqual(r.railhead, { x: 3, y: 2 });
  assert.ok(hasTrack(g.world, 3, 2));
});

test('tearing up track removes rails but never a station', () => {
  const g = createGame({ world: flatWorld(10, 10) });
  placeStation(g, 2, 2);
  layStep(g, { x: 2, y: 2 }, 2); layStep(g, { x: 3, y: 2 }, 2);
  assert.ok(tearUp(g, 3, 2).ok);
  assert.ok(!hasTrack(g.world, 3, 2));
  assert.ok(!tearUp(g, 2, 2).ok);
});

import { issueBond, repayBond, nextBondRate, BOND_SIZE } from '../src/game.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

test('bonds: start with one, issue more at rising rates, up to a limit', () => {
  const g = createGame({ world: flatWorld(10, 10) });
  assert.equal(g.bondList.length, 1);
  assert.equal(g.bonds, BOND_SIZE);
  const cash = g.cash, rate = nextBondRate(g);
  assert.ok(issueBond(g).ok);
  assert.equal(g.cash, cash + BOND_SIZE);
  assert.equal(g.bondList.at(-1).rate, rate);
  assert.ok(nextBondRate(g) > rate, 'credit gets dearer');
  while (issueBond(g).ok);
  assert.ok(!issueBond(g).ok, 'limit reached');
});

test('bonds: repaying retires the dearest bond and needs the cash', () => {
  const g = createGame({ world: flatWorld(10, 10) });
  issueBond(g); issueBond(g);
  const dearest = Math.max(...g.bondList.map(b => b.rate));
  assert.ok(repayBond(g).ok);
  assert.ok(g.bondList.every(b => b.rate < dearest));
  g.cash = 1000;
  assert.match(repayBond(g).error, /cash/i);
});

test('bonds: yearly interest is the sum over outstanding bonds', () => {
  const g = createGame({ world: flatWorld(10, 10) });
  issueBond(g);
  const expected = g.bondList.reduce((s, b) => s + b.amount * b.rate, 0);
  advance(g, 360);
  assert.equal(g.reports[0].interest, Math.round(expected));
});

test('diagonal track: a right-angle bend is spread over 45° steps', () => {
  const w = flatWorld(20, 20);
  const p = findBuildPath(w, { x: 2, y: 10 }, { x: 10, y: 2 });
  assert.ok(p.dirs.some(d => d % 2 === 1), 'uses diagonals');
  for (let i = 1; i < p.dirs.length; i++) assert.ok(turnOk(p.dirs[i - 1], p.dirs[i]));
});

test('branching off a line never starts with a sharp corner', () => {
  const g = createGame({ world: flatWorld(20, 20) });
  placeStation(g, 1, 10);
  layTrack(g, findBuildPath(g.world, { x: 1, y: 10 }, { x: 15, y: 10 }));
  const p = findBuildPath(g.world, { x: 8, y: 10 }, { x: 8, y: 3 });
  assert.ok([1, 7].includes(p.dirs[0]), `branch leaves at 45°, got ${p.dirs[0]}`);
  assert.ok(layTrack(g, p).ok);
  assert.ok(findTrainPath(g.world, { x: 1, y: 10 }, { x: 8, y: 3 }) || findTrainPath(g.world, { x: 15, y: 10 }, { x: 8, y: 3 }),
    'trains from one end of the line can take the branch');
  assert.ok(!layStep(g, { x: 12, y: 10 }, 0).ok, 'numpad refuses a 90° spur');
  assert.ok(layStep(g, { x: 12, y: 10 }, 1).ok, 'numpad allows a 45° spur');
});

test('stations allow any departure direction (trains reverse there)', () => {
  const g = createGame({ world: flatWorld(20, 20) });
  placeStation(g, 10, 10);
  layTrack(g, findBuildPath(g.world, { x: 10, y: 10 }, { x: 16, y: 10 }));
  assert.ok(canLeave(g.world, 10, 10, 0), 'straight north out of the station is allowed…');
  assert.ok(!canLeave(g.world, 16, 10, 0), '…where the end of a plain line allows no right angle');
  assert.ok(findBuildPath(g.world, { x: 10, y: 10 }, { x: 10, y: 4 }), '(the surveyor prefers a curve: test/track-routes.test.js)');
});

const runsAlongExisting = (w, p) => p.tiles.slice(0, -1).some(([x, y], i) => w.track[tileIndex(w, x, y)] & (1 << p.dirs[i]));

test('closing a loop: a second route between connected points is new track', () => {
  const g = createGame({ world: flatWorld(30, 24) });
  placeStation(g, 4, 12);
  layTrack(g, findBuildPath(g.world, { x: 4, y: 12 }, { x: 20, y: 12 }));
  const loop = findBuildPath(g.world, { x: 20, y: 12 }, { x: 4, y: 12 });
  assert.ok(loop, 'a loop back to the station exists');
  assert.ok(loop.cost > 0);
  assert.ok(!runsAlongExisting(g.world, loop), 'never runs along existing rails');
  assert.ok(layTrack(g, loop).ok);
});

test('joining a line mid-way arrives at an angle trains can run through', () => {
  const g = createGame({ world: flatWorld(30, 24) });
  placeStation(g, 2, 12);
  layTrack(g, findBuildPath(g.world, { x: 2, y: 12 }, { x: 25, y: 12 }));
  placeStation(g, 13, 4);
  const spur = findBuildPath(g.world, { x: 13, y: 4 }, { x: 13, y: 12 });
  assert.ok([3, 5].includes(spur.dirs.at(-1)), `arrives diagonally, got ${spur.dirs.at(-1)}`);
});

test('the default map is large, with towns spread out to leave room for growth', () => {
  const w = generateWorld({ seed: 'roomy' });
  assert.ok(w.w >= 140 && w.h >= 90, `${w.w}×${w.h}`);
  assert.ok(w.cities.length >= 18, `${w.cities.length} towns`);
  for (const a of w.cities) for (const b of w.cities)
    if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 12, `${a.name}–${b.name} too close`);
  assert.ok(w.industries.filter(i => i.type === 'coalmine').length >= 14, 'industries scale with the map');
});

test('train routes are cached but follow track changes', () => {
  const g = createGame({ world: flatWorld(30, 12) });
  placeStation(g, 2, 5);
  layTrack(g, findBuildPath(g.world, { x: 2, y: 5 }, { x: 20, y: 5 }));
  placeStation(g, 20, 5);
  const v = g.trackVersion;
  const t = buyTrain(g, availableLocos(g)[0].id, ['mail'], [0, 1]).train;
  advance(g, 120);
  assert.ok(t.state !== 'stuck');
  assert.ok(tearUp(g, 11, 5).ok);
  assert.ok(g.trackVersion > v, 'track changes bump the version');
  advance(g, 200);
  assert.equal(t.state, 'stuck', 'the cached route is dropped once the line is cut');
});

test('an annual report keeps the year-end cash and bonds, to read back later', () => {
  const g = createGame({ seed: 'books' });
  advance(g, 360);
  const r = g.reports.at(-1);
  assert.equal(r.cash, g.cash);
  assert.equal(r.bonds, g.bonds);
  assert.equal(g.news.findLast(n => n.kind === 'report').year, r.year, 'its news names its year (the back issues open it)');
});

test('a locomotive may run on its own, without any wagons: bought so, or refitted to none', async () => {
  const { refitTrain, trainLoad } = await import('../src/trains.js');
  const g = createGame({ seed: 'e2e' });
  const [a, b] = pickPair(g.world);
  placeStation(g, a.x, a.y);
  const path = findBuildPath(g.world, { x: a.x, y: a.y }, { x: b.x, y: b.y });
  buildPath(g.world, path);
  placeStation(g, b.x, b.y);
  const loco = availableLocos(g)[0];
  const cash = g.cash;
  const t = buyTrain(g, loco.id, [], g.stations.map(s => s.id));
  assert.ok(t.ok, t.error);
  assert.equal(cash - g.cash, loco.price, 'only the engine is paid for');
  const calls = new Set();
  for (let d = 0; d < 400; d++) { advance(g, 1); calls.add(t.train.stopIdx); }
  assert.deepEqual([...calls].sort(), [0, 1], 'it runs its route, calling at both stops');
  g.cash = 1e7;
  const bought = buyTrain(g, loco.id, ['mail'], routeOf(t.train));
  assert.ok(bought.ok, bought.error);
  const other = bought.train;
  assert.ok(refitTrain(g, other, { cars: [], stops: routeOf(other) }).ok, 'refitted to no wagons');
  advance(g, 60);
  assert.deepEqual(carTypes(other), []);
  assert.equal(buyTrain(g, loco.id, Array(9).fill('mail'), routeOf(t.train)).ok, false, 'still at most eight');
});
