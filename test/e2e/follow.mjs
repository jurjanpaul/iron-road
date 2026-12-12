// A train in focus is followed: through zooming in and out (buttons, wheel, pinch), until the map is dragged or
// tapped; tapping the focus box (top left) follows it again. In the Trains pop-up the drawing of a train does what
// its name does.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page, { cars: ['mail', 'passengers', 'coal'] });
await closeModals(page);
await page.evaluate(() => window.__game.scene.centerOn(0, 0, 1));
// focus the train through the drawing in the Trains pop-up
await page.tap('#trains-btn');
await page.tap(`#modal .train-list [data-train="${line.train}"] svg.train-art`);
assert.ok(await page.locator('#modal').isHidden(), 'the pop-up closed');
assert.equal(await page.textContent('#focus-kind'), 'Train', 'the train in focus');

await page.tap('#speed [data-speed="1"]');
// (how far the engine is from the middle of the part of the map in sight: below the top bar, above the panel)
const off = () => page.evaluate(() => {
  const { scene, game } = window.__game, head = scene.trainHead(game.trains[0].id), view = scene.viewport(), rect = scene.app.canvas.getBoundingClientRect();
  const side = document.getElementById('side').getBoundingClientRect(), bar = document.querySelector('.clock').getBoundingClientRect();
  const top = Math.max(rect.top, bar.bottom), bottom = side.left <= rect.left + 1 && side.top > top + 40 ? Math.min(rect.bottom, side.top) : rect.bottom;
  const mx = view.x + view.w / 2, my = view.y + ((top + bottom) / 2 - rect.top) / scene.view.z;
  return Math.hypot(head.x - mx, head.y - my) / 32;
});
const followed = async what => { await page.waitForTimeout(700); assert.ok(await off() < 1.5, `${what}: still following (${(await off()).toFixed(1)} squares off)`); };
await followed('focused');
const z = () => page.evaluate(() => window.__game.scene.view.z);
let z0 = await z();
await page.tap('#zoom-out');
assert.ok(await z() < z0, 'zoomed out');
await followed('zoomed out with the button');
z0 = await z();
const cdp = await ctx.newCDPSession(page);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
await touch('touchStart', [{ x: 120, y: 300, id: 1 }, { x: 270, y: 300, id: 2 }]);
for (let k = 1; k <= 5; k++) await touch('touchMove', [{ x: 120 + k * 12, y: 300, id: 1 }, { x: 270 - k * 12, y: 300, id: 2 }]);
await touch('touchEnd', []);
assert.ok(await z() < z0 * 0.8, `pinched out (${z0.toFixed(2)} → ${(await z()).toFixed(2)})`);
await followed('pinched out');

// a drag stops it
await touch('touchStart', [{ x: 200, y: 300, id: 1 }]);
for (let k = 1; k <= 8; k++) await touch('touchMove', [{ x: 200 + k * 25, y: 300 + k * 10, id: 1 }]);
await touch('touchEnd', []);
await page.waitForTimeout(1200);
assert.ok(await off() > 3, `dragged away: no longer following (${(await off()).toFixed(1)})`);
assert.equal(await page.textContent('#focus-kind'), 'Train', 'still in focus');
// the focus box follows it again
await page.tap('#focus');
await followed('the focus box tapped');
await page.screenshot({ path: 'shots/follow.png' });
assert.deepEqual(errors, []);
await browser.close();
console.log('follow ok');
