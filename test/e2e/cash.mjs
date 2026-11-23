// Too little cash: what can't be paid for is greyed out, and the player is told why, in so many words.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine } from '../browser.mjs';

const browser = await launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p, { console: true });
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p, { zoom: 1.3 });
const setCash = n => p.evaluate(n => { window.__game.game.cash = n; }, n);
const NOT_ENOUGH = /Not enough cash/;

// 1. Buy a Train
await setCash(20000);
await p.keyboard.press('b');
await p.waitForSelector('.buy');
await p.click('.stop[data-stop="0"]');
await p.click('.stop[data-stop="1"]');
assert.ok(await p.locator('.buy [data-buy]').isDisabled(), 'buy disabled');
assert.match(await p.textContent('.buy footer'), /Not enough cash: you have \$20,000/);
await p.screenshot({ path: 'shots/cash-1-buy.png' });
await setCash(5e6);
await p.click('.add-car[data-add="mail"]'); // any change redraws the dialog
assert.ok(!(await p.locator('.buy [data-buy]').isDisabled()), 'enabled with the cash');
assert.doesNotMatch(await p.textContent('.buy footer'), NOT_ENOUGH);
await p.click('#modal [data-close]');

// 2. a refit that adds cars
await setCash(1000);
await p.click(`#train-list [data-train="${line.train}"]`);
await p.click(`[data-edit="${line.train}"]`);
await p.waitForSelector('.buy');
await p.click('.add-car[data-add="mail"]');
assert.ok(await p.locator('.buy [data-buy]').isDisabled(), 'apply disabled');
assert.match(await p.textContent('.buy footer'), NOT_ENOUGH);
await p.click('#modal [data-close]');

// 3. a station's upgrade and improvements
await p.evaluate(() => window.__game.selectStation?.(0));
await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations[0]; scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 1.3); });
await p.waitForTimeout(200);
const s0 = await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations[0]; const v = scene.viewport(); const r = scene.app.canvas.getBoundingClientRect(); return { x: r.left + ((s.x + 0.5) * 32 - v.x) * scene.view.z, y: r.top + ((s.y + 0.5) * 32 - v.y) * scene.view.z }; });
await p.keyboard.press('i');
await p.mouse.click(s0.x, s0.y);
await p.waitForSelector('#context [data-upgrade]');
assert.ok(await p.locator('#context [data-upgrade]').isDisabled());
const panel = await p.textContent('#context');
assert.match(panel, /Not enough cash/, 'the upgrade says why');
assert.match(panel, /Hotel\s*\$100,000 · not enough cash/, 'and so does each improvement');
await p.screenshot({ path: 'shots/cash-2-station.png' });

// 4. a new station
await p.keyboard.press('s');
// a square of the line, away from both stations
const site = await p.evaluate(() => {
  const { game } = window.__game, w = game.world;
  for (let i = 0; i < w.track.length; i++) {
    const x = i % w.w, y = Math.floor(i / w.w);
    if (w.track[i] && w.industryAt[i] < 0 && game.stations.every(s => Math.max(Math.abs(s.x - x), Math.abs(s.y - y)) >= 3)) return { x, y };
  }
});
const sp = await p.evaluate(t => { const { scene } = window.__game; const v = scene.viewport(); const r = scene.app.canvas.getBoundingClientRect(); return { x: r.left + ((t.x + 0.5) * 32 - v.x) * scene.view.z, y: r.top + ((t.y + 0.5) * 32 - v.y) * scene.view.z }; }, site);
await p.mouse.move(sp.x, sp.y, { steps: 3 });
await p.mouse.click(sp.x, sp.y);
await p.waitForTimeout(200);
const n = await p.evaluate(() => window.__game.game.stations.length);
assert.equal(n, 2, 'no station built');
assert.match(await p.textContent('#toast') + await p.textContent('#context'), /Not enough cash: a Depot costs \$25,000, you have \$1,000/);

// 5. track
await p.keyboard.press('t');
await p.mouse.click(s0.x, s0.y);
await p.mouse.move(s0.x, s0.y + 200, { steps: 3 });
await p.mouse.click(s0.x, s0.y + 200);
await p.waitForTimeout(200);
assert.match(await p.textContent('#toast'), /Not enough cash: this track costs \$[\d,]+, you have \$1,000/);
await p.screenshot({ path: 'shots/cash-3-track.png' });
await p.keyboard.press('Escape');

// 6. the stock market says what there is to spend
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
assert.match(await p.textContent('#modal'), /’s cash\s*\$1,000/);

assert.deepEqual(errors, []);
await browser.close();
console.log('cash ok');
