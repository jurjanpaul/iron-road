// Too little cash: what can't be paid for is greyed out, and the player is told why, in so many words; and as soon
// as the cash is there after all (or no longer), that shows at once, in dialogs too. Dialogs don't stop the clock,
// but for the Game menu.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, pickTrain, clickPast, tileOnScreen, setRoute, addWagon } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page, { console: true });
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page, { zoom: 1.3 });
const setCash = amount => page.evaluate(amount => { window.__game.game.cash = amount; }, amount);
const NOT_ENOUGH = /Not enough cash/;

// 1. Buy a Train
await setCash(20000);
await page.keyboard.press('b');
await page.waitForSelector('.buy');
await setRoute(page, [0, 1]);
assert.ok(await page.locator('.buy [data-buy]').isDisabled(), 'buy disabled');
assert.match(await page.textContent('.buy footer'), /Not enough cash: you have \$20,000/);
await page.screenshot({ path: 'shots/cash-1-buy.png' });
await setCash(5e6);
await page.waitForTimeout(400); // (no need to touch the dialog)
assert.ok(!(await page.locator('.buy [data-buy]').isDisabled()), 'enabled with the cash');
assert.doesNotMatch(await page.textContent('.buy footer'), NOT_ENOUGH);
await page.click('#modal [data-close]');

// 2. a refit that adds cars
await setCash(1000);
await pickTrain(page, line.train);
await page.click(`[data-edit="${line.train}"]`);
await page.waitForSelector('.buy');
await addWagon(page, 0, 'mail');
assert.ok(await page.locator('.buy [data-buy]').isDisabled(), 'apply disabled');
assert.match(await page.textContent('.buy footer'), NOT_ENOUGH);
await page.click('#modal [data-close]');

// 3. a station's upgrade and improvements
await page.evaluate(() => window.__game.selectStation?.(0));
await page.evaluate(() => { const { game, scene } = window.__game; const station = game.stations[0]; scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 1.3); });
await page.waitForTimeout(200);
const s0 = await tileOnScreen(page, await page.evaluate(() => window.__game.game.stations[0]));
await page.keyboard.press('i');
await page.mouse.click(s0.x, s0.y);
await page.waitForSelector('#context [data-upgrade]');
assert.ok(await page.locator('#context [data-upgrade]').isDisabled());
const panel = await page.textContent('#context');
assert.match(panel, /Not enough cash/, 'the upgrade says why');
assert.match(panel, /Hotel\s*\$100,000 · not enough cash/, 'and so does each improvement');
await page.screenshot({ path: 'shots/cash-2-station.png' });

// 4. a new station
await page.keyboard.press('s');
// a square of the line, away from both stations
const site = await page.evaluate(() => {
  const { game } = window.__game, world = game.world;
  for (let i = 0; i < world.track.length; i++) {
    const x = i % world.w, y = Math.floor(i / world.w);
    if (world.track[i] && world.industryAt[i] < 0 && game.stations.every(station => Math.max(Math.abs(station.x - x), Math.abs(station.y - y)) >= 3)) return { x, y };
  }
});
const sp = await tileOnScreen(page, site);
await page.mouse.move(sp.x, sp.y, { steps: 3 });
await page.mouse.click(sp.x, sp.y);
await page.waitForTimeout(200);
const count = await page.evaluate(() => window.__game.game.stations.length);
assert.equal(count, 2, 'no station built');
assert.match(await page.textContent('#toast') + await page.textContent('#context'), /Not enough cash: a Depot costs \$25,000, you have \$1,000/);
const siteOk = () => page.evaluate(() => window.__game.scene.catchment()?.ok);
assert.equal(await siteOk(), false, 'its area shown red');
await setCash(5e6);
await page.waitForTimeout(400);
assert.equal(await siteOk(), true, 'and as soon as the cash is there, not');
await setCash(1000);
await page.waitForTimeout(400);
assert.equal(await siteOk(), false, 'nor when it is gone again');

// 5. track
await page.keyboard.press('t');
await page.mouse.click(s0.x, s0.y);
await page.mouse.move(s0.x, s0.y + 200, { steps: 3 });
await page.mouse.click(s0.x, s0.y + 200);
await page.waitForTimeout(200);
assert.match(await page.textContent('#toast'), /Not enough cash: this track costs \$[\d,]+, you have \$1,000/);
await page.screenshot({ path: 'shots/cash-3-track.png' });
const affordable = () => page.evaluate(() => window.__game.scene.preview()?.affordable);
assert.equal(await affordable(), false, 'the route shown red');
await setCash(5e6);
await page.waitForTimeout(400);
assert.equal(await affordable(), true, 'yellow as soon as the cash is there');
await page.screenshot({ path: 'shots/cash-4-track-affordable.png' });
await setCash(1000);
await page.waitForTimeout(400);
assert.equal(await affordable(), false, 'red again when it is gone');
await page.keyboard.press('Escape');

// 6. the stock market says what there is to spend
await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
assert.match(await page.textContent('#modal'), /’s cash\s*\$1,000/);
const buyable = () => page.evaluate(() => [...document.querySelectorAll('#modal [data-buy]')].filter(button => !button.disabled).length);
assert.equal(await buyable(), 0, 'no stock to be bought');
await page.evaluate(() => { document.querySelector('#modal .fin-note').mark = 1; });
await setCash(5e6);
await page.waitForTimeout(1200);
assert.match(await page.textContent('#modal'), /’s cash\s*\$5,000,000/, 'the cash shown as it is now');
assert.ok(await buyable() > 0, 'and stock to be bought with it');
assert.equal(await page.evaluate(() => document.querySelector('#modal .fin-note').mark), 1, 'what did not change left alone (a chart being read, say)');
await page.screenshot({ path: 'shots/cash-5-stocks-live.png' });
await setCash(1000);
await page.waitForTimeout(1200);
assert.equal(await buyable(), 0, 'and none when the cash is gone');
await page.click('[data-tab="company"]');
await setCash(1234567);
await page.waitForTimeout(1200);
assert.match(await page.textContent('#modal'), /Cash\s*\$1,234,567/, 'the Company tab too');
await setCash(1000);
await page.click('#modal [data-close]');

// 7. the clock runs on with a dialog open (Buy a Train, Finances, Trains), but not with the Game menu
const today = () => page.evaluate(() => JSON.stringify(window.__game.game.date));
await page.evaluate(() => document.querySelector('#speed [data-speed="3"]')?.click() ?? document.querySelector('#speed [data-speed="2"]').click());
for (const [name, button] of [['Buy a Train', '#tools [data-tool="train"]'], ['Finances', '#finance-btn'], ['Trains', '#trains-btn']]) {
  await clickPast(page, button); // (news may come meanwhile)
  await page.waitForSelector('#modal:not([hidden])');
  const before = await today();
  await page.waitForTimeout(1500);
  assert.notEqual(await today(), before, `${name}: time goes on`);
  await page.click('#modal [data-close]');
}
await clickPast(page, '#game-btn');
await page.waitForSelector('.game-menu');
const before = await today();
await page.waitForTimeout(1500);
assert.equal(await today(), before, 'the Game menu: time stands still');
await page.click('#modal [data-close]');

assert.deepEqual(errors, []);
await browser.close();
console.log('cash ok');
