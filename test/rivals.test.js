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
const game = createGame({ seed: 'rivalry', w: 110, h: 72 });
advance(game, 360 * 5);

test('rivals appear over the first years, each starting in a town', () => {
  assert.ok(game.rivals.length >= 2, `${game.rivals.length} rivals`);
  for (const rival of game.rivals) {
    const own = game.stations.filter(station => station.owner === rival.id);
    assert.ok(own.length >= 1, `${rival.name} has a station`);
  }
  assert.ok(game.news.some(item => item.headline.includes(game.rivals[0].name)), 'announced');
});

test('rivals expand along their own track', () => {
  const rival = game.rivals[0];
  const own = game.stations.filter(station => station.owner === rival.id);
  assert.ok(own.length >= 3, `${rival.name} has ${own.length} stations`);
  assert.ok(game.world.trackOwner.some(owner => owner === rival.id), 'owns track');
  game.world.track.forEach((bits, i) => { if (bits) assert.notEqual(game.world.trackOwner[i], NO_OWNER, 'every rail has an owner'); });
});

test('rivals earn money from their network, which shows in their share price', () => {
  const rival = game.rivals[0];
  assert.ok(rival.stock.months.length === 12);
  assert.ok(rival.stock.months.reduce((a, b) => a + b, 0) > 0, 'profitable');
  assert.ok(rival.stock.price > 5, `price ${rival.stock.price.toFixed(2)}`);
});

// Your line from home (10,10) to bone (28,10), in the town of Bone; a rival with its own station, theirs, further east.
function contest() {
  const world = flatWorld(60, 24);
  addCity(world, { name: 'Bone', x: 30, y: 10, size: 2 });
  const game = createGame({ world });
  const rival = addRival(game);
  rival.cash = 5e6;
  placeStation(game, 10, 10);
  layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 28, y: 10 }));
  placeStation(game, 28, 10);
  placeStation(game, 46, 10, rival.id);
  const [home, bone, theirs] = game.stations;
  return { game, rival, home, bone, theirs };
}
const at = (game, x, y) => tileIndex(game.world, x, y);
// the rival lays its line from theirs into your station bone
const challenge = ({ game, rival, theirs, bone }) => layTrack(game, findBuildPath(game.world, theirs, bone, rival.id), rival.id);

test("no one may open a depot inside the area a competitor's station covers", () => {
  const { game, bone } = contest();
  const r2 = addRival(game); // a newcomer, free to found its first station anywhere
  bone.type = 'terminal'; bone.radius = 4;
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
  const { game, rival, bone, theirs } = contest();
  assert.ok(challenge({ game, rival, theirs, bone }).ok);
  assert.equal(game.rateWars.length, 1);
  assert.deepEqual(game.rateWars[0].stations, [theirs.id, bone.id], 'challenger first, then the contested station');
  assert.deepEqual(game.rateWars[0].owners, [rival.id, 0]);
  assert.equal(game.world.trackOwner[at(game, 28, 10)], 0, 'the station is still yours meanwhile');
  assert.equal(game.world.trackOwner[at(game, 29, 10)], rival.id);
  assert.ok(game.news.some(item => /rate war/i.test(item.headline)));
});

test("track may end in a competitor's station, but not on its plain track", () => {
  const { game, rival, theirs } = contest();
  assert.equal(findBuildPath(game.world, theirs, { x: 20, y: 10 }, rival.id), null);
});

test('the challenger may link to the disputed station from another side too: still the one rate war', () => {
  const ctx = contest();
  const { game, rival, bone } = ctx;
  assert.ok(challenge(ctx).ok);
  // a second line of the rival's: a branch running south from theirs, then west and up into bone from the south
  const theirs = game.stations.find(station => station.owner === rival.id);
  assert.ok(layTrack(game, findBuildPath(game.world, theirs, { x: 40, y: 20 }, rival.id), rival.id).ok);
  const second = layTrack(game, findBuildPath(game.world, { x: 40, y: 20 }, bone, rival.id), rival.id);
  assert.ok(second.ok, second.error);
  assert.equal(game.rateWars.length, 1, 'no second war');
  // and if it loses, both its lines into the station are torn up
  const war = game.rateWars[0];
  const lines = () => [...Array(8).keys()].filter(dir => game.world.track[at(game, bone.x, bone.y)] & (1 << dir)).length;
  assert.equal(lines(), 3, 'your line and its two');
  war.score = [0, 1e6]; war.months = 11; // a year in, and you have done far better
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  assert.equal(game.rateWars.length, 0, 'the war is over');
  assert.equal(bone.owner, 0, 'you held it');
  assert.equal(lines(), 1, 'both its lines are gone');
});

test('one rate war at a time per station', () => {
  const { game, rival, bone, theirs } = contest();
  challenge({ game, rival, theirs, bone });
  const r2 = addRival(game); r2.cash = 5e6;
  placeStation(game, 28, 20, r2.id);
  const again = layTrack(game, findBuildPath(game.world, { x: 28, y: 20 }, bone, r2.id), r2.id);
  assert.equal(again.ok, false);
  assert.match(again.error, /rate war/i);
});

test("the challenger wins: the station is theirs and the defender's line into it is torn up, to the next station", () => {
  const ctx = contest();
  const { game, rival, home, bone, theirs } = ctx;
  const train = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [home.id, bone.id]).train;
  challenge(ctx);
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(game.rateWars.length, 0, 'over');
  assert.equal(bone.owner, rival.id);
  for (let x = 11; x <= 27; x++) {
    assert.equal(game.world.track[at(game, x, 10)], 0, `no rails at ${x}`);
    assert.equal(game.world.trackOwner[at(game, x, 10)], NO_OWNER);
  }
  assert.equal(game.world.track[at(game, 10, 10)] & (1 << 2), 0, 'A no longer leads east');
  assert.equal(game.world.track[at(game, 28, 10)], 1 << 2, "B is joined to the winner's line only");
  assert.equal(game.world.trackOwner[at(game, 35, 10)], rival.id, "the winner's line stays");
  assert.ok(!routeOf(train).includes(bone.id), 'your train no longer calls there');
  assert.ok(game.news.some(item => /wins the rate war/i.test(item.headline)));
});

test("the defender wins: the challenger's line into the station is torn up and the station stays put", () => {
  const ctx = contest();
  const { game, rival, bone, theirs } = ctx;
  challenge(ctx);
  for (let month = 0; month < 13; month++) { bone.traffic += 20; advance(game, 30); } // a busy station
  assert.equal(game.rateWars.length, 0, 'over');
  assert.equal(bone.owner, 0);
  assert.equal(theirs.owner, rival.id, 'the challenger keeps its own station');
  // (meanwhile the rival may have branched off its own line elsewhere: the tear-up stops at such a junction)
  for (const x of [29, 30]) assert.equal(game.world.track[at(game, x, 10)], 0, `no rails at ${x}`);
  assert.equal(game.world.track[at(game, 28, 10)], 1 << 6, 'B is joined to your line only');
});

test('tearing up stops at a junction, so lines running elsewhere survive', () => {
  const ctx = contest();
  const { game, rival, home, bone } = ctx;
  // a branch from the middle of your line from home to bone, up to branchEnd
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 18, y: 10 }, { x: 24, y: 3 })).ok);
  const branchEnd = placeStation(game, 24, 3).station;
  challenge(ctx);
  ctx.theirs.type = 'terminal'; ctx.theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(bone.owner, rival.id);
  assert.notEqual(game.world.track[at(game, 14, 10)], 0, 'A to the junction remains');
  assert.equal(game.world.track[at(game, 22, 10)], 0, 'beyond the junction towards B is gone');
  assert.ok(findTrainPath(game.world, home, branchEnd, 0), 'A still reaches C');
});

test('rival railroads challenge your stations by building into them', () => {
  const { game, rival } = contest();
  game.world.cities[0].size = 4;
  rival.cash = 2e7;
  advance(game, 360 * 6);
  assert.ok(game.news.some(item => /rate war/i.test(item.headline)), 'a rate war was started');
  for (const station of game.stations) for (const other of game.stations)
    if (station.owner !== other.owner && station.id < other.id) assert.ok(Math.max(Math.abs(station.x - other.x), Math.abs(station.y - other.y)) > 2, `${station.name} and ${other.name} too close`);
});

test('rival railroads buy into an undervalued railroad, yours included', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const rival = addRival(game);
  rival.cash = 5e6;
  game.cash = 5e7; // your railroad is worth far more than its stock costs
  advance(game, 30 * 24);
  assert.ok((game.stock.holders[rival.id] ?? 0) > 0, `${rival.name} bought in`);
});

test('a raided rival defends itself by buying its own stock', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const rival = addRival(game);
  rival.cash = 5e6;
  rival.stock.holders[0] = 40000; // you hold 40% of it
  advance(game, 31);
  assert.ok((rival.stock.holders[rival.id] ?? 0) > 0, 'treasury stock bought');
});

test('a raided rival with no public stock left defends itself with a tender for the raider’s shares', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const rival = addRival(game);
  rival.cash = 5e6;
  const r2 = addRival(game);
  rival.stock.holders = { 0: 45000, [rival.id]: 45000, [r2.id]: 10000 }; // you hold 45%; nothing left for the public
  const cash = game.cash;
  advance(game, 31);
  assert.equal(rival.stock.holders[0], undefined, 'your shares were bought by tender');
  assert.ok(game.cash > cash + 45000 * rival.stock.prev * 1.9, 'at twice the market price');
});

test('a rival wins control of a bargain railroad by tender when there is no public stock to buy', () => {
  const game = createGame({ world: flatWorld(40, 20) });
  const rival = addRival(game), r2 = addRival(game);
  rival.cash = 5e7; r2.cash = 2e7; // r2 is worth far more than its stock price says
  r2.stock.holders = { [rival.id]: 40000, [r2.id]: 60000 };
  rival.stock.holders = { [rival.id]: 50000 }; // it already holds all the treasury stock it wants of its own
  advance(game, 30 * 12);
  assert.ok((r2.stock.holders[rival.id] ?? 0) > 50000, `${rival.name} controls ${r2.name}`);
});

// You challenge the rival: your line from bone on into its station, theirs.
function yourChallenge() {
  const ctx = contest();
  const { game, bone, theirs } = ctx;
  assert.ok(layTrack(game, findBuildPath(game.world, bone, theirs)).ok);
  return ctx;
}

test('during your rate war your trains can call at the station you are fighting for', () => {
  const { game, home, theirs } = yourChallenge();
  assert.ok(callable(game, theirs, 0), 'R can be on your routes');
  const result = buyTrain(game, availableLocos(game)[0].id, ['passengers', 'mail'], [home.id, theirs.id]);
  assert.ok(result.ok, result.error);
  theirs.visited = false;
  advance(game, 120);
  assert.ok(theirs.visited, 'the train has arrived there');
  assert.ok(findTrainPath(game.world, home, theirs, 0, new Set([tileIndexOf(game.world, theirs)])), 'a path into R');
});

test("your trains' work at the contested station counts for you in the rate war", () => {
  const { game, home, theirs } = yourChallenge();
  const war = game.rateWars[0];
  const before = war.score[0];
  theirs.traffic = 40; // loads your trains handled there this month
  advance(game, 31);
  assert.ok(war.score[0] - before >= 20, `challenger scored ${war.score[0] - before}`);
  void home;
});

test('outside a rate war, and for the defender, a competitor station stays off your routes', () => {
  const { game, home, theirs } = contest();
  assert.equal(callable(game, theirs, 0), false);
  assert.equal(buyTrain(game, availableLocos(game)[0].id, ['mail'], [home.id, theirs.id]).ok, false);
});

test('losing your challenge drops the contested station from your trains', () => {
  const { game, home, theirs } = yourChallenge();
  const train = buyTrain(game, availableLocos(game)[0].id, ['passengers'], [home.id, theirs.id]).train;
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.notEqual(theirs.owner, 0);
  assert.ok(!routeOf(train).includes(theirs.id));
  assert.equal(callable(game, theirs, 0), false);
});

// The rival (its station: theirs) challenges a second rival's station, third; then you take the rival over.
function inheritedWar() {
  const ctx = contest();
  const { game, rival, theirs } = ctx;
  const r2 = addRival(game); r2.cash = 5e6;
  assert.ok(placeStation(game, 46, 20, r2.id).ok);
  const third = game.stations.at(-1);
  assert.ok(layTrack(game, findBuildPath(game.world, theirs, third, rival.id), rival.id).ok);
  assert.deepEqual(game.rateWars[0].owners, [rival.id, r2.id]);
  rival.stock.holders = { 0: 60000 };
  assert.ok(takeOver(game, rival.id).ok);
  return { ...ctx, r2, third };
}

test("taking over a railroad takes over its side in its rate wars", () => {
  const { game, r2 } = inheritedWar();
  assert.equal(game.rateWars.length, 1);
  assert.deepEqual(game.rateWars[0].owners, [0, r2.id], 'the war is yours now');
});

test("losing an inherited rate war tears up your (inherited) line into their station", () => {
  const { game, theirs, third } = inheritedWar();
  third.type = 'terminal'; third.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(game.rateWars.length, 0);
  assert.notEqual(third.owner, 0);
  for (let y = 11; y <= 19; y++) assert.equal(game.world.track[at(game, 46, y)], 0, `no rails at 46,${y}`);
  assert.equal(game.world.track[at(game, theirs.x, theirs.y)] & (1 << 4), 0, 'R no longer leads south');
});

test("winning an inherited rate war brings their station to you, not to the railroad you took over", () => {
  const { game, theirs, third } = inheritedWar();
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(game.rateWars.length, 0);
  assert.equal(third.owner, 0);
});

import { takeoverSummary } from '../src/takeover.js';

test('before a takeover you can see what it brings: cash, debts, stations, track and stock held', () => {
  const { game, rival, theirs, bone } = contest();
  assert.ok(layTrack(game, findBuildPath(game.world, theirs, { x: 40, y: 16 }, rival.id), rival.id).ok);
  rival.cash = 420000; rival.bonds = 500000;
  const r2 = addRival(game);
  r2.stock.holders[rival.id] = 20000; // it holds a fifth of another railroad
  const summary = takeoverSummary(game, rival.id);
  assert.equal(summary.name, rival.name);
  assert.equal(summary.cash, 420000);
  assert.equal(summary.bonds, 500000);
  assert.equal(summary.stations, 1);
  assert.equal(summary.track, game.world.trackOwner.filter(owner => owner === rival.id).length);
  assert.ok(summary.track > 5);
  assert.deepEqual(summary.holdings.map(holding => [holding.name, holding.shares]), [[r2.name, 20000]]);
  assert.ok(summary.holdingsValue > 0);
  // your own stock it holds comes back as treasury stock: listed, but worth nothing as an asset
  game.stock.holders[rival.id] = 30000;
  const s2 = takeoverSummary(game, rival.id);
  assert.ok(s2.holdings.some(holding => holding.owner === 0 && holding.shares === 30000));
  assert.equal(s2.holdingsValue, summary.holdingsValue, 'its value is not counted');
  void bone;
});

// ---------- operating a railroad you control (as in the original), as well as taking it over ----------
import { operate, operateLimits } from '../src/operate.js';
import { controlledBy } from '../src/stocks.js';

function controlled() {
  const ctx = contest();
  const { game, rival } = ctx;
  rival.stock.holders = { 0: 60000 };
  assert.ok(controlledBy(game, rival.id));
  return ctx;
}

test('a railroad you control builds only on your orders, never borrows and never upgrades on its own', () => {
  const { game, rival } = controlled();
  rival.cash = 5e6;
  const stations = game.stations.filter(station => station.owner === rival.id).length, bonds = rival.bonds;
  const track = game.world.trackOwner.filter(owner => owner === rival.id).length;
  advance(game, 360 * 2);
  assert.equal(game.stations.filter(station => station.owner === rival.id).length, stations);
  assert.equal(game.world.trackOwner.filter(owner => owner === rival.id).length, track);
  assert.equal(rival.bonds, bonds);
  assert.ok(game.stations.filter(station => station.owner === rival.id).every(station => station.type === 'depot'));
  rival.cash = -100000; advance(game, 31);
  assert.equal(rival.bonds, bonds, 'no new bonds even when short');
});

test('a railroad you control never starts a rate war with you, nor you with it', () => {
  const { game, rival, bone, theirs } = controlled();
  assert.equal(layTrack(game, findBuildPath(game.world, theirs, bone, rival.id), rival.id).ok, false, 'it cannot build into your station');
  const yours = layTrack(game, findBuildPath(game.world, bone, theirs), 0);
  assert.equal(yours.ok, false, 'nor you into its');
  assert.match(yours.error, /control/i);
  assert.equal(game.rateWars.length, 0);
});

test('gaining control of a railroad ends its rate wars with you', () => {
  const ctx = contest();
  const { game, rival } = ctx;
  challenge(ctx);
  assert.equal(game.rateWars.length, 1);
  rival.stock.holders = { 0: 60000 };
  advance(game, 31);
  assert.equal(game.rateWars.length, 0);
});

test('losing control makes it a competitor again: it expands on its own', () => {
  const { game, rival } = controlled();
  rival.cash = 2e7;
  rival.stock.holders = { 0: 40000 };
  advance(game, 360 * 2);
  assert.ok(game.stations.filter(station => station.owner === rival.id).length > 1 || game.rateWars.length > 0);
});

test('Operate Railroad: move $100,000 between its treasury and yours, $250,000 when the giver is rich', () => {
  const { game, rival } = controlled();
  game.cash = 900000; rival.cash = 600000;
  assert.deepEqual(operateLimits(game, rival.id), { take: [100000], give: [100000] });
  assert.ok(operate(game, rival.id, { take: 100000 }).ok);
  assert.deepEqual([game.cash, rival.cash], [1000000, 500000]);
  assert.deepEqual(operateLimits(game, rival.id), { take: [100000], give: [100000, 250000] });
  assert.ok(operate(game, rival.id, { give: 250000 }).ok);
  assert.deepEqual([game.cash, rival.cash], [750000, 750000]);
  assert.equal(operate(game, rival.id, { take: 250000 }).ok, false, 'not that much from a modest treasury');
  rival.cash = 50000;
  assert.equal(operate(game, rival.id, { take: 100000 }).ok, false, 'not more than it has');
});

test('Operate Railroad: buy back one of its bonds; it can no longer issue new ones', () => {
  const { game, rival } = controlled();
  rival.cash = 700000; rival.bonds = 500000;
  assert.ok(operate(game, rival.id, { buyBack: true }).ok);
  assert.deepEqual([rival.cash, rival.bonds], [200000, 0]);
  assert.equal(operate(game, rival.id, { buyBack: true }).ok, false, 'no bonds left');
});

test('Operate Railroad: order it to build from one of its towns to another town', () => {
  const world = flatWorld(70, 30);
  addCity(world, { name: 'Ash', x: 10, y: 10, size: 9 });
  addCity(world, { name: 'Birch', x: 28, y: 12, size: 2 });
  addCity(world, { name: 'Cedar', x: 40, y: 24, size: 2 });
  const game = createGame({ world });
  const rival = addRival(game);
  rival.cash = 3e6;
  placeStation(game, 10, 10, rival.id);
  placeStation(game, 40, 24); // yours, in Cedar
  rival.stock.holders = { 0: 60000 };
  const [ash, birch, cedar] = game.world.cities;
  const ok = operate(game, rival.id, { build: { from: ash.id, to: birch.id } });
  assert.ok(ok.ok, ok.error);
  const station = game.stations.find(candidate => candidate.owner === rival.id && servesTown(game, candidate, birch.id));
  assert.ok(station, 'it now serves Birch');
  assert.ok(findTrainPath(game.world, game.stations[0], station, rival.id), 'connected to its network');
  assert.ok(game.news.some(item => /reaches Birch/.test(item.headline)));
  const no = operate(game, rival.id, { build: { from: birch.id, to: cedar.id } });
  assert.equal(no.ok, false, 'not into a town of yours');
  assert.match(no.error, /yours/i);
});

test('Operate Railroad: it builds from a town it won in a rate war too, as its From list offers', () => {
  const world = flatWorld(70, 30);
  addCity(world, { name: 'Ash', x: 10, y: 10, size: 9 });
  addCity(world, { name: 'Birch', x: 28, y: 12, size: 2 });
  const game = createGame({ world });
  const rival = addRival(game);
  rival.cash = 3e6;
  placeStation(game, 10, 10, rival.id);
  // (a station won in a rate war: the winner's, but marked as not part of its own planning)
  game.stations.at(-1).linked = false;
  rival.stock.holders = { 0: 60000 };
  const [ash, birch] = game.world.cities;
  const res = operate(game, rival.id, { build: { from: ash.id, to: birch.id } });
  assert.ok(res.ok, res.error);
  assert.ok(game.stations.some(candidate => candidate.owner === rival.id && servesTown(game, candidate, birch.id)), 'it now serves Birch');
});

// ---------- rivals' earnings follow their track; they link their stations when it pays ----------
import { DIRS, opposite } from '../src/dirs.js';

// Ash and Birch, 24 squares apart; a rival serving both, by a direct line or a long detour south.
function twoTowns(route = 'direct') {
  const world = flatWorld(60, 40);
  addCity(world, { name: 'Ash', x: 10, y: 10, size: 9 }); // busy towns: a link between them can pay
  addCity(world, { name: 'Birch', x: 34, y: 10, size: 9 });
  const game = createGame({ world });
  const rival = addRival(game);
  rival.cash = 1e6;
  placeStation(game, 10, 10, rival.id);
  const lay = (from, to) => assert.ok(layTrack(game, findBuildPath(game.world, from, to, rival.id), rival.id).ok);
  if (route === 'direct') lay({ x: 10, y: 10 }, { x: 34, y: 10 });
  else { lay({ x: 10, y: 10 }, { x: 22, y: 34 }); lay({ x: 22, y: 34 }, { x: 34, y: 10 }); }
  assert.ok(placeStation(game, 34, 10, rival.id).ok);
  const [ashStation, birchStation] = game.stations;
  return { game, rival, ashStation, birchStation };
}
const monthRevenue = game => { const rival = game.rivals[0]; const before = rival.revenueYear; advance(game, 30); return rival.revenueYear - before; };
const pathLength = (game, from, to, owner) => findTrainPath(game.world, from, to, owner)?.length ?? Infinity;

test("a rival earns between stations its track connects, and less over a long detour", () => {
  const direct = twoTowns('direct'), detour = twoTowns('detour');
  direct.rival.cash = detour.rival.cash = 0; // no building meanwhile
  advance(direct.game, 5); advance(detour.game, 5);
  const viaDirect = monthRevenue(direct.game), viaDetour = monthRevenue(detour.game);
  assert.ok(viaDirect > 0);
  assert.ok(viaDetour < viaDirect * 0.85, `detour ${Math.round(viaDetour)} vs direct ${Math.round(viaDirect)}`);
});

test('a rival earns nothing between stations its track no longer connects', () => {
  const { game, rival } = twoTowns('direct');
  rival.cash = 0;
  const { world } = game, i = tileIndex(world, 22, 10); // cut the line in the middle
  for (let dir = 0; dir < 8; dir++) if (world.track[i] & (1 << dir)) world.track[tileIndex(world, 22 + DIRS[dir][0], 10 + DIRS[dir][1])] &= ~(1 << opposite(dir));
  world.track[i] = 0; game.trackVersion++;
  advance(game, 5);
  assert.equal(monthRevenue(game), 0);
});

test('a rival links two of its stations when the detour between them costs it more than a link', () => {
  const { game, rival, ashStation, birchStation } = twoTowns('detour');
  rival.cash = 5e6;
  const before = pathLength(game, ashStation, birchStation, rival.id);
  advance(game, 30 * 6);
  const after = pathLength(game, ashStation, birchStation, rival.id);
  assert.ok(after < before * 0.7, `linked: ${before} → ${after} squares`);
  assert.ok(after < 30);
});

test('a rival builds no pointless links', () => {
  const { game, rival } = twoTowns('direct');
  rival.cash = 5e6;
  const track = game.world.trackOwner.filter(owner => owner === rival.id).length;
  advance(game, 30 * 12);
  assert.equal(game.world.trackOwner.filter(owner => owner === rival.id).length, track);
});

test('Operate Railroad: an order between two of its own towns links them; not where they are linked well already', () => {
  const { game, rival, ashStation, birchStation } = twoTowns('detour');
  rival.cash = 5e6;
  rival.stock.holders = { 0: 60000 };
  const [ash, birch] = game.world.cities;
  const before = pathLength(game, ashStation, birchStation, rival.id);
  const res = operate(game, rival.id, { build: { from: ash.id, to: birch.id } });
  assert.ok(res.ok, res.error);
  assert.ok(pathLength(game, ashStation, birchStation, rival.id) < before * 0.7, 'linked');
  const again = operate(game, rival.id, { build: { from: ash.id, to: birch.id } });
  assert.equal(again.ok, false);
  assert.match(again.error, /linked/i);
});

test('a rival connects a station it won in a rate war to the rest of its network', () => {
  const { game, rival, ashStation } = twoTowns('direct');
  // a station of its own in a third town, with no track to the rest (as a won rate war leaves it)
  addCity(game.world, { name: 'Cedar', x: 14, y: 22, size: 6 });
  game.world.cities.at(-1).id = game.world.cities.length - 1;
  const placed = placeStation(game, 14, 22); // yours, then lost to it (what a won rate war does)
  assert.ok(placed.ok, placed.error);
  placed.station.owner = rival.id;
  game.world.trackOwner[tileIndex(game.world, 14, 22)] = rival.id;
  game.trackVersion++;
  assert.equal(pathLength(game, ashStation, placed.station, rival.id), Infinity);
  rival.cash = 5e6;
  advance(game, 30 * 6);
  const others = game.stations.filter(station => station.owner === rival.id && station !== placed.station);
  assert.ok(others.some(station => pathLength(game, station, placed.station, rival.id) < Infinity), 'connected to its network');
  void ashStation;
});

// ---------- after a rate war, the loser waits 18 months before trying again there ----------
test('the losing challenger may not start a new rate war over that station for 18 months', () => {
  const ctx = contest();
  const { game, rival, bone, theirs } = ctx;
  challenge(ctx);
  for (let month = 0; month < 13; month++) { bone.traffic += 20; advance(game, 30); } // you defend it
  assert.equal(game.rateWars.length, 0);
  assert.equal(bone.owner, 0, 'you won');
  const again = layTrack(game, findBuildPath(game.world, theirs, bone, rival.id), rival.id);
  assert.equal(again.ok, false);
  assert.match(again.error, /rate war/i);
  advance(game, 30 * 17);
  assert.equal(layTrack(game, findBuildPath(game.world, theirs, bone, rival.id), rival.id).ok, true, 'after 18 months it may try again');
  assert.equal(game.rateWars.length, 1);
});

test('you too wait 18 months after losing; and the rivals respect it on their own', () => {
  const { game, home, theirs, rival } = yourChallenge();
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.notEqual(theirs.owner, 0, 'you lost');
  const b2 = game.stations.find(station => station.owner === 0 && station.id !== home.id);
  const again = layTrack(game, findBuildPath(game.world, b2, theirs), 0);
  assert.equal(again.ok, false);
  assert.match(again.error, /18 months|try again/i);
  void rival;
});

test('a ban covers only that station and that railroad', () => {
  const ctx = contest();
  const { game, rival, bone, theirs } = ctx;
  challenge(ctx);
  for (let month = 0; month < 13; month++) { bone.traffic += 20; advance(game, 30); }
  const r2 = addRival(game); r2.cash = 5e6;
  placeStation(game, 28, 20, r2.id);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 28, y: 20 }, bone, r2.id), r2.id).ok, 'another railroad may challenge it');
  void theirs; void rival;
});

test("your first train into a town a competitor already serves is no 'first train' news", () => {
  const { game, rival, home, bone } = contest();
  const r2 = addRival(game);
  const theirs = placeStation(game, 31, 12, r2.id);
  assert.ok(theirs.ok && theirs.station.cities.length, 'a competitor already serves Bone, from just outside B’s area');
  buyTrain(game, availableLocos(game)[0].id, ['mail'], [home.id, bone.id]);
  advance(game, 120);
  assert.ok(bone.visited, 'your train got there');
  const firsts = game.news.filter(item => item.kind === 'first').map(item => item.headline);
  assert.ok(!firsts.includes(`First train arrives in ${bone.name}!`), `but Bone had trains already: ${firsts}`);
  assert.ok(firsts.includes(`First train arrives in ${home.name}!`), 'where no one else calls, it is news');
  assert.ok(rival);
});

test('no one lays track from a station that is not theirs, not even one they are fighting a rate war over', () => {
  const ctx = contest();
  const { game, rival, bone } = ctx;
  assert.ok(challenge(ctx).ok);
  const away = findBuildPath(game.world, bone, { x: 28, y: 20 }, rival.id);
  const tried = layTrack(game, away, rival.id);
  assert.equal(tried.ok, false, 'the rival cannot build on from your station');
  // nor you from theirs
  const theirs = game.stations.find(station => station.owner === rival.id);
  assert.equal(layTrack(game, findBuildPath(game.world, theirs, { x: 46, y: 20 }), 0).ok, false);
});

// ---------- clearing up after a lost rate war ----------
const ownedTiles = (game, owner) => [...game.world.trackOwner.keys()].filter(i => game.world.trackOwner[i] === owner && game.world.track[i] && game.world.stationAt[i] < 0).sort((a, b) => a - b);

test('the loser of a rate war keeps no track that only led to the disputed station: no spurs, no stubs', () => {
  const ctx = contest();
  const { game, rival, bone, theirs } = ctx;
  // the rival's own line: theirs south to a second station
  assert.ok(layTrack(game, findBuildPath(game.world, theirs, { x: 46, y: 20 }, rival.id), rival.id).ok);
  assert.ok(placeStation(game, 46, 20, rival.id).ok);
  const before = ownedTiles(game, rival.id);
  // a branch off its line towards bone, and from the branch a second link into bone from another side
  const branch = findBuildPath(game.world, { x: 46, y: 15 }, bone, rival.id);
  assert.ok(layTrack(game, branch, rival.id).ok, 'the branch into B: a rate war');
  let second = null;
  for (const k of [4, 5, 6, 3, 7, 8]) {
    const [mx, my] = branch.tiles.at(-1 - k);
    const path = findBuildPath(game.world, { x: mx, y: my }, bone, rival.id);
    if (path && layTrack(game, path, rival.id).ok) { second = path; break; }
  }
  assert.ok(second, 'a second link, forking off the branch a few squares before B');
  assert.equal(game.rateWars.length, 1);
  const war = game.rateWars[0];
  war.score = [0, 1e6]; war.months = 11; // and it loses
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  assert.equal(game.rateWars.length, 0);
  assert.deepEqual(ownedTiles(game, rival.id), before, 'exactly its own line is left');
});

test('…and track of the loser cut off from all its stations goes too', () => {
  const ctx = contest();
  const { game, rival } = ctx;
  assert.ok(challenge(ctx).ok);
  // a stub the rival laid off its line into bone, ending in open country
  const line = game.world.trackOwner.reduce((tiles, owner, i) => (owner === rival.id && game.world.stationAt[i] < 0 ? [...tiles, i] : tiles), []);
  const i0 = line[Math.floor(line.length / 2)];
  const [fx, fy] = tileXY(game.world, i0), from = { x: fx, y: fy };
  layTrack(game, findBuildPath(game.world, from, { x: from.x, y: from.y + 6 }, rival.id), rival.id);
  const war = game.rateWars[0];
  war.score = [0, 1e6]; war.months = 11;
  for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31);
  const theirs = game.stations.find(station => station.owner === rival.id);
  // all the rival's remaining track is reachable from one of its stations
  const world = game.world, seen = new Set([tileIndexOf(world, theirs)]), todo = [tileIndexOf(world, theirs)];
  while (todo.length) {
    const i = todo.pop();
    for (let dir = 0; dir < 8; dir++) if (world.track[i] & (1 << dir)) {
      const step = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]][dir];
      const j = i + tileIndex(world, step[0], step[1]);
      if (!seen.has(j) && world.trackOwner[j] === rival.id) { seen.add(j); todo.push(j); }
    }
  }
  assert.deepEqual(ownedTiles(game, rival.id).filter(i => !seen.has(i)), [], 'no orphaned track');
});

// A station that changes hands has had its first train long ago: no "First train arrives" news for it.
const firstTrainNews = (game, station) => game.news.filter(item => item.kind === 'first' && item.headline.includes(station.name));
const runTrain = (game, from, to) => {
  assert.ok(buyTrain(game, availableLocos(game)[0].id, ['passengers', 'mail'], [from.id, to.id]).ok);
  advance(game, 120);
};

test('a station you take over with its railroad brings no first-train news', () => {
  const { game, rival, bone, theirs } = contest();
  rival.stock.holders = { 0: 60000 };
  assert.ok(takeOver(game, rival.id).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, bone, theirs)).ok);
  runTrain(game, bone, theirs);
  assert.ok(theirs.visited, 'the train got there');
  assert.equal(firstTrainNews(game, theirs).length, 0);
});

test('a station won in a rate war brings no first-train news', () => {
  const { game, theirs, third } = inheritedWar();
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(third.owner, 0);
  game.news.length = 0;
  runTrain(game, theirs, third);
  assert.ok(third.visited, 'the train got there');
  assert.equal(firstTrainNews(game, third).length, 0);
});

// ---------- the books after rate wars and takeovers ----------
const assetsOf = (game, owner = 0) => bookValue(game, owner) - (owner === 0 ? game.cash - game.bonds : game.rivals[owner - 1].cash - game.rivals[owner - 1].bonds) -
  holdingsValue(game, owner);

test('a station and line lost in a rate war are written off', () => {
  const ctx = contest();
  const { game, home, bone, theirs } = ctx;
  const loco = availableLocos(game)[0];
  buyTrain(game, loco.id, ['passengers'], [home.id, bone.id]);
  challenge(ctx);
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.notEqual(bone.owner, 0, 'you lost B');
  assert.equal(assetsOf(game), STATION_TYPES.depot.cost + loco.price + CAR_PRICE, 'what is left: A (its engine shop came free) and the train');
});

test('a station won in a rate war comes onto your books at what it cost', () => {
  const { game, third } = inheritedWar();
  const before = assetsOf(game);
  const theirs = game.stations[2];
  theirs.type = 'terminal'; theirs.improvements.push('hotel', 'restaurant', 'postoffice');
  advance(game, 30 * 13);
  assert.equal(third.owner, 0);
  assert.equal(assetsOf(game), before + STATION_TYPES.depot.cost);
});

test('taking over a railroad brings its stations and track onto your books', () => {
  const { game, rival } = contest();
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 46, y: 10 }, { x: 50, y: 18 }, rival.id), rival.id).ok);
  const yours = assetsOf(game), theirs = assetsOf(game, rival.id);
  assert.ok(theirs > STATION_TYPES.depot.cost, 'a station and some track');
  rival.stock.holders = { 0: 60000 };
  assert.ok(takeOver(game, rival.id).ok);
  assert.equal(assetsOf(game), yours + theirs);
});

test("your train calling at a competitor's station in a rate war you started brings no first-train news", () => {
  const { game, bone, theirs } = yourChallenge();
  assert.equal(game.rateWars.length, 1, 'the war is on');
  runTrain(game, bone, theirs);
  assert.equal(game.rateWars.length, 1, 'still on');
  assert.notEqual(theirs.owner, 0, 'and it is still theirs');
  assert.ok(theirs.visited, 'the train got there');
  assert.equal(firstTrainNews(game, theirs).length, 0, 'their station has had trains long before yours');
});

// ---------- a competitor's track may not be crossed: not straight, and not diagonally either ----------
import { layStep } from '../src/game.js';

// A diagonal line from (10,10) to (20,20), and another railroad's spur from (30,8) to (16,15), just beside it.
function diagonal(lineOwner, spurOwner) {
  const game = createGame({ world: flatWorld(40, 30) });
  const rival = addRival(game);
  const id = who => (who === 'rival' ? rival.id : 0);
  assert.ok(placeStation(game, 10, 10, id(lineOwner)).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 20, y: 20 }, id(lineOwner)), id(lineOwner)).ok);
  for (let k = 11; k < 20; k++) assert.equal(game.world.trackOwner[k * 40 + k], id(lineOwner), 'a straight diagonal line');
  // the spur: from the other railroad's first station at (30,8), or for the same railroad from its line
  if (lineOwner === spurOwner) assert.ok(layTrack(game, findBuildPath(game.world, { x: 10, y: 10 }, { x: 30, y: 8 }, id(spurOwner)), id(spurOwner)).ok);
  else assert.ok(placeStation(game, 30, 8, id(spurOwner)).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 30, y: 8 }, { x: 16, y: 15 }, id(spurOwner)), id(spurOwner)).ok);
  return { game, rival };
}
const SW = DIRS.findIndex(([dx, dy]) => dx === -1 && dy === 1);
// Does a route step diagonally across another railroad's diagonal track (an X between four squares)?
const crossesDiagonally = (world, path, owner) => path.dirs.some((dir, k) => {
  if (!(dir % 2)) return false;
  const [x, y] = path.tiles[k], [dx, dy] = DIRS[dir];
  const oneSide = world.trackOwner[tileIndex(world, x + dx, y)], otherSide = world.trackOwner[tileIndex(world, x, y + dy)];
  return oneSide !== NO_OWNER && oneSide === otherSide && oneSide !== owner;
});

test("you cannot step diagonally across a competitor's diagonal track", () => {
  const { game } = diagonal('rival', 'you');
  const result = layStep(game, { x: 16, y: 15 }, SW);
  assert.equal(result.ok, false);
  assert.match(result.error, /cannot cross a competitor/);
});

test("a suggested route goes round a competitor's diagonal line, not through it", () => {
  const { game } = diagonal('rival', 'you');
  const path = findBuildPath(game.world, { x: 30, y: 8 }, { x: 12, y: 18 });
  assert.ok(path, 'there is a way round');
  assert.equal(crossesDiagonally(game.world, path, 0), false);
});

test('nor may the rivals cross yours diagonally', () => {
  const { game, rival } = diagonal('you', 'rival');
  const path = findBuildPath(game.world, { x: 30, y: 8 }, { x: 12, y: 18 }, rival.id);
  assert.ok(path, 'there is a way round');
  assert.equal(crossesDiagonally(game.world, path, rival.id), false);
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
  const rival = addRival(game);
  const madrid = game.world.cities.find(city => city.name === 'Madrid');
  assert.ok(placeStation(game, madrid.x, madrid.y, rival.id).ok || placeStation(game, madrid.x + 1, madrid.y, rival.id).ok);
  const { near, far } = operateTargets(game, rival.id, madrid.id);
  assert.equal(near.length, 14, 'the nearest fourteen');
  const names = far.map(target => target.city.name), all = [...near, ...far].map(target => target.city.name);
  assert.ok(names.includes('Barcelona'), `Barcelona among the further ones: ${names}`);
  for (const name of ['Valencia', 'Seville', 'Lisbon']) assert.ok(all.includes(name), `${name} offered: ${all}`);
  assert.ok(far.every(target => target.city.size >= 2), 'further off: towns and cities only');
  assert.ok(far.every(target => !near.some(other => other.city === target.city)), 'none twice');
  assert.ok(far.every(target => target.miles <= 380), 'within about 600 km');
});

test('distances in real miles, by the map’s own scale', () => {
  const game = createGame({ map: 'eu' });
  const city = name => game.world.cities.find(city => city.name === name);
  const miles = milesBetween(game.world, city('Madrid'), city('Barcelona'));
  // (miles on the map: Europe is drawn with one east–west scale, set at 50° north, so in Spain a little short)
  assert.ok(miles > 255 && miles < 330, `Madrid–Barcelona ${miles} miles (about 315 as the crow flies)`);
  const gb = createGame({ map: 'gb' }), gbCity = name => gb.world.cities.find(city => city.name === name);
  const gbMiles = milesBetween(gb.world, gbCity('London'), gbCity('Birmingham'));
  assert.ok(gbMiles > 90 && gbMiles < 115, `London–Birmingham ${gbMiles} miles (about 100)`);
});

test('Operate does not offer your own towns: it may never build into them', () => {
  const game = createGame({ map: 'eu' });
  const rival = addRival(game);
  const city = name => game.world.cities.find(city => city.name === name);
  assert.ok(placeStation(game, city('Madrid').x, city('Madrid').y, rival.id).ok);
  const yours = city('Valladolid');
  assert.ok(placeStation(game, yours.x, yours.y).ok, 'your station in Valladolid');
  const { near, far } = operateTargets(game, rival.id, city('Madrid').id);
  assert.ok(![...near, ...far].some(target => target.city === yours), 'Valladolid is not offered');
  assert.equal(near.length, 14, 'still fourteen nearby');
});

// ---------- their names, in which language ----------
import { speak } from '../src/lang/index.js';
test('rivals are named in the language of their map; in Europe in the one spoken when they are founded, for good', () => {
  const names = map => { const game = createGame({ map, vary: 'names' }); for (let k = 0; k < 8; k++) addRival(game); return game.rivals.map(rival => rival.name); };
  const english = Object.fromEntries(['gb', 'us', 'nl', 'eu'].map(map => [map, names(map)]));
  try {
    speak('nl');
    for (const map of ['gb', 'us', 'nl']) assert.deepEqual(names(map), english[map], map);
    assert.ok(names('eu').includes('Donau-Adriatische Lijn') && !names('eu').includes('Danube & Adriatic Line'), names('eu').join(' | '));
    // when the names come round again, they are new ones in the map's language
    assert.match(english.gb[6], /^New /); assert.match(names('nl')[6], /^Nieuwe /); assert.match(names('eu')[6], /^Nieuwe /);
    // a game going on in another language: those there keep their names, and none is founded twice under another
    speak('en');
    const game = createGame({ map: 'eu', vary: 'names' });
    for (let k = 0; k < 3; k++) addRival(game);
    const before = game.rivals.map(rival => rival.name);
    speak('nl');
    for (let k = 0; k < 3; k++) addRival(game);
    assert.deepEqual(game.rivals.slice(0, 3).map(rival => rival.name), before);
    assert.deepEqual(game.rivals.slice(3).map(rival => rival.name), names('eu').slice(3, 6));
    assert.equal(new Set(game.rivals.map(rival => rival.president.name)).size, 6, 'six different railroads');
  } finally { speak('en'); }
});
