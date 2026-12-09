import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld, YOU } from '../src/world.js';
import { findBuildPath } from '../src/track.js';
import { createGame, placeStation, layTrack, advance, buyTrain, availableLocos } from '../src/game.js';
import { climate } from '../src/climate.js';
import { BLOCK, floatOf, buyShares, buyCost, sellProceeds, sellShares, controller, nextPrice, threatened } from '../src/stocks.js';
import { takeOver } from '../src/takeover.js';
import { holdingsValue, fundamentalValue, liquidationValue } from '../src/valuation.js';
import { stockOf } from '../src/company.js';
import { addRival } from '../src/rivals.js';

// As in the original: railroads buy and sell stock with their own cash; there is no personal fortune.
const game = () => createGame({ world: flatWorld(40, 20) });

test('every railroad starts with its stock all in public hands', () => {
  const g = game();
  const s = stockOf(g, 0);
  assert.equal(s.shares, 100000);
  assert.equal(s.price, 5);
  assert.deepEqual(s.holders, {});
  assert.equal(floatOf(s), 100000);
});

test('your railroad buys treasury stock with its own cash, and can sell it again', () => {
  const g = game();
  const cash = g.cash, quote = buyCost(g.stock);
  assert.equal(quote, 55000, 'the broker takes 10% above the quoted price');
  assert.ok(buyShares(g, 0, 0).ok);
  assert.equal(g.stock.holders[0], BLOCK);
  assert.equal(g.cash, cash - quote, 'and charges what it quoted');
  assert.ok(g.stock.price > 5, 'demand lifts the price');
  const p = g.stock.price, c2 = g.cash, offer = sellProceeds(g.stock);
  assert.equal(offer, Math.round(BLOCK * p * 0.9), 'and pays 10% below it on a sale');
  assert.ok(sellShares(g, 0, 0).ok);
  assert.equal(g.stock.holders[0] ?? 0, 0);
  assert.equal(g.cash, c2 + offer);
  assert.ok(g.cash < cash, 'so a quick round trip is a loss');
  assert.ok(g.stock.price < p);
});

test("and buys a rival's stock the same way", () => {
  const g = game();
  const r = addRival(g);
  assert.ok(buyShares(g, 0, r.id).ok);
  assert.equal(r.stock.holders[0], BLOCK);
  assert.ok(holdingsValue(g, 0) > 0, 'the holding counts as an asset');
});

test('no buying without the cash or the shares, no selling what you lack', () => {
  const g = game();
  g.cash = 1000;
  assert.match(buyShares(g, 0, 0).error, /cash/i);
  g.cash = 1e9;
  const r = addRival(g);
  for (let k = 0; k < 10; k++) assert.ok(buyShares(g, 0, r.id).ok);
  assert.match(buyShares(g, 0, r.id).error, /no shares/i);
  assert.match(sellShares(game(), 0, 0).error, /enough/i);
});

test('whoever holds more than half controls a railroad', () => {
  const g = game();
  assert.equal(controller(g.stock), null);
  g.stock.holders[0] = 50001;
  assert.equal(controller(g.stock), '0');
});

test('prices drift towards what the railroad is worth, and profits lift them', () => {
  assert.ok(nextPrice(5, 10, 0.5) > 5);
  assert.ok(nextPrice(5, 2, 0.5) < 5);
  assert.ok(nextPrice(1, -50, 0.5) >= 0.5, 'never below 50 cents');
  const g = game();
  const start = g.stock.price;
  for (let m = 0; m < 12; m++) { g.cash += 150000; g.revenueTotal += 150000; g.ledger.revenue += 150000; advance(g, 30); }
  assert.ok(g.stock.price > start * 1.5, `price ${g.stock.price}`);
});

test('if a rival railroad buys a majority of yours, you are taken over and the game ends', () => {
  const g = game();
  const r = addRival(g);
  g.stock.holders[r.id] = 60000;
  advance(g, 31);
  assert.ok(g.over, 'game over');
  assert.match(g.over.reason, new RegExp(r.name));
});

test('with a majority of a rival you can take it over: its railway becomes yours', () => {
  const g = game();
  const r = addRival(g, { cash: 400000 });
  placeStation(g, 30, 10, r.id);
  layTrack(g, findBuildPath(g.world, { x: 30, y: 10 }, { x: 36, y: 10 }, r.id), r.id);
  const cash = g.cash;
  assert.match(takeOver(g, r.id).error, /majority/i);
  r.stock.holders[0] = 60000;
  assert.ok(takeOver(g, r.id).ok);
  assert.equal(g.stations[0].owner, 0, 'its station is yours');
  assert.equal(g.world.trackOwner[10 * 40 + 34], 0, 'its track is yours');
  assert.ok(g.cash > cash, 'its cash too');
  assert.equal(r.active, false);
});

import { bookValue } from '../src/game.js';
import { tenderCost, tender, marketHistory } from '../src/stocks.js';

test("book value counts the stock a railroad holds in other railroads, at what selling it would fetch", () => {
  const g = game();
  const r = addRival(g);
  const before = bookValue(g);
  buyShares(g, 0, r.id); buyShares(g, 0, r.id); // two blocks of a rival
  const held = liquidationValue(r.stock, 20000);
  assert.equal(bookValue(g), g.cash - g.bonds + held, 'nothing built: cash less bonds, and the stock');
  assert.ok(held > 0 && bookValue(g) < before, 'the broker fee is lost, the rest is still worth something');
  // selling it all would fetch exactly that
  const cash = g.cash;
  sellShares(g, 0, r.id); sellShares(g, 0, r.id);
  assert.equal(g.cash - cash, held);
});

test('treasury stock is not an asset: buying it back lowers book value by what it cost', () => {
  const g = game();
  const before = bookValue(g), cash = g.cash;
  buyShares(g, 0, 0);
  assert.equal(bookValue(g), before - (cash - g.cash));
});

test('a tender offer is only possible once the public holds none of the stock', () => {
  const g = game();
  const r = addRival(g);
  r.stock.holders = { [r.id]: 40000, 0: 30000 };
  assert.equal(tender(g, 0, r.id, r.id).ok, false, 'public shares are still for sale');
  r.stock.holders = { [r.id]: 50000, 0: 50000 };
  assert.equal(floatOf(r.stock), 0);
  assert.ok(tender(g, 0, r.id, r.id).ok);
});

test("tendering buys all of one holder's shares at twice the market price", () => {
  const g = game();
  const r = addRival(g), r2 = addRival(g);
  r.stock.holders = { [r.id]: 30000, [r2.id]: 30000, 0: 40000 };
  const price = r.stock.price, cash = g.cash, theirs = r2.cash, its = r.cash;
  assert.equal(tenderCost(r.stock, r2.id), Math.round(30000 * price * 2));
  assert.ok(tender(g, 0, r.id, r2.id).ok, 'from the other railroad');
  assert.equal(g.cash, cash - Math.round(30000 * price * 2));
  assert.equal(r2.cash, theirs + Math.round(30000 * price * 2), 'paid to the seller');
  assert.equal(r.stock.holders[0], 70000);
  assert.equal(r.stock.holders[r2.id], undefined);
  assert.ok(tender(g, 0, r.id, r.id).ok, 'and from its own treasury');
  assert.equal(r.cash, its + Math.round(30000 * price * 2), 'treasury stock is paid into its own cash');
  assert.equal(r.stock.holders[0], 100000, '100% of the railroad');
});

test('no tender for your own shares, for nothing, or without the cash', () => {
  const g = game();
  const r = addRival(g);
  r.stock.holders = { [r.id]: 50000, 0: 50000 };
  assert.equal(tender(g, 0, r.id, 0).ok, false);
  r.stock.holders = { 0: 100000 };
  assert.equal(tender(g, 0, r.id, r.id).ok, false);
  r.stock.holders = { [r.id]: 50000, 0: 50000 };
  g.cash = 1000;
  assert.match(tender(g, 0, r.id, r.id).error, /cash/i);
});

test('each railroad’s total share value is recorded month by month, from the start of the game', () => {
  const g = game();
  advance(g, 30 * 6);
  const r = addRival(g); // a later arrival
  advance(g, 30 * 12);
  const h = marketHistory(g);
  const mine = h.find(x => x.owner === 0), theirs = h.find(x => x.owner === r.id);
  assert.equal(mine.name, g.company);
  assert.ok(mine.values.length >= 17 && mine.values.length <= 19, `${mine.values.length} months`);
  assert.ok(theirs.values.length >= 11 && theirs.values.length <= 13, 'from when it arrived');
  assert.equal(theirs.from - mine.from, mine.values.length - theirs.values.length, 'aligned by month');
  assert.ok(Math.abs(mine.values.at(-1) - g.stock.price * g.stock.shares) < g.stock.shares * 0.01, 'price × shares');
});

test('a railroad taken over keeps its history up to the takeover', () => {
  const g = game();
  const r = addRival(g);
  advance(g, 30 * 3);
  r.stock.holders = { 0: 60000 };
  takeOver(g, r.id);
  advance(g, 30 * 3);
  const theirs = marketHistory(g).find(x => x.owner === r.id);
  assert.ok(theirs.values.length >= 2 && theirs.values.length <= 4);
  assert.equal(marketHistory(g).find(x => x.owner === 0).values.length >= 5, true);
});

test('book value counts what the railroad has built, at cost: building turns cash into assets', () => {
  const g = game();
  const before = bookValue(g);
  assert.equal(before, g.cash - g.bonds, 'at the start: cash less bonds');
  assert.ok(placeStation(g, 5, 5).ok);
  assert.ok(layTrack(g, findBuildPath(g.world, { x: 5, y: 5 }, { x: 20, y: 5 })).ok);
  assert.ok(placeStation(g, 20, 5).ok);
  assert.ok(buyTrain(g, availableLocos(g)[0].id, ['mail'], [0, 1]).ok);
  assert.ok(g.cash < 1e6 - 100000, 'money was spent');
  assert.equal(bookValue(g), before, 'and is all still there, as track, stations and a train');
});

test("a new rival's book value: its cash less its bonds", () => {
  const g = game();
  const r = addRival(g);
  assert.equal(bookValue(g, r.id), r.cash - r.bonds);
});

test("the share price heads for book value plus four years' profit, in the market's mood", () => {
  const g = game();
  const s = g.stock;
  assert.ok(Math.abs(fundamentalValue(g, 0) * s.shares - bookValue(g) * climate(g).shares) < 1, 'no profit yet: book value');
});

test('a rival buying into your railroad is news: at a quarter of your shares, and again at 40%', () => {
  const g = game();
  const r = addRival(g);
  r.cash = 0; // (not trading meanwhile)
  const warnings = () => g.news.filter(n => n.kind === 'threat').map(n => n.headline);
  g.stock.holders = { [r.id]: 20000 };
  advance(g, 30);
  assert.deepEqual(warnings(), [], 'a fifth: nothing yet');
  g.stock.holders = { [r.id]: 26000 };
  advance(g, 30);
  assert.deepEqual(warnings(), [`${r.name} buys into ${g.company}`]);
  assert.match(g.news.at(-1).body ?? g.news.find(n => n.kind === 'threat').body, /more than half.*president/);
  advance(g, 60);
  assert.equal(warnings().length, 1, 'once');
  g.stock.holders = { [r.id]: 41000 };
  advance(g, 30);
  assert.deepEqual(warnings(), [`${r.name} buys into ${g.company}`, 'Takeover threat!']);
  // sold down below a quarter and back: warned again
  g.stock.holders = { [r.id]: 10000 };
  advance(g, 30);
  g.stock.holders = { [r.id]: 27000 };
  advance(g, 30);
  assert.equal(warnings().length, 3, 'warned again after selling down');
  assert.equal(g.over, null);
});

test('the Finances button is marked while a rival holds a quarter of your shares, until you hold half yourself', () => {
  const g = game();
  const r = addRival(g), s = g.stock, me = String(YOU);
  s.holders = { [r.id]: s.shares * 0.2 };
  assert.equal(threatened(g), false, 'a fifth: not marked');
  s.holders = { [r.id]: s.shares * 0.3 };
  assert.equal(threatened(g), true, 'a quarter or more: marked');
  s.holders = { [r.id]: s.shares * 0.3, [me]: s.shares * 0.49 };
  assert.equal(threatened(g), true, 'you with less than half: still marked');
  s.holders = { [r.id]: s.shares * 0.3, [me]: s.shares * 0.5 };
  assert.equal(threatened(g), false, 'you with half: no one else can get more, so not marked');
});

// At least a tenth of a railroad's shares stays outside its treasury: a railroad cannot own (nearly) all of itself.
test('treasury stock: no more than 90% of the shares; the last tenth stays with other holders', () => {
  const g = game();
  g.cash = 1e8;
  g.stock.holders = { 0: 80000 };
  assert.ok(buyShares(g, 0, 0).ok, 'up to 90%');
  assert.equal(g.stock.holders[0], 90000);
  const cash = g.cash;
  const r = buyShares(g, 0, 0);
  assert.equal(r.ok, false);
  assert.match(r.error, /at least 10% of .* shares must stay outside its treasury/i);
  assert.equal(g.stock.holders[0], 90000, 'nothing bought');
  assert.equal(g.cash, cash, 'nothing paid');
  assert.ok(buyShares(g, 0, addRival(g).id).ok, 'other railroads’ stock as before');
});

test('nor by tender: a tender for shares of your own railroad that would leave less than a tenth outside is refused', () => {
  const g = game();
  g.cash = 1e8;
  const r = addRival(g), r2 = addRival(g);
  g.stock.holders = { 0: 70000, [r.id]: 25000, [r2.id]: 5000 };
  const no = tender(g, 0, 0, r.id);
  assert.equal(no.ok, false);
  assert.match(no.error, /10%/);
  assert.deepEqual(g.stock.holders, { 0: 70000, [r.id]: 25000, [r2.id]: 5000 }, 'nothing changed');
  assert.ok(tender(g, 0, 0, r2.id).ok, 'to 75%: fine');
});

test('a raided rival does not tender its way past 90% of itself either', () => {
  const g = game();
  const r = addRival(g), r2 = addRival(g);
  r.cash = 1e8; r2.cash = 0; // (r2 can't afford a raid of its own)
  r.stock.holders = { 0: 45000, [r.id]: 50000, [r2.id]: 5000 }; // a tender for yours would leave it 95% its own
  advance(g, 31);
  assert.equal(r.stock.holders[0], 45000, 'your shares stay yours');
  assert.equal(r.stock.holders[r.id], 50000);
});

test('taking over a rival that holds your stock: what would take your treasury past 90% goes back to the public', () => {
  const g = game();
  g.cash = 1e8;
  const r = addRival(g);
  r.stock.holders = { 0: 60000 };
  g.stock.holders = { 0: 80000, [r.id]: 20000 };
  assert.ok(takeOver(g, r.id).ok);
  assert.equal(g.stock.holders[0], 90000, 'up to 90% treasury');
  assert.equal(g.stock.holders[r.id], undefined, 'theirs no longer');
  assert.equal(floatOf(g.stock), 10000, 'the rest is the public’s');
});
