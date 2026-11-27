// Too little cash: what can't be paid for is greyed out, and the player is told why, in so many words; and as soon
// as the cash is there after all (or no longer), that shows at once, in dialogs too. Dialogs don't stop the clock,
// but for the Game menu.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, pickTrain, closeModals } from '../browser.mjs';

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
await p.waitForTimeout(400); // (no need to touch the dialog)
assert.ok(!(await p.locator('.buy [data-buy]').isDisabled()), 'enabled with the cash');
assert.doesNotMatch(await p.textContent('.buy footer'), NOT_ENOUGH);
await p.click('#modal [data-close]');

// 2. a refit that adds cars
await setCash(1000);
await pickTrain(p, line.train);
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
const siteOk = () => p.evaluate(() => window.__game.scene.catchment()?.ok);
assert.equal(await siteOk(), false, 'its area shown red');
await setCash(5e6);
await p.waitForTimeout(400);
assert.equal(await siteOk(), true, 'and as soon as the cash is there, not');
await setCash(1000);
await p.waitForTimeout(400);
assert.equal(await siteOk(), false, 'nor when it is gone again');

// 5. track
await p.keyboard.press('t');
await p.mouse.click(s0.x, s0.y);
await p.mouse.move(s0.x, s0.y + 200, { steps: 3 });
await p.mouse.click(s0.x, s0.y + 200);
await p.waitForTimeout(200);
assert.match(await p.textContent('#toast'), /Not enough cash: this track costs \$[\d,]+, you have \$1,000/);
await p.screenshot({ path: 'shots/cash-3-track.png' });
const affordable = () => p.evaluate(() => window.__game.scene.preview()?.affordable);
assert.equal(await affordable(), false, 'the route shown red');
await setCash(5e6);
await p.waitForTimeout(400);
assert.equal(await affordable(), true, 'yellow as soon as the cash is there');
await p.screenshot({ path: 'shots/cash-4-track-affordable.png' });
await setCash(1000);
await p.waitForTimeout(400);
assert.equal(await affordable(), false, 'red again when it is gone');
await p.keyboard.press('Escape');

// 6. the stock market says what there is to spend
await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
assert.match(await p.textContent('#modal'), /’s cash\s*\$1,000/);
const buyable = () => p.evaluate(() => [...document.querySelectorAll('#modal [data-buy]')].filter(b => !b.disabled).length);
assert.equal(await buyable(), 0, 'no stock to be bought');
await p.evaluate(() => { document.querySelector('#modal .fin-note').mark = 1; });
await setCash(5e6);
await p.waitForTimeout(1200);
assert.match(await p.textContent('#modal'), /’s cash\s*\$5,000,000/, 'the cash shown as it is now');
assert.ok(await buyable() > 0, 'and stock to be bought with it');
assert.equal(await p.evaluate(() => document.querySelector('#modal .fin-note').mark), 1, 'what did not change left alone (a chart being read, say)');
await p.screenshot({ path: 'shots/cash-5-stocks-live.png' });
await setCash(1000);
await p.waitForTimeout(1200);
assert.equal(await buyable(), 0, 'and none when the cash is gone');
await p.click('[data-tab="company"]');
await setCash(1234567);
await p.waitForTimeout(1200);
assert.match(await p.textContent('#modal'), /Cash\s*\$1,234,567/, 'the Company tab too');
await setCash(1000);
await p.click('#modal [data-close]');

// 7. the clock runs on with a dialog open (Buy a Train, Finances, Trains), but not with the Game menu
const today = () => p.evaluate(() => JSON.stringify(window.__game.game.date));
await p.evaluate(() => document.querySelector('#speed [data-speed="3"]')?.click() ?? document.querySelector('#speed [data-speed="2"]').click());
for (const [name, open] of [['Buy a Train', () => p.keyboard.press('b')], ['Finances', () => p.click('#finance-btn')], ['Trains', () => p.click('#trains-btn')]]) {
  await closeModals(p, { max: 10, wait: 50 }); // (news that came meanwhile)
  await open();
  await p.waitForSelector('#modal:not([hidden])');
  const before = await today();
  await p.waitForTimeout(1500);
  assert.notEqual(await today(), before, `${name}: time goes on`);
  await p.click('#modal [data-close]');
}
await closeModals(p, { max: 10, wait: 50 });
await p.click('#game-btn');
await p.waitForSelector('.game-menu');
const before = await today();
await p.waitForTimeout(1500);
assert.equal(await today(), before, 'the Game menu: time stands still');
await p.click('#modal [data-close]');

assert.deepEqual(errors, []);
await browser.close();
console.log('cash ok');
