// A train in focus is followed: through zooming in and out (buttons, wheel, pinch), until the map is dragged or
// tapped; tapping the focus box (top left) follows it again. In the Trains pop-up the drawing of a train does what
// its name does.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p, { cars: ['mail', 'passengers', 'coal'] });
await closeModals(p);
await p.evaluate(() => window.__game.scene.centerOn(0, 0, 1));
// focus the train through the drawing in the Trains pop-up
await p.tap('#trains-btn');
await p.tap(`#modal .train-list [data-train="${line.train}"] svg.train-art`);
assert.ok(await p.locator('#modal').isHidden(), 'the pop-up closed');
assert.equal(await p.textContent('#focus-kind'), 'Train', 'the train in focus');

await p.tap('#speed [data-speed="1"]');
// (how far the engine is from the middle of the part of the map in sight: below the top bar, above the panel)
const off = () => p.evaluate(() => {
  const { scene, game } = window.__game, h = scene.trainHead(game.trains[0].id), v = scene.viewport(), r = scene.app.canvas.getBoundingClientRect();
  const side = document.getElementById('side').getBoundingClientRect(), bar = document.querySelector('.clock').getBoundingClientRect();
  const top = Math.max(r.top, bar.bottom), bottom = side.left <= r.left + 1 && side.top > top + 40 ? Math.min(r.bottom, side.top) : r.bottom;
  const mx = v.x + v.w / 2, my = v.y + ((top + bottom) / 2 - r.top) / scene.view.z;
  return Math.hypot(h.x - mx, h.y - my) / 32;
});
const followed = async what => { await p.waitForTimeout(700); assert.ok(await off() < 1.5, `${what}: still following (${(await off()).toFixed(1)} squares off)`); };
await followed('focused');
const z = () => p.evaluate(() => window.__game.scene.view.z);
let z0 = await z();
await p.tap('#zoom-out');
assert.ok(await z() < z0, 'zoomed out');
await followed('zoomed out with the button');
z0 = await z();
const cdp = await ctx.newCDPSession(p);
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
await p.waitForTimeout(1200);
assert.ok(await off() > 3, `dragged away: no longer following (${(await off()).toFixed(1)})`);
assert.equal(await p.textContent('#focus-kind'), 'Train', 'still in focus');
// the focus box follows it again
await p.tap('#focus');
await followed('the focus box tapped');
await p.screenshot({ path: 'shots/follow.png' });
assert.deepEqual(errors, []);
await b.close();
console.log('follow ok');
