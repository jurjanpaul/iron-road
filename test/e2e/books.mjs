// The books: book value (what the railroad owns, track, stations and trains at cost, less what it owes)
// on the Company tab; book value and market value (all shares at the quoted price) side by side on the Stock market tab.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await buildLine(page);
const { book, market, cash, bonds } = await page.evaluate(() => {
  const { game, api } = window.__game;
  return { book: api.bookValue(game), market: game.stock.price * game.stock.shares, cash: game.cash, bonds: game.bonds };
});
const money = amount => '$' + Math.round(amount).toLocaleString('en-US');
const row = label => page.evaluate(label => [...document.querySelectorAll('#modal .report tr')].find(tr => tr.cells[0]?.textContent.trim().startsWith(label))?.cells[1].textContent.trim(), label);

await page.click('#finance-btn');
await page.waitForSelector('#modal .finance');
assert.equal(await row('Net worth'), undefined, 'no more "Net worth" that leaves out what was built');
assert.equal(await row('Book value'), money(book), 'Company tab: book value');
assert.ok(book - (cash - bonds) > 100000, `the line counts, not just cash less bonds: ${book}`);

await page.click('#modal [data-tab="stocks"]');
assert.equal(await row('Book value'), money(book), 'Stock market tab: book value');
assert.equal(await row('Market value'), money(market), 'and market value next to it');

assert.deepEqual(errors, []);
await browser.close();
console.log('books ok');
