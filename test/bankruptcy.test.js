// Borrowing, bankruptcy, the stockholders and failing rivals, as in the original:
// - a bond can't be sold once its rate would reach 9% (the rate: the climate's, plus 1% for each bond outstanding,
//   plus 1% for each bankruptcy declared);
// - declaring bankruptcy repays what bonds the cash can, cancels half the rest (rounded down), cancels the railroad's
//   own stock and that held by rivals, leaves the public 100,000 shares, and stops new track until the cash is
//   positive and every bond repaid;
// - the stockholders judge the president at each year's end; after bad years in a row they throw him out, unless the
//   railroad holds half its own stock;
// - a rival whose share price has stayed below $5 too long may be dissolved: its track and stations vanish.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, addCity } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, issueBond, nextBondRate, placeStation, layTrack, advance, BOND_SIZE } from '../src/game.js';
import { canIssueBond, declareBankruptcy, bankruptcyPlan, BOND_RATE_LIMIT, trackBanned } from '../src/finance.js';
import { judgeStockholders, MOODS } from '../src/board.js';
import { addRival, dissolveRival, LOW_PRICE, LOW_MONTHS } from '../src/rivals.js';
import { companies } from '../src/company.js';
import { shareChartHTML } from '../src/sharechart.js';
import { tileIndexOf } from '../src/grid.js';

const fresh = (state = 'normal') => { const g = createGame({ world: flatWorld(40, 30) }); g.economy.state = state; return g; };
const fill = g => { while (issueBond(g).ok); return g.bondList.length; };

test('bonds: no new bond once its rate would reach 9%, so the limit moves with the economy', () => {
  assert.equal(BOND_RATE_LIMIT, 0.09);
  // the original's table: from 2% (boom) to 6% (panic) with no bonds, plus 1% for each one outstanding
  for (const [state, most] of [['boom', 7], ['prosperity', 6], ['normal', 5], ['recession', 4], ['panic', 3]]) {
    const g = fresh(state);
    assert.equal(fill(g), most, `${state}: at most ${most} bonds`);
    assert.ok(nextBondRate(g) >= 0.09 - 1e-9, `${state}: the next would cost 9% or more`);
    assert.equal(canIssueBond(g), false);
    assert.match(issueBond(g).error, /9%/);
  }
});

test('bankruptcy: cash repays what it can, half the rest is cancelled, the stock starts afresh', () => {
  const g = fresh('boom');
  fill(g); // 7 bonds
  g.cash = 1200000; // repays two (the dearest), leaving five
  g.stock.holders = { 0: 20000, 1: 30000 }; // treasury stock, and a rival's holding
  g.stock.shares = 150000;
  const res = declareBankruptcy(g);
  assert.ok(res.ok);
  assert.equal(g.cash, 200000, 'two bonds repaid from the cash');
  assert.equal(g.bondList.length, 3, 'half of five cancelled, rounded down: two');
  assert.deepEqual(g.stock.holders, {}, 'no treasury stock, none held by rivals');
  assert.equal(g.stock.shares, 100000, 'the public holds 100,000 shares');
  assert.equal(g.bankruptcies, 1);
  assert.ok(g.news.some(n => /bankrupt/i.test(n.headline)), 'in the news');
});

test('bankruptcy: what is shown beforehand is what happens', () => {
  for (const cash of [0, 600000, 1200000, 9e6]) {
    const g = fresh('boom');
    fill(g);
    g.cash = cash;
    const plan = bankruptcyPlan(g);
    assert.equal(plan.repaid.length + plan.cancelled.length + plan.left.length, 7, 'every bond accounted for');
    declareBankruptcy(g);
    assert.deepEqual(g.bondList, plan.left, `with ${cash} in cash: the bonds left`);
    assert.equal(g.cash, cash - plan.repaid.reduce((n, b) => n + b.amount, 0), 'the cash spent on the repaid ones');
  }
});

test('bankruptcy: each one makes bonds 1% dearer, and in the end none can be sold', () => {
  const g = fresh('normal');
  g.bondList = [];
  assert.equal(nextBondRate(g), 0.04);
  g.bankruptcies = 1;
  assert.equal(nextBondRate(g), 0.05, 'one point dearer per bankruptcy');
  const h = fresh('normal');
  h.cash = 0; // nothing to repay with: of its one bond, half rounded down (none) is cancelled
  declareBankruptcy(h);
  assert.equal(h.bondList.length, 1);
  assert.equal(nextBondRate(h), 0.06, '4% + 1% for the bond + 1% for the bankruptcy');
  g.bankruptcies = 5;
  assert.equal(canIssueBond(g), false, 'after enough bankruptcies no bonds at all (in normal times)');
});

test('bankruptcy: no new track until the cash is positive and every bond repaid', () => {
  const world = flatWorld(40, 30);
  addCity(world, 5, 15, 3, 'Alpha'); addCity(world, 30, 15, 3, 'Beta');
  const g = createGame({ world });
  assert.ok(placeStation(g, 6, 15).ok);
  declareBankruptcy(g);
  g.cash = 900000;
  if (!g.bondList.length) g.bondList.push({ amount: BOND_SIZE, rate: 0.05, issued: 1830 }); // one left to repay
  assert.ok(trackBanned(g));
  const path = findBuildPath(world, { x: 6, y: 15 }, { x: 16, y: 15 });
  const res = layTrack(g, path);
  assert.equal(res.ok, false);
  assert.match(res.error, /bankrupt/i);
  g.bondList = [];
  g.cash = -10;
  assert.ok(trackBanned(g), 'still: the cash is not positive');
  g.cash = 900000;
  assert.equal(trackBanned(g), false, 'bonds repaid and cash in hand: build again');
  assert.ok(layTrack(g, path).ok);
});

test('stockholders: a year with the share price up and a good five years pleases them', () => {
  const g = fresh();
  g.board = { mood: 2, prices: [5, 6, 7] };
  g.stock.price = 8;
  judgeStockholders(g);
  assert.equal(g.board.mood, 1, 'calmer by a step');
  assert.deepEqual(g.board.prices, [5, 6, 7, 8], 'the year-end price kept');
});

test('stockholders: a year up after worse ones leaves them as they are', () => {
  const g = fresh();
  g.board = { mood: 2, prices: [9, 6, 4] };
  g.stock.price = 4.4; // up, but the five years are still a loss
  judgeStockholders(g);
  assert.equal(g.board.mood, 2);
});

test('stockholders: each bad year angers them more; then they throw the president out', () => {
  const g = fresh();
  g.board = { mood: 0, prices: [5, 5, 5] };
  const moods = [];
  while (!g.over && moods.length < 10) {
    g.stock.price *= 0.8;
    judgeStockholders(g);
    moods.push(g.over ? 'out' : g.board.mood);
  }
  assert.deepEqual(MOODS.length, 4);
  assert.deepEqual(moods, [1, 2, 3, 'out'], 'angrier year by year, then out');
  assert.ok(g.over, 'thrown out');
  assert.match(g.over.reason, /stockholders/i);
  assert.ok(g.news.some(n => n.kind === 'over'));
});

test('stockholders: nobody judges the first two years', () => {
  const g = fresh();
  g.stock.price = 1;
  judgeStockholders(g); // end of the first year
  judgeStockholders(g); // and the second
  assert.equal(g.board.mood, 0);
});

test('stockholders: with half its own stock in the treasury they cannot throw you out', () => {
  const g = fresh();
  g.board = { mood: MOODS.length - 1, prices: [9, 8, 7] };
  g.stock.holders = { 0: 50000 };
  g.stock.price = 5;
  judgeStockholders(g);
  assert.equal(g.over, null, 'still president');
  assert.equal(g.board.mood, MOODS.length - 1, 'however angry');
});

test('stockholders: judged at each year end by the game itself', () => {
  const g = fresh();
  advance(g, 30 * 12 * 3 + 5);
  assert.equal(g.board.prices.length, 3, 'a year-end price for each year');
});

// a rival with a station at each end of a line, its track, and some of your stock and its own held around
function rivalGame() {
  const world = flatWorld(60, 30);
  addCity(world, 10, 15, 3, 'Alpha'); addCity(world, 40, 15, 3, 'Beta');
  const g = createGame({ world });
  const r = addRival(g);
  assert.ok(placeStation(g, 10, 15, r.id).ok);
  assert.ok(layTrack(g, findBuildPath(world, { x: 10, y: 15 }, { x: 40, y: 15 }), r.id).ok);
  assert.ok(placeStation(g, 40, 15, r.id).ok);
  r.stock.holders = { 0: 20000 }; // you hold some of it
  g.stock.holders = { [r.id]: 30000 }; // it holds some of you
  return { g, r, world };
}

test('a failing rival dissolved: its track, stations and stock vanish', () => {
  const { g, r, world } = rivalGame();
  advance(g, 90); // (some months of share prices, for the chart)
  const tiles = world.trackOwner.reduce((n, o) => n + (o === r.id), 0);
  assert.ok(tiles > 20);
  dissolveRival(g, r);
  assert.equal(r.active, false);
  assert.equal(world.trackOwner.some(o => o === r.id), false, 'no track of its own');
  assert.equal(world.track.some(b => b), false, 'none left on the map');
  const mine = g.stations.filter(s => s.owner === r.id);
  assert.ok(mine.every(s => s.gone), 'its stations gone');
  assert.ok(mine.every(s => world.stationAt[tileIndexOf(world, s)] < 0), 'and off the map');
  assert.equal(companies(g).some(c => c.owner === r.id), false, 'off the exchange: your holding is worthless');
  assert.equal(g.stock.holders[r.id], undefined, 'what it held of you goes back to the public');
  assert.ok(g.news.some(n => n.headline.includes(r.name) && /dissolved/i.test(n.headline)));
  assert.ok(placeStation(g, 10, 15).ok, 'its town free for a station');
  assert.match(shareChartHTML(g, '$', 600), new RegExp(`${r.name} <small>\\(dissolved\\)`), 'its line on the share chart: dissolved, not taken over');
});

test('a rival below $5 for two years may be dissolved at a year end; a healthy one never', () => {
  assert.equal(LOW_PRICE, 5); assert.equal(LOW_MONTHS, 24);
  const { g, r } = rivalGame();
  const healthy = addRival(g);
  placeStation(g, 25, 5, healthy.id);
  let months = 0;
  for (; months < 12 * 12 && r.active; months++) { r.stock.price = 0.5; healthy.stock.price = 30; advance(g, 30); }
  assert.equal(r.active, false, 'dissolved within a few years');
  assert.ok(months >= 24, `not before two years below $5 (${months} months)`);
  assert.equal(healthy.active, true, 'the healthy one stays');
});

test('when every name has been used, an old one comes back as a new company', () => {
  const g = createGame({ world: flatWorld(20, 20) });
  const names = [];
  for (let k = 0; k < 7; k++) { const r = addRival(g); names.push(r.name); r.active = false; }
  assert.equal(new Set(names).size, 7, names.join(', '));
  assert.equal(names[6], `New ${names[0]}`);
});

test('a new rival has two years to get going before a low share price counts against it', () => {
  const { g, r } = rivalGame(); // founded at the start
  for (let m = 0; m < 24; m++) { r.stock.price = 0.5; advance(g, 30); }
  assert.equal(r.lowMonths, 0, 'its first two years do not count');
  for (let m = 0; m < 3; m++) { r.stock.price = 0.5; advance(g, 30); }
  assert.ok(r.lowMonths >= 2, 'from then on they do');
});

test('a rival you control is not dissolved', () => {
  const { g, r } = rivalGame();
  r.stock.holders = { 0: 60000 };
  r.lowMonths = 100;
  for (let y = 0; y < 8; y++) { r.stock.price = 0.5; advance(g, 360); r.stock.price = 0.5; }
  assert.equal(r.active, true);
});

test('with fewer than three rivals, a new one is chartered: a new name, a free colour', () => {
  const g = createGame({ seed: 'newcomer', w: 110, h: 72 });
  for (let y = 0; y < 5; y++) { advance(g, 360); for (const r of g.rivals) r.lowMonths = 0; } // (none failing meanwhile)
  assert.equal(g.rivals.filter(r => r.active).length, 3, 'three to begin with');
  for (const r of g.rivals) r.lowMonths = 0;
  const gone = g.rivals.find(r => r.active);
  dissolveRival(g, gone);
  advance(g, 300);
  assert.equal(g.rivals.filter(r => r.active).length, 2, 'not straight away');
  for (let y = 0; y < 6 && g.rivals.filter(r => r.active).length < 3; y++) { for (const r of g.rivals) r.lowMonths = 0; advance(g, 360); }
  const active = g.rivals.filter(r => r.active);
  assert.equal(active.length, 3, 'three again within a few years');
  const newcomer = g.rivals.at(-1);
  assert.equal(g.rivals.length, 4);
  assert.ok(!g.rivals.slice(0, 3).some(r => r.name === newcomer.name), `a name of its own: ${newcomer.name}`);
  assert.equal(new Set(active.map(r => r.color)).size, 3, 'a colour no other rival in business has');
  assert.ok(g.news.some(n => n.headline.includes(newcomer.name) && /chartered/.test(n.headline)), 'in the news');
  for (let y = 0; y < 4; y++) { for (const r of g.rivals) r.lowMonths = 0; advance(g, 360); }
  assert.equal(g.rivals.filter(r => r.active).length, 3, 'never more than three');
});

test('a game starts with one bond at the rate the rules give a first bond: 4% in normal times', () => {
  const g = createGame({ world: flatWorld(20, 20) });
  assert.equal(g.economy.state, 'normal');
  assert.equal(g.bondList.length, 1);
  assert.equal(g.bondList[0].rate, 0.04);
  assert.equal(g.bondList[0].amount, BOND_SIZE);
});
