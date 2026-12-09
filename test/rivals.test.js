import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity, NO_OWNER } from '../src/world.js';
import { findBuildPath, findTrainPath } from '../src/track.js';
import { createGame, placeStation, layTrack, buyTrain, advance, availableLocos, callable, bookValue, STATION_TYPES, CAR_PRICE, routeOf } from '../src/game.js';
import { takeOver } from '../src/takeover.js';
import { holdingsValue } from '../src/valuation.js';
import { addRival } from '../src/rivals.js';
import { servesTown } from '../src/rival-network.js';

// One shared game on a generated map, played for several years without the player doing anything.
const g = createGame({ seed: 'rivalry', w: 110, h: 72 });
advance(g, 360 * 5);

test('rivals appear over the first years, each starting in a town', () => {
  assert.ok(g.rivals.length >= 2, `${g.rivals.length} rivals`);
  for (const r of g.rivals) {
    const own = g.stations.filter(s => s.owner === r.id);
    assert.ok(own.length >= 1, `${r.name} has a station`);
  }
  assert.ok(g.news.some(n => n.headline.includes(g.rivals[0].name)), 'announced');
});

test('rivals expand along their own track', () => {
  const r = g.rivals[0];
  const own = g.stations.filter(s => s.owner === r.id);
  assert.ok(own.length >= 3, `${r.name} has ${own.length} stations`);
  assert.ok(g.world.trackOwner.some(o => o === r.id), 'owns track');
  g.world.track.forEach((bits, i) => { if (bits) assert.notEqual(g.world.trackOwner[i], NO_OWNER, 'every rail has an owner'); });
});

test('rivals earn money from their network, which shows in their share price', () => {
  const r = g.rivals[0];
  assert.ok(r.stock.months.length === 12);
  assert.ok(r.stock.months.reduce((a, b) => a + b, 0) > 0, 'profitable');
  assert.ok(r.stock.price > 5, `price ${r.stock.price.toFixed(2)}`);
});

// Your line A (10,10) → B (28,10) in the town of Bone; a rival with its own station R further east.
function contest() {
  const w = flatWorld(60, 24);
  addCity(w, { name: 'Bone', x: 30, y: 10, size: 2 });
  const game = createGame({ world: w });
  const r = addRival(game);
  r.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 28, y: 10 }));
  placeStation(game, 28, 10);
  placeStation(game, 46, 10, r.id);
  const [A, B, R] = game.stations;
  return { game, r, A, B, R };
}
const at = (game, x, y) => tileIndex(game.world, x, y);
// the rival lays its line from R into your station B
const challenge = ({ game, r, R, B }) => layTrack(game, findBuildPath(game.world, R, B, r.id), r.id);

test("no one may open a depot inside the area a competitor's station covers", () => {
  const { game, B } = contest();
  const r2 = addRival(game); // a newcomer, free to found its first station anywhere
  B.type = 'terminal'; B.radius = 4;
  const inside = placeStation(game, 32, 10, r2.id);
  assert.equal(inside.ok, false);
  assert.match(inside.error, /area/i);
  assert.ok(placeStation(game, 33, 10, r2.id).ok, 'just outside is fine');
});

test('stations merely serving the same town no longer start a rate war', () => {
  const { game } = contest();
  const r2 = addRival(game);
  assert.ok(placeStation(game, 31, 13, r2.id).ok, 'serves Bone from just outside the area of B');
  advance(game, 61);
  assert.equal(game.rateWars.length, 0);
});

test("laying track into a competitor's existing station starts a rate war over it", () => {
  const { game, r, B, R } = contest();
  assert.ok(challenge({ game, r, R, B }).ok);
  assert.equal(game.rateWars.length, 1);
  assert.deepEqual(game.rateWars[0].stations, [R.id, B.id], 'challenger first, then the contested station');
  assert.deepEqual(game.rateWars[0].owners, [r.id, 0]);
  assert.equal(game.world.trackOwner[at(game, 28, 10)], 0, 'the station is still yours meanwhile');
  assert.equal(game.world.trackOwner[at(game, 29, 10)], r.id);
  assert.ok(game.news.some(n => /rate war/i.test(n.headline)));
});

test("track may end in a competitor's station, but not on its plain track", () => {
  const { game, r, R } = contest();
  assert.equal(findBuildPath(game.world, R, { x: 20, y: 10 }, r.id), null);
});

test('the challenger may link to the disputed station from another side too: still the one rate war', () => {
  const ctx = contest();
  const { game, r, B } = ctx;
  assert.ok(challenge(ctx).ok);
  // a second line of the rival's: a branch running south from R, then west and up into B from the south
  const R = game.stations.find(s => s.owner === r.id);
  assert.ok(layTrack(game, findBuildPath(game.world, R, { x: 40, y: 20 }, r.id), r.id).ok);
  const second = layTrack(game, findBuildPath(game.world, { x: 40, y: 20 }, B, r.id), r.id);
  assert.ok(second.ok, second.error);
  assert.equal(game.rateWars.length, 1, 'no second war');
  // and if it loses, both its lines into the station are torn up
  const war = game.rateWars[0];
  const lines = () => [...Array(8).keys()].filter(d => game.world.track[at(game, B.x, B.y)] & (1 << d)).length;
  assert.equal(lines(), 3, 'your line and its two');
  war.score = [0, 1e6]; war.months = 11; // a year in, and you have done far better
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  assert.equal(game.rateWars.length, 0, 'the war is over');
  assert.equal(B.owner, 0, 'you held it');
  assert.equal(lines(), 1, 'both its lines are gone');
});

test('one rate war at a time per station', () => {
  const { game, r, B, R } = contest();
  challenge({ game, r, R, B });
  const r2 = addRival(game); r2.cash = 5e6;
  placeStation(game, 28, 20, r2.id);
  const again = layTrack(game, findBuildPath(game.world, { x: 28, y: 20 }, B, r2.id), r2.id);
  assert.equal(again.ok, false);
  assert.match(again.error, /rate war/i);
});

test("the challenger wins: the station is theirs and the defender's line into it is torn up, to the next station", () => {
  const ctx = contest();
  const { game, r, A, B, R } = ctx;
  const t = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [A.id, B.id]).train;
  challenge(ctx);
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(game.rateWars.length, 0, 'over');
  assert.equal(B.owner, r.id);
  for (let x = 11; x <= 27; x++) {
    assert.equal(game.world.track[at(game, x, 10)], 0, `no rails at ${x}`);
    assert.equal(game.world.trackOwner[at(game, x, 10)], NO_OWNER);
  }
  assert.equal(game.world.track[at(game, 10, 10)] & (1 << 2), 0, 'A no longer leads east');
  assert.equal(game.world.track[at(game, 28, 10)], 1 << 2, "B is joined to the winner's line only");
  assert.equal(game.world.trackOwner[at(game, 35, 10)], r.id, "the winner's line stays");
  assert.ok(!routeOf(t).includes(B.id), 'your train no longer calls there');
  assert.ok(game.news.some(n => /wins the rate war/i.test(n.headline)));
});

test("the defender wins: the challenger's line into the station is torn up and the station stays put", () => {
  const ctx = contest();
  const { game, r, B, R } = ctx;
  challenge(ctx);
  for (let m = 0; m < 13; m++) { B.traffic += 20; advance(game, 30); } // a busy station
  assert.equal(game.rateWars.length, 0, 'over');
  assert.equal(B.owner, 0);
  assert.equal(R.owner, r.id, 'the challenger keeps its own station');
  // (meanwhile the rival may have branched off its own line elsewhere: the tear-up stops at such a junction)
  for (const x of [29, 30]) assert.equal(game.world.track[at(game, x, 10)], 0, `no rails at ${x}`);
  assert.equal(game.world.track[at(game, 28, 10)], 1 << 6, 'B is joined to your line only');
});

test('tearing up stops at a junction, so lines running elsewhere survive', () => {
  const ctx = contest();
  const { game, r, A, B } = ctx;
  // a branch from the middle of your A–B line up to C
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 18, y: 10 }, { x: 24, y: 3 })).ok);
  const C = placeStation(game, 24, 3).station;
  challenge(ctx);
  ctx.R.type = 'terminal'; ctx.R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(B.owner, r.id);
  assert.notEqual(game.world.track[at(game, 14, 10)], 0, 'A to the junction remains');
  assert.equal(game.world.track[at(game, 22, 10)], 0, 'beyond the junction towards B is gone');
  assert.ok(findTrainPath(game.world, A, C, 0), 'A still reaches C');
});

test('rival railroads challenge your stations by building into them', () => {
  const { game, r } = contest();
  game.world.cities[0].size = 4;
  r.cash = 2e7;
  advance(game, 360 * 6);
  assert.ok(game.news.some(n => /rate war/i.test(n.headline)), 'a rate war was started');
  for (const s of game.stations) for (const o of game.stations)
    if (s.owner !== o.owner && s.id < o.id) assert.ok(Math.max(Math.abs(s.x - o.x), Math.abs(s.y - o.y)) > 2, `${s.name} and ${o.name} too close`);
});

test('rival railroads buy into an undervalued railroad, yours included', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const r = addRival(game);
  r.cash = 5e6;
  game.cash = 5e7; // your railroad is worth far more than its stock costs
  advance(game, 30 * 24);
  assert.ok((game.stock.holders[r.id] ?? 0) > 0, `${r.name} bought in`);
});

test('a raided rival defends itself by buying its own stock', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const r = addRival(game);
  r.cash = 5e6;
  r.stock.holders[0] = 40000; // you hold 40% of it
  advance(game, 31);
  assert.ok((r.stock.holders[r.id] ?? 0) > 0, 'treasury stock bought');
});

test('a raided rival with no public stock left defends itself with a tender for the raider’s shares', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const r = addRival(game);
  r.cash = 5e6;
  const r2 = addRival(game);
  r.stock.holders = { 0: 45000, [r.id]: 45000, [r2.id]: 10000 }; // you hold 45%; nothing left for the public
  const cash = game.cash;
  advance(game, 31);
  assert.equal(r.stock.holders[0], undefined, 'your shares were bought by tender');
  assert.ok(game.cash > cash + 45000 * r.stock.prev * 1.9, 'at twice the market price');
});

test('a rival wins control of a bargain railroad by tender when there is no public stock to buy', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const r = addRival(game), r2 = addRival(game);
  r.cash = 5e7; r2.cash = 2e7; // r2 is worth far more than its stock price says
  r2.stock.holders = { [r.id]: 40000, [r2.id]: 60000 };
  r.stock.holders = { [r.id]: 50000 }; // it already holds all the treasury stock it wants of its own
  advance(game, 30 * 12);
  assert.ok((r2.stock.holders[r.id] ?? 0) > 50000, `${r.name} controls ${r2.name}`);
});

// You challenge the rival: your line from B on into its station R.
function yourChallenge() {
  const ctx = contest();
  const { game, B, R } = ctx;
  assert.ok(layTrack(game, findBuildPath(game.world, B, R)).ok);
  return ctx;
}

test('during your rate war your trains can call at the station you are fighting for', () => {
  const { game, A, R } = yourChallenge();
  assert.ok(callable(game, R, 0), 'R can be on your routes');
  const r = buyTrain(game, availableLocos(game)[0].id, ['passengers', 'mail'], [A.id, R.id]);
  assert.ok(r.ok, r.error);
  R.visited = false;
  advance(game, 120);
  assert.ok(R.visited, 'the train has arrived there');
  assert.ok(findTrainPath(game.world, A, R, 0, new Set([tileIndexOf(game.world, R)])), 'a path into R');
});

test("your trains' work at the contested station counts for you in the rate war", () => {
  const { game, A, R } = yourChallenge();
  const w = game.rateWars[0];
  const before = w.score[0];
  R.traffic = 40; // loads your trains handled there this month
  advance(game, 31);
  assert.ok(w.score[0] - before >= 20, `challenger scored ${w.score[0] - before}`);
  void A;
});

test('outside a rate war, and for the defender, a competitor station stays off your routes', () => {
  const { game, A, R } = contest();
  assert.equal(callable(game, R, 0), false);
  assert.equal(buyTrain(game, availableLocos(game)[0].id, ['mail'], [A.id, R.id]).ok, false);
});

test('losing your challenge drops the contested station from your trains', () => {
  const { game, A, R } = yourChallenge();
  const t = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [A.id, R.id]).train;
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.notEqual(R.owner, 0);
  assert.ok(!routeOf(t).includes(R.id));
  assert.equal(callable(game, R, 0), false);
});

// Rival r (station R) challenges a second rival's station S; then you take r over.
function inheritedWar() {
  const ctx = contest();
  const { game, r, R } = ctx;
  const r2 = addRival(game); r2.cash = 5e6;
  assert.ok(placeStation(game, 46, 20, r2.id).ok);
  const S = game.stations.at(-1);
  assert.ok(layTrack(game, findBuildPath(game.world, R, S, r.id), r.id).ok);
  assert.deepEqual(game.rateWars[0].owners, [r.id, r2.id]);
  r.stock.holders = { 0: 60000 };
  assert.ok(takeOver(game, r.id).ok);
  return { ...ctx, r2, S };
}

test("taking over a railroad takes over its side in its rate wars", () => {
  const { game, r2 } = inheritedWar();
  assert.equal(game.rateWars.length, 1);
  assert.deepEqual(game.rateWars[0].owners, [0, r2.id], 'the war is yours now');
});

test("losing an inherited rate war tears up your (inherited) line into their station", () => {
  const { game, R, S } = inheritedWar();
  S.type = 'terminal'; S.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(game.rateWars.length, 0);
  assert.notEqual(S.owner, 0);
  for (let y = 11; y <= 19; y++) assert.equal(game.world.track[at(game, 46, y)], 0, `no rails at 46,${y}`);
  assert.equal(game.world.track[at(game, R.x, R.y)] & (1 << 4), 0, 'R no longer leads south');
});

test("winning an inherited rate war brings their station to you, not to the railroad you took over", () => {
  const { game, R, S } = inheritedWar();
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(game.rateWars.length, 0);
  assert.equal(S.owner, 0);
});

import { takeoverSummary } from '../src/takeover.js';

test('before a takeover you can see what it brings: cash, debts, stations, track and stock held', () => {
  const { game, r, R, B } = contest();
  assert.ok(layTrack(game, findBuildPath(game.world, R, { x: 40, y: 16 }, r.id), r.id).ok);
  r.cash = 420000; r.bonds = 500000;
  const r2 = addRival(game);
  r2.stock.holders[r.id] = 20000; // it holds a fifth of another railroad
  const s = takeoverSummary(game, r.id);
  assert.equal(s.name, r.name);
  assert.equal(s.cash, 420000);
  assert.equal(s.bonds, 500000);
  assert.equal(s.stations, 1);
  assert.equal(s.track, game.world.trackOwner.filter(o => o === r.id).length);
  assert.ok(s.track > 5);
  assert.deepEqual(s.holdings.map(h => [h.name, h.shares]), [[r2.name, 20000]]);
  assert.ok(s.holdingsValue > 0);
  // your own stock it holds comes back as treasury stock: listed, but worth nothing as an asset
  game.stock.holders[r.id] = 30000;
  const s2 = takeoverSummary(game, r.id);
  assert.ok(s2.holdings.some(h => h.owner === 0 && h.shares === 30000));
  assert.equal(s2.holdingsValue, s.holdingsValue, 'its value is not counted');
  void B;
});

// ---------- operating a railroad you control (as in the original), as well as taking it over ----------
import { operate, operateLimits } from '../src/operate.js';
import { controlledBy } from '../src/stocks.js';

function controlled() {
  const ctx = contest();
  const { game, r } = ctx;
  r.stock.holders = { 0: 60000 };
  assert.ok(controlledBy(game, r.id));
  return ctx;
}

test('a railroad you control builds only on your orders, never borrows and never upgrades on its own', () => {
  const { game, r } = controlled();
  r.cash = 5e6;
  const stations = game.stations.filter(s => s.owner === r.id).length, bonds = r.bonds;
  const track = game.world.trackOwner.filter(o => o === r.id).length;
  advance(game, 360 * 2);
  assert.equal(game.stations.filter(s => s.owner === r.id).length, stations);
  assert.equal(game.world.trackOwner.filter(o => o === r.id).length, track);
  assert.equal(r.bonds, bonds);
  assert.ok(game.stations.filter(s => s.owner === r.id).every(s => s.type === 'depot'));
  r.cash = -100000; advance(game, 31);
  assert.equal(r.bonds, bonds, 'no new bonds even when short');
});

test('a railroad you control never starts a rate war with you, nor you with it', () => {
  const { game, r, B, R } = controlled();
  assert.equal(layTrack(game, findBuildPath(game.world, R, B, r.id), r.id).ok, false, 'it cannot build into your station');
  const yours = layTrack(game, findBuildPath(game.world, B, R), 0);
  assert.equal(yours.ok, false, 'nor you into its');
  assert.match(yours.error, /control/i);
  assert.equal(game.rateWars.length, 0);
});

test('gaining control of a railroad ends its rate wars with you', () => {
  const ctx = contest();
  const { game, r } = ctx;
  challenge(ctx);
  assert.equal(game.rateWars.length, 1);
  r.stock.holders = { 0: 60000 };
  advance(game, 31);
  assert.equal(game.rateWars.length, 0);
});

test('losing control makes it a competitor again: it expands on its own', () => {
  const { game, r } = controlled();
  r.cash = 2e7;
  r.stock.holders = { 0: 40000 };
  advance(game, 360 * 2);
  assert.ok(game.stations.filter(s => s.owner === r.id).length > 1 || game.rateWars.length > 0);
});

test('Operate Railroad: move $100,000 between its treasury and yours, $250,000 when the giver is rich', () => {
  const { game, r } = controlled();
  game.cash = 900000; r.cash = 600000;
  assert.deepEqual(operateLimits(game, r.id), { take: [100000], give: [100000] });
  assert.ok(operate(game, r.id, { take: 100000 }).ok);
  assert.deepEqual([game.cash, r.cash], [1000000, 500000]);
  assert.deepEqual(operateLimits(game, r.id), { take: [100000], give: [100000, 250000] });
  assert.ok(operate(game, r.id, { give: 250000 }).ok);
  assert.deepEqual([game.cash, r.cash], [750000, 750000]);
  assert.equal(operate(game, r.id, { take: 250000 }).ok, false, 'not that much from a modest treasury');
  r.cash = 50000;
  assert.equal(operate(game, r.id, { take: 100000 }).ok, false, 'not more than it has');
});

test('Operate Railroad: buy back one of its bonds; it can no longer issue new ones', () => {
  const { game, r } = controlled();
  r.cash = 700000; r.bonds = 500000;
  assert.ok(operate(game, r.id, { buyBack: true }).ok);
  assert.deepEqual([r.cash, r.bonds], [200000, 0]);
  assert.equal(operate(game, r.id, { buyBack: true }).ok, false, 'no bonds left');
});

test('Operate Railroad: order it to build from one of its towns to another town', () => {
  const w = flatWorld(70, 30);
  addCity(w, { name: 'Ash', x: 10, y: 10, size: 9 });
  addCity(w, { name: 'Birch', x: 28, y: 12, size: 2 });
  addCity(w, { name: 'Cedar', x: 40, y: 24, size: 2 });
  const game = createGame({ world: w });
  const r = addRival(game);
  r.cash = 3e6;
  placeStation(game, 10, 10, r.id);
  placeStation(game, 40, 24); // yours, in Cedar
  r.stock.holders = { 0: 60000 };
  const [ash, birch, cedar] = game.world.cities;
  const ok = operate(game, r.id, { build: { from: ash.id, to: birch.id } });
  assert.ok(ok.ok, ok.error);
  const s = game.stations.find(x => x.owner === r.id && servesTown(game, x, birch.id));
  assert.ok(s, 'it now serves Birch');
  assert.ok(findTrainPath(game.world, game.stations[0], s, r.id), 'connected to its network');
  assert.ok(game.news.some(n => /reaches Birch/.test(n.headline)));
  const no = operate(game, r.id, { build: { from: birch.id, to: cedar.id } });
  assert.equal(no.ok, false, 'not into a town of yours');
  assert.match(no.error, /yours/i);
});

test('Operate Railroad: it builds from a town it won in a rate war too, as its From list offers', () => {
  const w = flatWorld(70, 30);
  addCity(w, { name: 'Ash', x: 10, y: 10, size: 9 });
  addCity(w, { name: 'Birch', x: 28, y: 12, size: 2 });
  const game = createGame({ world: w });
  const r = addRival(game);
  r.cash = 3e6;
  placeStation(game, 10, 10, r.id);
  // (a station won in a rate war: the winner's, but marked as not part of its own planning)
  game.stations.at(-1).linked = false;
  r.stock.holders = { 0: 60000 };
  const [ash, birch] = game.world.cities;
  const res = operate(game, r.id, { build: { from: ash.id, to: birch.id } });
  assert.ok(res.ok, res.error);
  assert.ok(game.stations.some(x => x.owner === r.id && servesTown(game, x, birch.id)), 'it now serves Birch');
});

// ---------- rivals' earnings follow their track; they link their stations when it pays ----------
import { DIRS, opposite } from '../src/dirs.js';

// Ash and Birch, 24 squares apart; a rival serving both, by a direct line or a long detour south.
function twoTowns(route = 'direct') {
  const w = flatWorld(60, 40);
  addCity(w, { name: 'Ash', x: 10, y: 10, size: 9 }); // busy towns: a link between them can pay
  addCity(w, { name: 'Birch', x: 34, y: 10, size: 9 });
  const game = createGame({ world: w });
  const r = addRival(game);
  r.cash = 1e6;
  placeStation(game, 10, 10, r.id);
  const lay = (a, b) => assert.ok(layTrack(game, findBuildPath(game.world, a, b, r.id), r.id).ok);
  if (route === 'direct') lay({ x: 10, y: 10 }, { x: 34, y: 10 });
  else { lay({ x: 10, y: 10 }, { x: 22, y: 34 }); lay({ x: 22, y: 34 }, { x: 34, y: 10 }); }
  assert.ok(placeStation(game, 34, 10, r.id).ok);
  const [A, B] = game.stations;
  return { game, r, A, B };
}
const monthRevenue = game => { const r = game.rivals[0]; const before = r.revenueYear; advance(game, 30); return r.revenueYear - before; };
const pathLength = (game, a, b, owner) => findTrainPath(game.world, a, b, owner)?.length ?? Infinity;

test("a rival earns between stations its track connects, and less over a long detour", () => {
  const direct = twoTowns('direct'), detour = twoTowns('detour');
  direct.r.cash = detour.r.cash = 0; // no building meanwhile
  advance(direct.game, 5); advance(detour.game, 5);
  const viaDirect = monthRevenue(direct.game), viaDetour = monthRevenue(detour.game);
  assert.ok(viaDirect > 0);
  assert.ok(viaDetour < viaDirect * 0.85, `detour ${Math.round(viaDetour)} vs direct ${Math.round(viaDirect)}`);
});

test('a rival earns nothing between stations its track no longer connects', () => {
  const { game, r } = twoTowns('direct');
  r.cash = 0;
  const { world } = game, i = tileIndex(world, 22, 10); // cut the line in the middle
  for (let d = 0; d < 8; d++) if (world.track[i] & (1 << d)) world.track[tileIndex(world, 22 + DIRS[d][0], 10 + DIRS[d][1])] &= ~(1 << opposite(d));
  world.track[i] = 0; game.trackVersion++;
  advance(game, 5);
  assert.equal(monthRevenue(game), 0);
});

test('a rival links two of its stations when the detour between them costs it more than a link', () => {
  const { game, r, A, B } = twoTowns('detour');
  r.cash = 5e6;
  const before = pathLength(game, A, B, r.id);
  advance(game, 30 * 6);
  const after = pathLength(game, A, B, r.id);
  assert.ok(after < before * 0.7, `linked: ${before} → ${after} squares`);
  assert.ok(after < 30);
});

test('a rival builds no pointless links', () => {
  const { game, r } = twoTowns('direct');
  r.cash = 5e6;
  const track = game.world.trackOwner.filter(o => o === r.id).length;
  advance(game, 30 * 12);
  assert.equal(game.world.trackOwner.filter(o => o === r.id).length, track);
});

test('Operate Railroad: an order between two of its own towns links them; not where they are linked well already', () => {
  const { game, r, A, B } = twoTowns('detour');
  r.cash = 5e6;
  r.stock.holders = { 0: 60000 };
  const [ash, birch] = game.world.cities;
  const before = pathLength(game, A, B, r.id);
  const res = operate(game, r.id, { build: { from: ash.id, to: birch.id } });
  assert.ok(res.ok, res.error);
  assert.ok(pathLength(game, A, B, r.id) < before * 0.7, 'linked');
  const again = operate(game, r.id, { build: { from: ash.id, to: birch.id } });
  assert.equal(again.ok, false);
  assert.match(again.error, /linked/i);
});

test('a rival connects a station it won in a rate war to the rest of its network', () => {
  const { game, r, A } = twoTowns('direct');
  // a station of its own in a third town, with no track to the rest (as a won rate war leaves it)
  addCity(game.world, { name: 'Cedar', x: 14, y: 22, size: 6 });
  game.world.cities.at(-1).id = game.world.cities.length - 1;
  const C = placeStation(game, 14, 22); // yours, then lost to it (what a won rate war does)
  assert.ok(C.ok, C.error);
  C.station.owner = r.id;
  game.world.trackOwner[tileIndex(game.world, 14, 22)] = r.id;
  game.trackVersion++;
  assert.equal(pathLength(game, A, C.station, r.id), Infinity);
  r.cash = 5e6;
  advance(game, 30 * 6);
  const others = game.stations.filter(s => s.owner === r.id && s !== C.station);
  assert.ok(others.some(s => pathLength(game, s, C.station, r.id) < Infinity), 'connected to its network');
  void A;
});

// ---------- after a rate war, the loser waits 18 months before trying again there ----------
test('the losing challenger may not start a new rate war over that station for 18 months', () => {
  const ctx = contest();
  const { game, r, B, R } = ctx;
  challenge(ctx);
  for (let m = 0; m < 13; m++) { B.traffic += 20; advance(game, 30); } // you defend it
  assert.equal(game.rateWars.length, 0);
  assert.equal(B.owner, 0, 'you won');
  const again = layTrack(game, findBuildPath(game.world, R, B, r.id), r.id);
  assert.equal(again.ok, false);
  assert.match(again.error, /rate war/i);
  advance(game, 30 * 17);
  assert.equal(layTrack(game, findBuildPath(game.world, R, B, r.id), r.id).ok, true, 'after 18 months it may try again');
  assert.equal(game.rateWars.length, 1);
});

test('you too wait 18 months after losing; and the rivals respect it on their own', () => {
  const { game, A, R, r } = yourChallenge();
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.notEqual(R.owner, 0, 'you lost');
  const b2 = game.stations.find(s => s.owner === 0 && s.id !== A.id);
  const again = layTrack(game, findBuildPath(game.world, b2, R), 0);
  assert.equal(again.ok, false);
  assert.match(again.error, /18 months|try again/i);
  void r;
});

test('a ban covers only that station and that railroad', () => {
  const ctx = contest();
  const { game, r, B, R } = ctx;
  challenge(ctx);
  for (let m = 0; m < 13; m++) { B.traffic += 20; advance(game, 30); }
  const r2 = addRival(game); r2.cash = 5e6;
  placeStation(game, 28, 20, r2.id);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 28, y: 20 }, B, r2.id), r2.id).ok, 'another railroad may challenge it');
  void R; void r;
});

test("your first train into a town a competitor already serves is no 'first train' news", () => {
  const { game, r, A, B } = contest();
  const r2 = addRival(game);
  const theirs = placeStation(game, 31, 12, r2.id);
  assert.ok(theirs.ok && theirs.station.cities.length, 'a competitor already serves Bone, from just outside B’s area');
  buyTrain(game, availableLocos(game)[0].id, ['mail'], [A.id, B.id]);
  advance(game, 120);
  assert.ok(B.visited, 'your train got there');
  const firsts = game.news.filter(n => n.kind === 'first').map(n => n.headline);
  assert.ok(!firsts.includes(`First train arrives in ${B.name}!`), `but Bone had trains already: ${firsts}`);
  assert.ok(firsts.includes(`First train arrives in ${A.name}!`), 'where no one else calls, it is news');
  assert.ok(r);
});

test('no one lays track from a station that is not theirs, not even one they are fighting a rate war over', () => {
  const ctx = contest();
  const { game, r, B } = ctx;
  assert.ok(challenge(ctx).ok);
  const away = findBuildPath(game.world, B, { x: 28, y: 20 }, r.id);
  const tried = layTrack(game, away, r.id);
  assert.equal(tried.ok, false, 'the rival cannot build on from your station');
  // nor you from theirs
  const R = game.stations.find(s => s.owner === r.id);
  assert.equal(layTrack(game, findBuildPath(game.world, R, { x: 46, y: 20 }), 0).ok, false);
});

// ---------- clearing up after a lost rate war ----------
const ownedTiles = (game, owner) => [...game.world.trackOwner.keys()].filter(i => game.world.trackOwner[i] === owner && game.world.track[i] && game.world.stationAt[i] < 0).sort((a, b) => a - b);

test('the loser of a rate war keeps no track that only led to the disputed station: no spurs, no stubs', () => {
  const ctx = contest();
  const { game, r, B, R } = ctx;
  // the rival's own line: R south to a second station
  assert.ok(layTrack(game, findBuildPath(game.world, R, { x: 46, y: 20 }, r.id), r.id).ok);
  assert.ok(placeStation(game, 46, 20, r.id).ok);
  const before = ownedTiles(game, r.id);
  // a branch off its line towards B, and from the branch a second link into B from another side
  const branch = findBuildPath(game.world, { x: 46, y: 15 }, B, r.id);
  assert.ok(layTrack(game, branch, r.id).ok, 'the branch into B: a rate war');
  let second = null;
  for (const k of [4, 5, 6, 3, 7, 8]) {
    const [mx, my] = branch.tiles.at(-1 - k);
    const p = findBuildPath(game.world, { x: mx, y: my }, B, r.id);
    if (p && layTrack(game, p, r.id).ok) { second = p; break; }
  }
  assert.ok(second, 'a second link, forking off the branch a few squares before B');
  assert.equal(game.rateWars.length, 1);
  const war = game.rateWars[0];
  war.score = [0, 1e6]; war.months = 11; // and it loses
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  assert.equal(game.rateWars.length, 0);
  assert.deepEqual(ownedTiles(game, r.id), before, 'exactly its own line is left');
});

test('…and track of the loser cut off from all its stations goes too', () => {
  const ctx = contest();
  const { game, r, B } = ctx;
  assert.ok(challenge(ctx).ok);
  // a stub the rival laid off its line into B, ending in open country
  const line = game.world.trackOwner.reduce((a, o, i) => (o === r.id && game.world.stationAt[i] < 0 ? [...a, i] : a), []);
  const i0 = line[Math.floor(line.length / 2)];
  const [fx, fy] = tileXY(game.world, i0), from = { x: fx, y: fy };
  layTrack(game, findBuildPath(game.world, from, { x: from.x, y: from.y + 6 }, r.id), r.id);
  const war = game.rateWars[0];
  war.score = [0, 1e6]; war.months = 11;
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  const R = game.stations.find(s => s.owner === r.id);
  // all the rival's remaining track is reachable from one of its stations
  const w = game.world, seen = new Set([tileIndexOf(w, R)]), todo = [tileIndexOf(w, R)];
  while (todo.length) {
    const i = todo.pop();
    for (let d = 0; d < 8; d++) if (w.track[i] & (1 << d)) {
      const D = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]][d];
      const j = i + tileIndex(w, D[0], D[1]);
      if (!seen.has(j) && w.trackOwner[j] === r.id) { seen.add(j); todo.push(j); }
    }
  }
  assert.deepEqual(ownedTiles(game, r.id).filter(i => !seen.has(i)), [], 'no orphaned track');
});

// A station that changes hands has had its first train long ago: no "First train arrives" news for it.
const firstTrainNews = (game, s) => game.news.filter(n => n.kind === 'first' && n.headline.includes(s.name));
const runTrain = (game, from, to) => {
  assert.ok(buyTrain(game, availableLocos(game)[0].id, ['passengers', 'mail'], [from.id, to.id]).ok);
  advance(game, 120);
};

test('a station you take over with its railroad brings no first-train news', () => {
  const { game, r, B, R } = contest();
  r.stock.holders = { 0: 60000 };
  assert.ok(takeOver(game, r.id).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, B, R)).ok);
  runTrain(game, B, R);
  assert.ok(R.visited, 'the train got there');
  assert.equal(firstTrainNews(game, R).length, 0);
});

test('a station won in a rate war brings no first-train news', () => {
  const { game, R, S } = inheritedWar();
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(S.owner, 0);
  game.news.length = 0;
  runTrain(game, R, S);
  assert.ok(S.visited, 'the train got there');
  assert.equal(firstTrainNews(game, S).length, 0);
});

// ---------- the books after rate wars and takeovers ----------
const assetsOf = (game, owner = 0) => bookValue(game, owner) - (owner === 0 ? game.cash - game.bonds : game.rivals[owner - 1].cash - game.rivals[owner - 1].bonds) -
  holdingsValue(game, owner);

test('a station and line lost in a rate war are written off', () => {
  const ctx = contest();
  const { game, A, B, R } = ctx;
  const loco = availableLocos(game)[0];
  buyTrain(game, loco.id, ['passengers'], [A.id, B.id]);
  challenge(ctx);
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.notEqual(B.owner, 0, 'you lost B');
  assert.equal(assetsOf(game), STATION_TYPES.depot.cost + loco.price + CAR_PRICE, 'what is left: A (its engine shop came free) and the train');
});

test('a station won in a rate war comes onto your books at what it cost', () => {
  const { game, S } = inheritedWar();
  const before = assetsOf(game);
  const R = game.stations[2];
  R.type = 'terminal'; R.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(S.owner, 0);
  assert.equal(assetsOf(game), before + STATION_TYPES.depot.cost);
});

test('taking over a railroad brings its stations and track onto your books', () => {
  const { game, r } = contest();
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 46, y: 10 }, { x: 50, y: 18 }, r.id), r.id).ok);
  const yours = assetsOf(game), theirs = assetsOf(game, r.id);
  assert.ok(theirs > STATION_TYPES.depot.cost, 'a station and some track');
  r.stock.holders = { 0: 60000 };
  assert.ok(takeOver(game, r.id).ok);
  assert.equal(assetsOf(game), yours + theirs);
});

test("your train calling at a competitor's station in a rate war you started brings no first-train news", () => {
  const { game, B, R } = yourChallenge();
  assert.equal(game.rateWars.length, 1, 'the war is on');
  runTrain(game, B, R);
  assert.equal(game.rateWars.length, 1, 'still on');
  assert.notEqual(R.owner, 0, 'and it is still theirs');
  assert.ok(R.visited, 'the train got there');
  assert.equal(firstTrainNews(game, R).length, 0, 'their station has had trains long before yours');
});

// ---------- a competitor's track may not be crossed: not straight, and not diagonally either ----------
import { layStep } from '../src/game.js';

// A diagonal line from (10,10) to (20,20), and another railroad's spur from (30,8) to (16,15), just beside it.
function diagonal(lineOwner, spurOwner) {
  const game = createGame({ world: flatWorld(40, 30) });
  const r = addRival(game);
  const id = o => (o === 'rival' ? r.id : 0);
  assert.ok(placeStation(game, 10, 10, id(lineOwner)).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 20, y: 20 }, id(lineOwner)), id(lineOwner)).ok);
  for (let k = 11; k < 20; k++) assert.equal(game.world.trackOwner[k * 40 + k], id(lineOwner), 'a straight diagonal line');
  // the spur: from the other railroad's first station at (30,8), or for the same railroad from its line
  if (lineOwner === spurOwner) assert.ok(layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 8 }, id(spurOwner)), id(spurOwner)).ok);
  else assert.ok(placeStation(game, 30, 8, id(spurOwner)).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 30, y: 8 }, { x: 16, y: 15 }, id(spurOwner)), id(spurOwner)).ok);
  return { game, r };
}
const SW = DIRS.findIndex(([dx, dy]) => dx === -1 && dy === 1);
// Does a route step diagonally across another railroad's diagonal track (an X between four squares)?
const crossesDiagonally = (world, path, owner) => path.dirs.some((d, k) => {
  if (!(d % 2)) return false;
  const [x, y] = path.tiles[k], [dx, dy] = DIRS[d];
  const a = world.trackOwner[tileIndex(world, x + dx, y)], b = world.trackOwner[tileIndex(world, x, y + dy)];
  return a !== NO_OWNER && a === b && a !== owner;
});

test("you cannot step diagonally across a competitor's diagonal track", () => {
  const { game } = diagonal('rival', 'you');
  const r = layStep(game, { x: 16, y: 15 }, SW);
  assert.equal(r.ok, false);
  assert.match(r.error, /cannot cross a competitor/);
});

test("a suggested route goes round a competitor's diagonal line, not through it", () => {
  const { game } = diagonal('rival', 'you');
  const path = findBuildPath(game.world, { x: 30, y: 8 }, { x: 12, y: 18 });
  assert.ok(path, 'there is a way round');
  assert.equal(crossesDiagonally(game.world, path, 0), false);
});

test('nor may the rivals cross yours diagonally', () => {
  const { game, r } = diagonal('you', 'rival');
  const path = findBuildPath(game.world, { x: 30, y: 8 }, { x: 12, y: 18 }, r.id);
  assert.ok(path, 'there is a way round');
  assert.equal(crossesDiagonally(game.world, path, r.id), false);
});

test('your own diagonal track you may still cross', () => {
  const { game } = diagonal('you', 'you');
  assert.ok(layStep(game, { x: 16, y: 15 }, SW).ok);
});

// ---------- Operate: where it can be ordered to build ----------
import { operateTargets } from '../src/operate.js';
import { milesBetween } from '../src/miles.js';
import { tileIndex, tileIndexOf, tileXY } from '../src/grid.js';

test('Operate offers the nearest towns, and the bigger towns and cities further off: Barcelona from Madrid', () => {
  const game = createGame({ map: 'eu' });
  const r = addRival(game);
  const madrid = game.world.cities.find(c => c.name === 'Madrid');
  assert.ok(placeStation(game, madrid.x, madrid.y, r.id).ok || placeStation(game, madrid.x + 1, madrid.y, r.id).ok);
  const { near, far } = operateTargets(game, r.id, madrid.id);
  assert.equal(near.length, 14, 'the nearest fourteen');
  const names = far.map(t => t.city.name), all = [...near, ...far].map(t => t.city.name);
  assert.ok(names.includes('Barcelona'), `Barcelona among the further ones: ${names}`);
  for (const n of ['Valencia', 'Seville', 'Lisbon']) assert.ok(all.includes(n), `${n} offered: ${all}`);
  assert.ok(far.every(t => t.city.size >= 2), 'further off: towns and cities only');
  assert.ok(far.every(t => !near.some(n => n.city === t.city)), 'none twice');
  assert.ok(far.every(t => t.miles <= 380), 'within about 600 km');
});

test('distances in real miles, by the map’s own scale', () => {
  const game = createGame({ map: 'eu' });
  const city = n => game.world.cities.find(c => c.name === n);
  const m = milesBetween(game.world, city('Madrid'), city('Barcelona'));
  // (miles on the map: Europe is drawn with one east–west scale, set at 50° north, so in Spain a little short)
  assert.ok(m > 255 && m < 330, `Madrid–Barcelona ${m} miles (about 315 as the crow flies)`);
  const gb = createGame({ map: 'gb' }), g = n => gb.world.cities.find(c => c.name === n);
  const l = milesBetween(gb.world, g('London'), g('Birmingham'));
  assert.ok(l > 90 && l < 115, `London–Birmingham ${l} miles (about 100)`);
});

test('Operate does not offer your own towns: it may never build into them', () => {
  const game = createGame({ map: 'eu' });
  const r = addRival(game);
  const city = n => game.world.cities.find(c => c.name === n);
  assert.ok(placeStation(game, city('Madrid').x, city('Madrid').y, r.id).ok);
  const yours = city('Valladolid');
  assert.ok(placeStation(game, yours.x, yours.y).ok, 'your station in Valladolid');
  const { near, far } = operateTargets(game, r.id, city('Madrid').id);
  assert.ok(![...near, ...far].some(t => t.city === yours), 'Valladolid is not offered');
  assert.equal(near.length, 14, 'still fourteen nearby');
});
