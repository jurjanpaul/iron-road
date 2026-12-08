// Stock splits, as in the original: a railroad whose share price reached 100 (dollars, pounds or guilders) in the year
// splits its stock two for one at the year's end: twice the shares, every holder's too, each at half the price.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flatWorld } from '../src/world.js';
import { createGame, advance } from '../src/game.js';
import { buyShares, marketHistory, BLOCK } from '../src/stocks.js';
import { addRival } from '../src/rivals.js';

const game = () => createGame({ world: flatWorld(40, 20) });
const rich = g => { g.cash = 3e7; }; // book value far above 100 a share: the price climbs past it within the year

test('a share price that reached 100 in the year: two for one at its end, every holding doubled, the price halved', () => {
  const g = game();
  const r = addRival(g);
  assert.ok(buyShares(g, 0, 0).ok, 'treasury stock');
  r.cash = 1e6; assert.ok(buyShares(g, r.id, 0).ok, 'a rival holds some');
  rich(g);
  advance(g, 359); // to the last day of the year
  assert.ok(g.stock.price >= 100, `the price passed 100 (${g.stock.price.toFixed(1)})`);
  const p = g.stock.price, seen = g.news.length, held = { ...g.stock.holders };
  assert.ok(held[0] === BLOCK && held[r.id] >= BLOCK);
  advance(g, 1); // the year ends
  assert.equal(g.stock.shares, 200000);
  assert.deepEqual(g.stock.holders, Object.fromEntries(Object.entries(held).map(([k, n]) => [k, 2 * n])), 'every holding doubled');
  assert.ok(g.stock.price > p / 2 * 0.8 && g.stock.price < p / 2 * 1.2, `about half (${p.toFixed(1)} → ${g.stock.price.toFixed(1)})`);
  assert.ok(g.stock.prev > g.stock.price * 0.8 && g.stock.prev < g.stock.price * 1.2, 'last month’s price halved too: no ▼ for the split');
  const news = g.news.slice(seen);
  assert.ok(news.some(n => n.headline === `${g.company} stock splits two for one` && n.kind === 'split'), news.map(n => n.headline).join(' | '));
});

test('a price that reached 100 and fell back in the year: split all the same (as in the original)', () => {
  const g = game();
  rich(g);
  advance(g, 30 * 6);
  assert.ok(g.stock.price >= 100, 'past 100 by midsummer');
  g.cash = -3e7; // and then a ruinous half year
  advance(g, 30 * 5 + 29);
  assert.ok(g.stock.price < 100, `down again (${g.stock.price.toFixed(1)})`);
  advance(g, 1);
  assert.equal(g.stock.shares, 200000);
});

test('below 100 all year: no split; a split comes only at the end of a year the price reached 100', () => {
  const g = game();
  advance(g, 360 * 2);
  assert.equal(g.stock.shares, 100000, 'two ordinary years');
  rich(g);
  advance(g, 360);
  assert.ok(g.stock.shares >= 200000, 'split');
  g.cash = 0; g.bondList = [];
  advance(g, 360 * 2); // (it may split once more, while the price is still high early in the year)
  const shares = g.stock.shares;
  let top = 0;
  for (let m = 0; m < 12; m++) { advance(g, 30); if (m < 11) top = Math.max(top, g.stock.price); }
  assert.ok(top < 100, `below 100 all year (at most ${top.toFixed(1)})`);
  assert.equal(g.stock.shares, shares, 'no split');
});

test('the stockholders do not take a split for a fall: the prices they judge by are halved with it', () => {
  const g = game();
  rich(g);
  advance(g, 360);
  assert.equal(g.stock.shares, 200000);
  assert.equal(g.board.prices.at(-1), g.stock.price, 'the year-end price they keep, at the new price');
});

test('the share-value chart runs on through a split: price × shares, with no jump', () => {
  const g = game();
  rich(g);
  advance(g, 360);
  const v = marketHistory(g).find(x => x.owner === 0).values;
  assert.ok(Math.abs(v.at(-1) - g.stock.price * g.stock.shares) < g.stock.price * g.stock.shares * 0.01, 'the last month: price × shares');
  assert.ok(v.at(-1) / v.at(-2) > 0.8 && v.at(-1) / v.at(-2) < 1.25, `no jump (${Math.round(v.at(-2))} → ${Math.round(v.at(-1))})`);
});

test("a rival's stock splits too, with the news", () => {
  const g = game();
  const r = addRival(g);
  r.cash = 3e7;
  advance(g, 360);
  assert.equal(r.stock.shares, 200000);
  assert.ok(g.news.some(n => n.headline === `${r.name} stock splits two for one`));
});
