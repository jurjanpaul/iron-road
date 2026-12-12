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
const newGame = () => createGame({ world: flatWorld(40, 20) });

test('every railroad starts with its stock all in public hands', () => {
  const game = newGame();
  const stock = stockOf(game, 0);
  assert.equal(stock.shares, 100000);
  assert.equal(stock.price, 5);
  assert.deepEqual(stock.holders, {});
  assert.equal(floatOf(stock), 100000);
});

test('your railroad buys treasury stock with its own cash, and can sell it again', () => {
  const game = newGame();
  const cash = game.cash, quote = buyCost(game.stock);
  assert.equal(quote, 55000, 'the broker takes 10% above the quoted price');
  assert.ok(buyShares(game, 0, 0).ok);
  assert.equal(game.stock.holders[0], BLOCK);
  assert.equal(game.cash, cash - quote, 'and charges what it quoted');
  assert.ok(game.stock.price > 5, 'demand lifts the price');
  const price = game.stock.price, c2 = game.cash, offer = sellProceeds(game.stock);
  assert.equal(offer, Math.round(BLOCK * price * 0.9), 'and pays 10% below it on a sale');
  assert.ok(sellShares(game, 0, 0).ok);
  assert.equal(game.stock.holders[0] ?? 0, 0);
  assert.equal(game.cash, c2 + offer);
  assert.ok(game.cash < cash, 'so a quick round trip is a loss');
  assert.ok(game.stock.price < price);
});

test("and buys a rival's stock the same way", () => {
  const game = newGame();
  const rival = addRival(game);
  assert.ok(buyShares(game, 0, rival.id).ok);
  assert.equal(rival.stock.holders[0], BLOCK);
  assert.ok(holdingsValue(game, 0) > 0, 'the holding counts as an asset');
});

test('no buying without the cash or the shares, no selling what you lack', () => {
  const game = newGame();
  game.cash = 1000;
  assert.match(buyShares(game, 0, 0).error, /cash/i);
  game.cash = 1e9;
  const rival = addRival(game);
  for (let k = 0; k < 10; k++) assert.ok(buyShares(game, 0, rival.id).ok);
  assert.match(buyShares(game, 0, rival.id).error, /no shares/i);
  assert.match(sellShares(newGame(), 0, 0).error, /enough/i);
});

test('whoever holds more than half controls a railroad', () => {
  const game = newGame();
  assert.equal(controller(game.stock), null);
  game.stock.holders[0] = 50001;
  assert.equal(controller(game.stock), '0');
});

test('prices drift towards what the railroad is worth, and profits lift them', () => {
  assert.ok(nextPrice(5, 10, 0.5) > 5);
  assert.ok(nextPrice(5, 2, 0.5) < 5);
  assert.ok(nextPrice(1, -50, 0.5) >= 0.5, 'never below 50 cents');
  const game = newGame();
  const start = game.stock.price;
  for (let month = 0; month < 12; month++) { game.cash += 150000; game.revenueTotal += 150000; game.ledger.revenue += 150000; advance(game, 30); }
  assert.ok(game.stock.price > start * 1.5, `price ${game.stock.price}`);
});

test('if a rival railroad buys a majority of yours, you are taken over and the game ends', () => {
  const game = newGame();
  const rival = addRival(game);
  game.stock.holders[rival.id] = 60000;
  advance(game, 31);
  assert.ok(game.over, 'game over');
  assert.match(game.over.reason, new RegExp(rival.name));
});

test('with a majority of a rival you can take it over: its railway becomes yours', () => {
  const game = newGame();
  const rival = addRival(game, { cash: 400000 });
  placeStation(game, 30, 10, rival.id);
  layTrack(game, findBuildPath(game.world, { x: 30, y: 10 }, { x: 36, y: 10 }, rival.id), rival.id);
  const cash = game.cash;
  assert.match(takeOver(game, rival.id).error, /majority/i);
  rival.stock.holders[0] = 60000;
  assert.ok(takeOver(game, rival.id).ok);
  assert.equal(game.stations[0].owner, 0, 'its station is yours');
  assert.equal(game.world.trackOwner[10 * 40 + 34], 0, 'its track is yours');
  assert.ok(game.cash > cash, 'its cash too');
  assert.equal(rival.active, false);
});

import { bookValue } from '../src/game.js';
import { tenderCost, tender, marketHistory } from '../src/stocks.js';

test("book value counts the stock a railroad holds in other railroads, at what selling it would fetch", () => {
  const game = newGame();
  const rival = addRival(game);
  const before = bookValue(game);
  buyShares(game, 0, rival.id); buyShares(game, 0, rival.id); // two blocks of a rival
  const held = liquidationValue(rival.stock, 20000);
  assert.equal(bookValue(game), game.cash - game.bonds + held, 'nothing built: cash less bonds, and the stock');
  assert.ok(held > 0 && bookValue(game) < before, 'the broker fee is lost, the rest is still worth something');
  // selling it all would fetch exactly that
  const cash = game.cash;
  sellShares(game, 0, rival.id); sellShares(game, 0, rival.id);
  assert.equal(game.cash - cash, held);
});

test('treasury stock is not an asset: buying it back lowers book value by what it cost', () => {
  const game = newGame();
  const before = bookValue(game), cash = game.cash;
  buyShares(game, 0, 0);
  assert.equal(bookValue(game), before - (cash - game.cash));
});

test('a tender offer is only possible once the public holds none of the stock', () => {
  const game = newGame();
  const rival = addRival(game);
  rival.stock.holders = { [rival.id]: 40000, 0: 30000 };
  assert.equal(tender(game, 0, rival.id, rival.id).ok, false, 'public shares are still for sale');
  rival.stock.holders = { [rival.id]: 50000, 0: 50000 };
  assert.equal(floatOf(rival.stock), 0);
  assert.ok(tender(game, 0, rival.id, rival.id).ok);
});

test("tendering buys all of one holder's shares at twice the market price", () => {
  const game = newGame();
  const rival = addRival(game), r2 = addRival(game);
  rival.stock.holders = { [rival.id]: 30000, [r2.id]: 30000, 0: 40000 };
  const price = rival.stock.price, cash = game.cash, theirs = r2.cash, its = rival.cash;
  assert.equal(tenderCost(rival.stock, r2.id), Math.round(30000 * price * 2));
  assert.ok(tender(game, 0, rival.id, r2.id).ok, 'from the other railroad');
  assert.equal(game.cash, cash - Math.round(30000 * price * 2));
  assert.equal(r2.cash, theirs + Math.round(30000 * price * 2), 'paid to the seller');
  assert.equal(rival.stock.holders[0], 70000);
  assert.equal(rival.stock.holders[r2.id], undefined);
  assert.ok(tender(game, 0, rival.id, rival.id).ok, 'and from its own treasury');
  assert.equal(rival.cash, its + Math.round(30000 * price * 2), 'treasury stock is paid into its own cash');
  assert.equal(rival.stock.holders[0], 100000, '100% of the railroad');
});

test('no tender for your own shares, for nothing, or without the cash', () => {
  const game = newGame();
  const rival = addRival(game);
  rival.stock.holders = { [rival.id]: 50000, 0: 50000 };
  assert.equal(tender(game, 0, rival.id, 0).ok, false);
  rival.stock.holders = { 0: 100000 };
  assert.equal(tender(game, 0, rival.id, rival.id).ok, false);
  rival.stock.holders = { [rival.id]: 50000, 0: 50000 };
  game.cash = 1000;
  assert.match(tender(game, 0, rival.id, rival.id).error, /cash/i);
});

test('each railroad’s total share value is recorded month by month, from the start of the game', () => {
  const game = newGame();
  advance(game, 30 * 6);
  const rival = addRival(game); // a later arrival
  advance(game, 30 * 12);
  const history = marketHistory(game);
  const mine = history.find(entry => entry.owner === 0), theirs = history.find(entry => entry.owner === rival.id);
  assert.equal(mine.name, game.company);
  assert.ok(mine.values.length >= 17 && mine.values.length <= 19, `${mine.values.length} months`);
  assert.ok(theirs.values.length >= 11 && theirs.values.length <= 13, 'from when it arrived');
  assert.equal(theirs.from - mine.from, mine.values.length - theirs.values.length, 'aligned by month');
  assert.ok(Math.abs(mine.values.at(-1) - game.stock.price * game.stock.shares) < game.stock.shares * 0.01, 'price × shares');
});

test('a railroad taken over keeps its history up to the takeover', () => {
  const game = newGame();
  const rival = addRival(game);
  advance(game, 30 * 3);
  rival.stock.holders = { 0: 60000 };
  takeOver(game, rival.id);
  advance(game, 30 * 3);
  const theirs = marketHistory(game).find(entry => entry.owner === rival.id);
  assert.ok(theirs.values.length >= 2 && theirs.values.length <= 4);
  assert.equal(marketHistory(game).find(entry => entry.owner === 0).values.length >= 5, true);
});

test('book value counts what the railroad has built, at cost: building turns cash into assets', () => {
  const game = newGame();
  const before = bookValue(game);
  assert.equal(before, game.cash - game.bonds, 'at the start: cash less bonds');
  assert.ok(placeStation(game, 5, 5).ok);
  assert.ok(layTrack(game, findBuildPath(game.world, { x: 5, y: 5 }, { x: 20, y: 5 })).ok);
  assert.ok(placeStation(game, 20, 5).ok);
  assert.ok(buyTrain(game, availableLocos(game)[0].id, ['mail'], [0, 1]).ok);
  assert.ok(game.cash < 1e6 - 100000, 'money was spent');
  assert.equal(bookValue(game), before, 'and is all still there, as track, stations and a train');
});

test("a new rival's book value: its cash less its bonds", () => {
  const game = newGame();
  const rival = addRival(game);
  assert.equal(bookValue(game, rival.id), rival.cash - rival.bonds);
});

test("the share price heads for book value plus four years' profit, in the market's mood", () => {
  const game = newGame();
  const stock = game.stock;
  assert.ok(Math.abs(fundamentalValue(game, 0) * stock.shares - bookValue(game) * climate(game).shares) < 1, 'no profit yet: book value');
});

test('a rival buying into your railroad is news: at a quarter of your shares, and again at 40%', () => {
  const game = newGame();
  const rival = addRival(game);
  rival.cash = 0; // (not trading meanwhile)
  const warnings = () => game.news.filter(item => item.kind === 'threat').map(item => item.headline);
  game.stock.holders = { [rival.id]: 20000 };
  advance(game, 30);
  assert.deepEqual(warnings(), [], 'a fifth: nothing yet');
  game.stock.holders = { [rival.id]: 26000 };
  advance(game, 30);
  assert.deepEqual(warnings(), [`${rival.name} buys into ${game.company}`]);
  assert.match(game.news.at(-1).body ?? game.news.find(item => item.kind === 'threat').body, /more than half.*president/);
  advance(game, 60);
  assert.equal(warnings().length, 1, 'once');
  game.stock.holders = { [rival.id]: 41000 };
  advance(game, 30);
  assert.deepEqual(warnings(), [`${rival.name} buys into ${game.company}`, 'Takeover threat!']);
  // sold down below a quarter and back: warned again
  game.stock.holders = { [rival.id]: 10000 };
  advance(game, 30);
  game.stock.holders = { [rival.id]: 27000 };
  advance(game, 30);
  assert.equal(warnings().length, 3, 'warned again after selling down');
  assert.equal(game.over, null);
});

test('the Finances button is marked while a rival holds a quarter of your shares, until you hold half yourself', () => {
  const game = newGame();
  const rival = addRival(game), stock = game.stock, me = String(YOU);
  stock.holders = { [rival.id]: stock.shares * 0.2 };
  assert.equal(threatened(game), false, 'a fifth: not marked');
  stock.holders = { [rival.id]: stock.shares * 0.3 };
  assert.equal(threatened(game), true, 'a quarter or more: marked');
  stock.holders = { [rival.id]: stock.shares * 0.3, [me]: stock.shares * 0.49 };
  assert.equal(threatened(game), true, 'you with less than half: still marked');
  stock.holders = { [rival.id]: stock.shares * 0.3, [me]: stock.shares * 0.5 };
  assert.equal(threatened(game), false, 'you with half: no one else can get more, so not marked');
});

// At least a tenth of a railroad's shares stays outside its treasury: a railroad cannot own (nearly) all of itself.
test('treasury stock: no more than 90% of the shares; the last tenth stays with other holders', () => {
  const game = newGame();
  game.cash = 1e8;
  game.stock.holders = { 0: 80000 };
  assert.ok(buyShares(game, 0, 0).ok, 'up to 90%');
  assert.equal(game.stock.holders[0], 90000);
  const cash = game.cash;
  const result = buyShares(game, 0, 0);
  assert.equal(result.ok, false);
  assert.match(result.error, /at least 10% of .* shares must stay outside its treasury/i);
  assert.equal(game.stock.holders[0], 90000, 'nothing bought');
  assert.equal(game.cash, cash, 'nothing paid');
  assert.ok(buyShares(game, 0, addRival(game).id).ok, 'other railroads’ stock as before');
});

test('nor by tender: a tender for shares of your own railroad that would leave less than a tenth outside is refused', () => {
  const game = newGame();
  game.cash = 1e8;
  const rival = addRival(game), r2 = addRival(game);
  game.stock.holders = { 0: 70000, [rival.id]: 25000, [r2.id]: 5000 };
  const no = tender(game, 0, 0, rival.id);
  assert.equal(no.ok, false);
  assert.match(no.error, /10%/);
  assert.deepEqual(game.stock.holders, { 0: 70000, [rival.id]: 25000, [r2.id]: 5000 }, 'nothing changed');
  assert.ok(tender(game, 0, 0, r2.id).ok, 'to 75%: fine');
});

test('a raided rival does not tender its way past 90% of itself either', () => {
  const game = newGame();
  const rival = addRival(game), r2 = addRival(game);
  rival.cash = 1e8; r2.cash = 0; // (r2 can't afford a raid of its own)
  rival.stock.holders = { 0: 45000, [rival.id]: 50000, [r2.id]: 5000 }; // a tender for yours would leave it 95% its own
  advance(game, 31);
  assert.equal(rival.stock.holders[0], 45000, 'your shares stay yours');
  assert.equal(rival.stock.holders[rival.id], 50000);
});

test('taking over a rival that holds your stock: what would take your treasury past 90% goes back to the public', () => {
  const game = newGame();
  game.cash = 1e8;
  const rival = addRival(game);
  rival.stock.holders = { 0: 60000 };
  game.stock.holders = { 0: 80000, [rival.id]: 20000 };
  assert.ok(takeOver(game, rival.id).ok);
  assert.equal(game.stock.holders[0], 90000, 'up to 90% treasury');
  assert.equal(game.stock.holders[rival.id], undefined, 'theirs no longer');
  assert.equal(floatOf(game.stock), 10000, 'the rest is the public’s');
});
