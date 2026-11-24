// The books: book value (what the railroad owns, track, stations and trains at cost, less what it owes)
// on the Company tab; book value and market value (all shares at the quoted price) side by side on the Stock market tab.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await buildLine(p);
const { book, market, cash, bonds } = await p.evaluate(() => {
  const { game, api } = window.__game;
  return { book: api.bookValue(game), market: game.stock.price * game.stock.shares, cash: game.cash, bonds: game.bonds };
});
const money = n => '$' + Math.round(n).toLocaleString('en-US');
const row = label => p.evaluate(l => [...document.querySelectorAll('#modal .report tr')].find(tr => tr.cells[0]?.textContent.trim().startsWith(l))?.cells[1].textContent.trim(), label);

await p.click('#finance-btn');
await p.waitForSelector('#modal .finance');
assert.equal(await row('Net worth'), undefined, 'no more "Net worth" that leaves out what was built');
assert.equal(await row('Book value'), money(book), 'Company tab: book value');
assert.ok(book - (cash - bonds) > 100000, `the line counts, not just cash less bonds: ${book}`);

await p.click('#modal [data-tab="stocks"]');
assert.equal(await row('Book value'), money(book), 'Stock market tab: book value');
assert.equal(await row('Market value'), money(market), 'and market value next to it');

assert.deepEqual(errors, []);
await b.close();
console.log('books ok');
