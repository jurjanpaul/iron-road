// Stock splits, as in the original: a railroad whose share price reached 100 (dollars, pounds or guilders) in the year
// splits its stock two for one at the year's end: twice the shares, every holder's too, each at half the price.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { createGame, advance } from '../src/game.js';
import { buyShares, marketHistory, BLOCK } from '../src/stocks.js';
import { addRival } from '../src/rivals.js';

const newGame = () => createGame({ world: flatWorld(40, 20) });
const rich = game => { game.cash = 3e7; }; // book value far above 100 a share: the price climbs past it within the year

test('a share price that reached 100 in the year: two for one at its end, every holding doubled, the price halved', () => {
  const game = newGame();
  const rival = addRival(game);
  assert.ok(buyShares(game, 0, 0).ok, 'treasury stock');
  rival.cash = 1e6; assert.ok(buyShares(game, rival.id, 0).ok, 'a rival holds some');
  rich(game);
  advance(game, 359); // to the last day of the year
  assert.ok(game.stock.price >= 100, `the price passed 100 (${game.stock.price.toFixed(1)})`);
  const price = game.stock.price, seen = game.news.length, held = { ...game.stock.holders };
  assert.ok(held[0] === BLOCK && held[rival.id] >= BLOCK);
  advance(game, 1); // the year ends
  assert.equal(game.stock.shares, 200000);
  assert.deepEqual(game.stock.holders, Object.fromEntries(Object.entries(held).map(([owner, shares]) => [owner, 2 * shares])), 'every holding doubled');
  assert.ok(game.stock.price > price / 2 * 0.8 && game.stock.price < price / 2 * 1.2, `about half (${price.toFixed(1)} → ${game.stock.price.toFixed(1)})`);
  assert.ok(game.stock.prev > game.stock.price * 0.8 && game.stock.prev < game.stock.price * 1.2, 'last month’s price halved too: no ▼ for the split');
  const news = game.news.slice(seen);
  assert.ok(news.some(item => item.headline === `${game.company} stock splits two for one` && item.kind === 'split'), news.map(item => item.headline).join(' | '));
});

test('a price that reached 100 and fell back in the year: split all the same (as in the original)', () => {
  const game = newGame();
  rich(game);
  advance(game, 30 * 6);
  assert.ok(game.stock.price >= 100, 'past 100 by midsummer');
  game.cash = -3e7; // and then a ruinous half year
  advance(game, 30 * 5 + 29);
  assert.ok(game.stock.price < 100, `down again (${game.stock.price.toFixed(1)})`);
  advance(game, 1);
  assert.equal(game.stock.shares, 200000);
});

test('below 100 all year: no split; a split comes only at the end of a year the price reached 100', () => {
  const game = newGame();
  advance(game, 360 * 2);
  assert.equal(game.stock.shares, 100000, 'two ordinary years');
  rich(game);
  advance(game, 360);
  assert.ok(game.stock.shares >= 200000, 'split');
  game.cash = 0; game.bondList = [];
  advance(game, 360 * 2); // (it may split once more, while the price is still high early in the year)
  const shares = game.stock.shares;
  let top = 0;
  for (let month = 0; month < 12; month++) { advance(game, 30); if (month < 11) top = Math.max(top, game.stock.price); }
  assert.ok(top < 100, `below 100 all year (at most ${top.toFixed(1)})`);
  assert.equal(game.stock.shares, shares, 'no split');
});

test('the stockholders do not take a split for a fall: the prices they judge by are halved with it', () => {
  const game = newGame();
  rich(game);
  advance(game, 360);
  assert.equal(game.stock.shares, 200000);
  assert.equal(game.board.prices.at(-1), game.stock.price, 'the year-end price they keep, at the new price');
});

test('the share-value chart runs on through a split: price × shares, with no jump', () => {
  const game = newGame();
  rich(game);
  advance(game, 360);
  const values = marketHistory(game).find(entry => entry.owner === 0).values;
  assert.ok(Math.abs(values.at(-1) - game.stock.price * game.stock.shares) < game.stock.price * game.stock.shares * 0.01, 'the last month: price × shares');
  assert.ok(values.at(-1) / values.at(-2) > 0.8 && values.at(-1) / values.at(-2) < 1.25, `no jump (${Math.round(values.at(-2))} → ${Math.round(values.at(-1))})`);
});

test("a rival's stock splits too, with the news", () => {
  const game = newGame();
  const rival = addRival(game);
  rival.cash = 3e7;
  advance(game, 360);
  assert.equal(rival.stock.shares, 200000);
  assert.ok(game.news.some(item => item.headline === `${rival.name} stock splits two for one`));
});
