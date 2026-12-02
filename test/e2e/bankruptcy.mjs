// Borrowing to the limit, declaring bankruptcy, the stockholders' verdict and being thrown out, and a failing rival
// folding, as the player sees them: in Finances, the newspaper, the annual report and on the map.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await buildLine(p);
const row = label => p.evaluate(l => [...document.querySelectorAll('#modal .report tr')].find(tr => tr.cells[0]?.textContent.trim().startsWith(l))?.cells[1].textContent.trim() ?? null, label);

// 1. borrowing until the next bond would cost 9%
await p.evaluate(() => { const g = window.__game.game; g.economy.state = 'normal'; });
await p.click('#finance-btn');
await p.waitForSelector('#modal .finance');
assert.equal(await row('Stockholders'), null, 'no verdict before the end of the third year');
for (let i = 0; i < 10 && await p.isEnabled('#modal [data-issue]'); i++) await p.click('#modal [data-issue]');
assert.equal(await p.evaluate(() => { const g = window.__game.game; return g.bondList.length; }), 5, 'five bonds in normal times');
assert.equal(await p.isDisabled('#modal [data-issue]'), true);
assert.match(await p.textContent('#modal .finance'), /lend no more: a new bond would cost 9%/);
await p.screenshot({ path: 'shots/bankruptcy-1-limit.png' });

// 2. bankruptcy: asked first, then done
await p.click('#modal [data-bankrupt]');
assert.match(await p.textContent('#modal h1'), /Bankruptcy\?/);
assert.match(await p.textContent('#modal .takeover-confirm'), /cannot be undone/);
assert.ok(await p.locator('#modal [data-confirm-bankrupt].danger').count(), 'a red button: it cannot be undone');
await p.screenshot({ path: 'shots/bankruptcy-2-confirm.png' });
await p.click('#modal [data-cancel-bankrupt]');
assert.equal(await p.evaluate(() => { const g = window.__game.game; return g.bankruptcies; }), 0, 'cancelled: nothing happened');
await p.evaluate(() => { const g = window.__game.game; g.cash = 600000; });
await p.click('#modal [data-bankrupt]');
assert.equal(await row('Bonds repaid from the cash'), '1');
assert.equal(await row('Bonds cancelled: half of the rest'), '2');
await p.click('#modal [data-confirm-bankrupt]');
assert.deepEqual(await p.evaluate(() => { const g = window.__game.game; return [g.bankruptcies, g.bondList.length, g.stock.shares]; }), [1, 2, 100000]);
assert.match(await p.textContent('#modal .finance'), /no new track until every bond is repaid/);
await p.screenshot({ path: 'shots/bankruptcy-3-after.png' });
await p.click('#modal [data-close]');
await p.waitForSelector('#modal .headline');
assert.match(await p.textContent('#modal .headline'), /declares bankruptcy/, 'in the newspaper');
await closeModals(p);
// no new track meanwhile
const refused = await p.evaluate(() => { const { game: g, api } = window.__game; const s = api.stationsOf(g, 0)[0]; return api.layTrack(g, api.findBuildPath(g.world, s, { x: s.x + 4, y: s.y + 3 })); });
assert.match(refused.error ?? '', /bankruptcy/i);

// 3. the stockholders' verdict, in Finances and the annual report; angry: a warning; then thrown out
// (the share price follows the market month by month: what they remember of past prices decides whether it fell)
const toYearEnd = () => p.evaluate(() => { const { game: g, api } = window.__game; api.advance(g, (11 - g.date.month) * 30 + (31 - g.date.day)); });
await p.evaluate(() => { const g = window.__game.game; g.board = { mood: 2, prices: [90, 80, 70] }; g.cash = 5e6; });
await toYearEnd();
await p.waitForSelector('#modal h1');
await closeModals(p, { max: 10, wait: 200 });
assert.equal(await p.evaluate(() => { const g = window.__game.game; return g.board.mood; }), 3, 'angry now');
assert.ok(await p.evaluate(() => { const g = window.__game.game; return g.news.some(n => n.headline === 'Stockholders angry'); }), 'the newspaper warns');
assert.equal(await p.evaluate(() => { const g = window.__game.game; return g.reports.at(-1).mood; }), 3, 'in the annual report');
await p.click('#finance-btn');
await p.waitForSelector('#modal .finance');
assert.equal(await row('Stockholders'), 'Angry');
assert.match(await p.textContent('#modal .finance'), /throw you out/);
await p.screenshot({ path: 'shots/bankruptcy-4-angry.png' });
await p.click('#modal [data-close]');
await p.evaluate(() => { const g = window.__game.game; g.board.prices.push(999); }); // another year down
await toYearEnd();
assert.match(await p.evaluate(() => { const g = window.__game.game; return g.over?.reason ?? ''; }), /stockholders/);
for (let i = 0; i < 10 && !/thrown out/.test(await p.textContent('#modal .headline').catch(() => '')); i++) await closeModals(p, { max: 1, wait: 200 });
assert.match(await p.textContent('#modal .headline'), /thrown out/, 'the extra edition');
await p.screenshot({ path: 'shots/bankruptcy-5-thrown-out.png' });

// 4. a failing rival folds: off the map and the exchange
const p2 = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors2 = collectErrors(p2);
await p2.goto(PAGE);
await startGame(p2);
const before = await p2.evaluate(() => {
  const { game, api } = window.__game;
  api.advance(game, 200); // a rival appears
  const r = game.rivals[0];
  return { id: r.id, name: r.name, stations: api.stationsOf(game, r.id).length, track: game.world.trackOwner.filter(o => o === r.id).length };
});
assert.ok(before.stations >= 1, `${before.name} has stations`);
await closeModals(p2);
await p2.evaluate(id => { const { game, api } = window.__game; api.dissolveRival(game, game.rivals[id - 1]); }, before.id);
await p2.waitForSelector('#modal .headline');
assert.match(await p2.textContent('#modal .headline'), new RegExp(`${before.name}.*dissolved`));
await closeModals(p2);
await p2.waitForTimeout(600);
const after = await p2.evaluate(id => {
  const { game } = window.__game;
  return { stations: game.stations.filter(s => s.owner === id && !s.gone).length, track: game.world.trackOwner.filter(o => o === id).length };
}, before.id);
assert.deepEqual(after, { stations: 0, track: 0 }, 'off the map');
await p2.click('#finance-btn');
await p2.click('#modal [data-tab="stocks"]');
assert.doesNotMatch(await p2.textContent('#modal .report.stocks'), new RegExp(before.name), 'and off the exchange');

assert.deepEqual(errors, []);
assert.deepEqual(errors2, []);
await b.close();
console.log('bankruptcy ok');
