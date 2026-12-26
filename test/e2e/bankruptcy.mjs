// Borrowing to the limit, declaring bankruptcy, the stockholders' verdict and being thrown out, and a failing rival
// folding, as the player sees them: in Finances, the newspaper, the annual report and on the map.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await buildLine(page);
const row = label => page.evaluate(label => [...document.querySelectorAll('#modal .report tr')].find(tr => tr.cells[0]?.textContent.trim().startsWith(label))?.cells[1].textContent.trim() ?? null, label);

// 1. borrowing until the next bond would cost 9%
await page.evaluate(() => { const game = window.__game.game; game.economy.state = 'normal'; });
await page.click('#finance-btn');
await page.waitForSelector('#modal .finance');
assert.equal(await row('Stockholders'), null, 'no verdict before the end of the third year');
for (let i = 0; i < 10 && await page.isEnabled('#modal [data-issue]'); i++) await page.click('#modal [data-issue]');
assert.equal(await page.evaluate(() => { const game = window.__game.game; return game.bondList.length; }), 5, 'five bonds in normal times');
assert.equal(await page.isDisabled('#modal [data-issue]'), true);
assert.match(await page.textContent('#modal .finance'), /lend no more: a new bond would cost 9%/);
await page.screenshot({ path: 'shots/bankruptcy-1-limit.png' });

// 2. bankruptcy: asked first, then done
await page.click('#modal [data-bankrupt]');
assert.match(await page.textContent('#modal h1'), /Bankruptcy\?/);
assert.match(await page.textContent('#modal .takeover-confirm'), /cannot be undone/);
assert.ok(await page.locator('#modal [data-confirm-bankrupt].danger').count(), 'a red button: it cannot be undone');
await page.screenshot({ path: 'shots/bankruptcy-2-confirm.png' });
await page.click('#modal [data-cancel-bankrupt]');
assert.equal(await page.evaluate(() => { const game = window.__game.game; return game.bankruptcies; }), 0, 'cancelled: nothing happened');
await page.evaluate(() => { const game = window.__game.game; game.cash = 600000; });
await page.click('#modal [data-bankrupt]');
assert.equal(await row('Bonds repaid from the cash'), '1');
assert.equal(await row('Bonds cancelled: half of the rest'), '2');
await page.click('#modal [data-confirm-bankrupt]');
assert.deepEqual(await page.evaluate(() => { const game = window.__game.game; return [game.bankruptcies, game.bondList.length, game.stock.shares]; }), [1, 2, 100000]);
assert.match(await page.textContent('#modal .finance'), /no new track until every bond is repaid/);
await page.screenshot({ path: 'shots/bankruptcy-3-after.png' });
await page.click('#modal [data-close]');
await page.waitForSelector('#modal .headline');
assert.match(await page.textContent('#modal .headline'), /declares bankruptcy/, 'in the newspaper');
await closeModals(page);
// no new track meanwhile
const refused = await page.evaluate(() => { const { game, api } = window.__game; const station = api.stationsOf(game, 0)[0]; return api.layTrack(game, api.findBuildPath(game.world, station, { x: station.x + 4, y: station.y + 3 })); });
assert.match(refused.error ?? '', /bankruptcy/i);

// 3. the stockholders' verdict, in Finances and the annual report; angry: a warning; then thrown out
// (the share price follows the market month by month: what they remember of past prices decides whether it fell)
const toYearEnd = () => page.evaluate(() => { const { game, api } = window.__game; api.advance(game, (11 - game.date.month) * 30 + (31 - game.date.day)); });
await page.evaluate(() => { const game = window.__game.game; game.board = { mood: 2, prices: [90, 80, 70] }; game.cash = 5e6; });
await toYearEnd();
await page.waitForSelector('#modal h1');
await closeModals(page, { max: 10, wait: 200 });
assert.equal(await page.evaluate(() => { const game = window.__game.game; return game.board.mood; }), 3, 'angry now');
assert.ok(await page.evaluate(() => { const game = window.__game.game; return game.news.some(item => item.headline === 'Stockholders angry'); }), 'the newspaper warns');
assert.equal(await page.evaluate(() => { const game = window.__game.game; return game.reports.at(-1).mood; }), 3, 'in the annual report');
await page.click('#finance-btn');
await page.waitForSelector('#modal .finance');
assert.equal(await row('Stockholders'), 'Angry');
assert.match(await page.textContent('#modal .finance'), /throw you out/);
await page.screenshot({ path: 'shots/bankruptcy-4-angry.png' });
await page.click('#modal [data-close]');
await page.evaluate(() => { const game = window.__game.game; game.board.prices.push(999); }); // another year down
await toYearEnd();
assert.match(await page.evaluate(() => { const game = window.__game.game; return game.over?.reason ?? ''; }), /stockholders/);
for (let i = 0; i < 10 && !/thrown out/.test(await page.textContent('#modal .headline').catch(() => '')); i++) await closeModals(page, { max: 1, wait: 200 });
assert.match(await page.textContent('#modal .headline'), /thrown out/, 'the extra edition');
await page.screenshot({ path: 'shots/bankruptcy-5-thrown-out.png' });

// 4. a failing rival folds: off the map and the exchange
const p2 = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors2 = collectErrors(p2);
await p2.goto(PAGE);
await startGame(p2);
const before = await p2.evaluate(() => {
  const { game, api } = window.__game;
  api.advance(game, 200); // a rival appears
  const rival = game.rivals[0];
  return { id: rival.id, name: rival.name, stations: api.stationsOf(game, rival.id).length, track: game.world.trackOwner.filter(owner => owner === rival.id).length };
});
assert.ok(before.stations >= 1, `${before.name} has stations`);
await p2.waitForSelector('#modal .headline'); // (its arrival, on the front page: on a busy machine a moment later)
await closeModals(p2);
await p2.evaluate(id => { const { game, api } = window.__game; api.dissolveRival(game, game.rivals[id - 1]); }, before.id);
await p2.waitForSelector('#modal .headline');
assert.match(await p2.textContent('#modal .headline'), new RegExp(`${before.name}.*dissolved`));
await closeModals(p2);
await p2.waitForTimeout(600);
const after = await p2.evaluate(id => {
  const { game } = window.__game;
  return { stations: game.stations.filter(station => station.owner === id && !station.gone).length, track: game.world.trackOwner.filter(owner => owner === id).length };
}, before.id);
assert.deepEqual(after, { stations: 0, track: 0 }, 'off the map');
await p2.click('#finance-btn');
await p2.click('#modal [data-tab="stocks"]');
assert.doesNotMatch(await p2.textContent('#modal .report.stocks'), new RegExp(before.name), 'and off the exchange');

assert.deepEqual(errors, []);
assert.deepEqual(errors2, []);
await browser.close();
console.log('bankruptcy ok');
