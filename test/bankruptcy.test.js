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
import { judgeStockholders, ANGRY } from '../src/board.js';
import { addRival, dissolveRival, LOW_PRICE, LOW_MONTHS } from '../src/rivals.js';
import { companies } from '../src/company.js';
import { shareChartHTML } from '../src/sharechart.js';
import { tileIndexOf } from '../src/grid.js';

const fresh = (state = 'normal') => { const game = createGame({ world: flatWorld(40, 30) }); game.economy.state = state; return game; };
const fill = game => { while (issueBond(game).ok); return game.bondList.length; };

test('bonds: no new bond once its rate would reach 9%, so the limit moves with the economy', () => {
  assert.equal(BOND_RATE_LIMIT, 0.09);
  // the original's table: from 2% (boom) to 6% (panic) with no bonds, plus 1% for each one outstanding
  for (const [state, most] of [['boom', 7], ['prosperity', 6], ['normal', 5], ['recession', 4], ['panic', 3]]) {
    const game = fresh(state);
    assert.equal(fill(game), most, `${state}: at most ${most} bonds`);
    assert.ok(nextBondRate(game) >= 0.09 - 1e-9, `${state}: the next would cost 9% or more`);
    assert.equal(canIssueBond(game), false);
    assert.match(issueBond(game).error, /9%/);
  }
});

test('bankruptcy: cash repays what it can, half the rest is cancelled, the stock starts afresh', () => {
  const game = fresh('boom');
  fill(game); // 7 bonds
  game.cash = 1200000; // repays two (the dearest), leaving five
  game.stock.holders = { 0: 20000, 1: 30000 }; // treasury stock, and a rival's holding
  game.stock.shares = 150000;
  const res = declareBankruptcy(game);
  assert.ok(res.ok);
  assert.equal(game.cash, 200000, 'two bonds repaid from the cash');
  assert.equal(game.bondList.length, 3, 'half of five cancelled, rounded down: two');
  assert.deepEqual(game.stock.holders, {}, 'no treasury stock, none held by rivals');
  assert.equal(game.stock.shares, 100000, 'the public holds 100,000 shares');
  assert.equal(game.bankruptcies, 1);
  assert.ok(game.news.some(item => /bankrupt/i.test(item.headline)), 'in the news');
});

test('bankruptcy: what is shown beforehand is what happens', () => {
  for (const cash of [0, 600000, 1200000, 9e6]) {
    const game = fresh('boom');
    fill(game);
    game.cash = cash;
    const plan = bankruptcyPlan(game);
    assert.equal(plan.repaid.length + plan.cancelled.length + plan.left.length, 7, 'every bond accounted for');
    declareBankruptcy(game);
    assert.deepEqual(game.bondList, plan.left, `with ${cash} in cash: the bonds left`);
    assert.equal(game.cash, cash - plan.repaid.reduce((sum, bond) => sum + bond.amount, 0), 'the cash spent on the repaid ones');
  }
});

test('bankruptcy: each one makes bonds 1% dearer, and in the end none can be sold', () => {
  const game = fresh('normal');
  game.bondList = [];
  assert.equal(nextBondRate(game), 0.04);
  game.bankruptcies = 1;
  assert.equal(nextBondRate(game), 0.05, 'one point dearer per bankruptcy');
  const secondGame = fresh('normal');
  secondGame.cash = 0; // nothing to repay with: of its one bond, half rounded down (none) is cancelled
  declareBankruptcy(secondGame);
  assert.equal(secondGame.bondList.length, 1);
  assert.equal(nextBondRate(secondGame), 0.06, '4% + 1% for the bond + 1% for the bankruptcy');
  game.bankruptcies = 5;
  assert.equal(canIssueBond(game), false, 'after enough bankruptcies no bonds at all (in normal times)');
});

test('bankruptcy: no new track until the cash is positive and every bond repaid', () => {
  const world = flatWorld(40, 30);
  addCity(world, 5, 15, 3, 'Alpha'); addCity(world, 30, 15, 3, 'Beta');
  const game = createGame({ world });
  assert.ok(placeStation(game, 6, 15).ok);
  declareBankruptcy(game);
  game.cash = 900000;
  if (!game.bondList.length) game.bondList.push({ amount: BOND_SIZE, rate: 0.05, issued: 1830 }); // one left to repay
  assert.ok(trackBanned(game));
  const path = findBuildPath(world, { x: 6, y: 15 }, { x: 16, y: 15 });
  const res = layTrack(game, path);
  assert.equal(res.ok, false);
  assert.match(res.error, /bankrupt/i);
  game.bondList = [];
  game.cash = -10;
  assert.ok(trackBanned(game), 'still: the cash is not positive');
  game.cash = 900000;
  assert.equal(trackBanned(game), false, 'bonds repaid and cash in hand: build again');
  assert.ok(layTrack(game, path).ok);
});

test('stockholders: a year with the share price up and a good five years pleases them', () => {
  const game = fresh();
  game.board = { mood: 2, prices: [5, 6, 7] };
  game.stock.price = 8;
  judgeStockholders(game);
  assert.equal(game.board.mood, 1, 'calmer by a step');
  assert.deepEqual(game.board.prices, [5, 6, 7, 8], 'the year-end price kept');
});

test('stockholders: a year up after worse ones leaves them as they are', () => {
  const game = fresh();
  game.board = { mood: 2, prices: [9, 6, 4] };
  game.stock.price = 4.4; // up, but the five years are still a loss
  judgeStockholders(game);
  assert.equal(game.board.mood, 2);
});

test('stockholders: a share price that slips by less than a tenth is no bad year', () => {
  const game = fresh();
  game.board = { mood: 1, prices: [10, 10, 10] };
  game.stock.price = 9.5; // down a twentieth: the market's ups and downs
  judgeStockholders(game);
  assert.equal(game.board.mood, 1, 'no angrier (and no calmer: the five years are no gain)');
  game.stock.price = 9.1; // and again, by less than a tenth
  judgeStockholders(game);
  assert.equal(game.board.mood, 1);
  assert.equal(game.over, null);
  // after good years such a slip is forgiven like any year that was not bad
  const doingWell = fresh();
  doingWell.board = { mood: 1, prices: [5, 8, 10] };
  doingWell.stock.price = 9.5;
  judgeStockholders(doingWell);
  assert.equal(doingWell.board.mood, 0);
});

test('stockholders: a fall of a tenth or more is a bad year', () => {
  const game = fresh();
  game.board = { mood: 1, prices: [9, 10, 10] };
  game.stock.price = 8.9;
  judgeStockholders(game);
  assert.equal(game.board.mood, 2);
});

test('stockholders: each bad year angers them more; then they throw the president out', () => {
  const game = fresh();
  game.board = { mood: 0, prices: [5, 5, 5] };
  const moods = [];
  while (!game.over && moods.length < 10) {
    game.stock.price *= 0.8;
    judgeStockholders(game);
    moods.push(game.over ? 'out' : game.board.mood);
  }
  assert.equal(ANGRY, 3);
  assert.deepEqual(moods, [1, 2, 3, 'out'], 'angrier year by year, then out');
  assert.ok(game.over, 'thrown out');
  assert.match(game.over.reason, /stockholders/i);
  assert.ok(game.news.some(item => item.kind === 'over'));
});

test('stockholders: nobody judges the first two years', () => {
  const game = fresh();
  game.stock.price = 1;
  judgeStockholders(game); // end of the first year
  judgeStockholders(game); // and the second
  assert.equal(game.board.mood, 0);
});

test('stockholders: with half its own stock in the treasury they cannot throw you out', () => {
  const game = fresh();
  game.board = { mood: ANGRY, prices: [9, 8, 7] };
  game.stock.holders = { 0: 50000 };
  game.stock.price = 5;
  judgeStockholders(game);
  assert.equal(game.over, null, 'still president');
  assert.equal(game.board.mood, ANGRY, 'however angry');
});

test('stockholders: judged at each year end by the game itself', () => {
  const game = fresh();
  advance(game, 30 * 12 * 3 + 5);
  assert.equal(game.board.prices.length, 3, 'a year-end price for each year');
});

// a rival with a station at each end of a line, its track, and some of your stock and its own held around
function rivalGame() {
  const world = flatWorld(60, 30);
  addCity(world, 10, 15, 3, 'Alpha'); addCity(world, 40, 15, 3, 'Beta');
  const game = createGame({ world });
  const rival = addRival(game);
  assert.ok(placeStation(game, 10, 15, rival.id).ok);
  assert.ok(layTrack(game, findBuildPath(world, { x: 10, y: 15 }, { x: 40, y: 15 }), rival.id).ok);
  assert.ok(placeStation(game, 40, 15, rival.id).ok);
  rival.stock.holders = { 0: 20000 }; // you hold some of it
  game.stock.holders = { [rival.id]: 30000 }; // it holds some of you
  return { game, rival, world };
}

test('a failing rival dissolved: its track, stations and stock vanish', () => {
  const { game, rival, world } = rivalGame();
  advance(game, 90); // (some months of share prices, for the chart)
  const tiles = world.trackOwner.reduce((count, owner) => count + (owner === rival.id), 0);
  assert.ok(tiles > 20);
  dissolveRival(game, rival);
  assert.equal(rival.active, false);
  assert.equal(world.trackOwner.some(owner => owner === rival.id), false, 'no track of its own');
  assert.equal(world.track.some(bits => bits), false, 'none left on the map');
  const mine = game.stations.filter(station => station.owner === rival.id);
  assert.ok(mine.every(station => station.gone), 'its stations gone');
  assert.ok(mine.every(station => world.stationAt[tileIndexOf(world, station)] < 0), 'and off the map');
  assert.equal(companies(game).some(company => company.owner === rival.id), false, 'off the exchange: your holding is worthless');
  assert.equal(game.stock.holders[rival.id], undefined, 'what it held of you goes back to the public');
  assert.ok(game.news.some(item => item.headline.includes(rival.name) && /dissolved/i.test(item.headline)));
  assert.ok(placeStation(game, 10, 15).ok, 'its town free for a station');
  assert.match(shareChartHTML(game, '$', 600), new RegExp(`${rival.name} <small>\\(dissolved\\)`), 'its line on the share chart: dissolved, not taken over');
});

test('a rival below $5 for two years may be dissolved at a year end; a healthy one never', () => {
  assert.equal(LOW_PRICE, 5); assert.equal(LOW_MONTHS, 24);
  const { game, rival } = rivalGame();
  const healthy = addRival(game);
  placeStation(game, 25, 5, healthy.id);
  let months = 0;
  for (; months < 12 * 12 && rival.active; months++) { rival.stock.price = 0.5; healthy.stock.price = 30; advance(game, 30); }
  assert.equal(rival.active, false, 'dissolved within a few years');
  assert.ok(months >= 24, `not before two years below $5 (${months} months)`);
  assert.equal(healthy.active, true, 'the healthy one stays');
});

test('when every name has been used, an old one comes back as a new company', () => {
  const game = createGame({ world: flatWorld(20, 20) });
  const names = [];
  for (let k = 0; k < 7; k++) { const rival = addRival(game); names.push(rival.name); rival.active = false; }
  assert.equal(new Set(names).size, 7, names.join(', '));
  assert.equal(names[6], `New ${names[0]}`);
});

test('a new rival has two years to get going before a low share price counts against it', () => {
  const { game, rival } = rivalGame(); // founded at the start
  for (let month = 0; month < 24; month++) { rival.stock.price = 0.5; advance(game, 30); }
  assert.equal(rival.lowMonths, 0, 'its first two years do not count');
  for (let month = 0; month < 3; month++) { rival.stock.price = 0.5; advance(game, 30); }
  assert.ok(rival.lowMonths >= 2, 'from then on they do');
});

test('a rival you control is not dissolved', () => {
  const { game, rival } = rivalGame();
  rival.stock.holders = { 0: 60000 };
  rival.lowMonths = 100;
  for (let year = 0; year < 8; year++) { rival.stock.price = 0.5; advance(game, 360); rival.stock.price = 0.5; }
  assert.equal(rival.active, true);
});

test('with fewer than three rivals, a new one is chartered: a new name, a free colour', () => {
  const game = createGame({ seed: 'newcomer', w: 110, h: 72 });
  for (let year = 0; year < 5; year++) { advance(game, 360); for (const rival of game.rivals) rival.lowMonths = 0; } // (none failing meanwhile)
  assert.equal(game.rivals.filter(rival => rival.active).length, 3, 'three to begin with');
  for (const rival of game.rivals) rival.lowMonths = 0;
  const gone = game.rivals.find(rival => rival.active);
  dissolveRival(game, gone);
  advance(game, 300);
  assert.equal(game.rivals.filter(rival => rival.active).length, 2, 'not straight away');
  for (let year = 0; year < 6 && game.rivals.filter(rival => rival.active).length < 3; year++) { for (const rival of game.rivals) rival.lowMonths = 0; advance(game, 360); }
  const active = game.rivals.filter(rival => rival.active);
  assert.equal(active.length, 3, 'three again within a few years');
  const newcomer = game.rivals.at(-1);
  assert.equal(game.rivals.length, 4);
  assert.ok(!game.rivals.slice(0, 3).some(rival => rival.name === newcomer.name), `a name of its own: ${newcomer.name}`);
  assert.equal(new Set(active.map(rival => rival.color)).size, 3, 'a colour no other rival in business has');
  assert.ok(game.news.some(item => item.headline.includes(newcomer.name) && /chartered/.test(item.headline)), 'in the news');
  for (let year = 0; year < 4; year++) { for (const rival of game.rivals) rival.lowMonths = 0; advance(game, 360); }
  assert.equal(game.rivals.filter(rival => rival.active).length, 3, 'never more than three');
});

test('a game starts with one bond at the rate the rules give a first bond: 4% in normal times', () => {
  const game = createGame({ world: flatWorld(20, 20) });
  assert.equal(game.economy.state, 'normal');
  assert.equal(game.bondList.length, 1);
  assert.equal(game.bondList[0].rate, 0.04);
  assert.equal(game.bondList[0].amount, BOND_SIZE);
});
