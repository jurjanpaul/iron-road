// The game is called Magnate of the Iron Road: on the title screen (set in three lines, fitting even a narrow phone),
// in the browser tab and in the box at the top left.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
for (const vp of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }]) {
  const ctx = await b.newContext(vp); const p = await ctx.newPage();
  const errors = collectErrors(p);
  await p.goto(PAGE);
  await p.waitForSelector('.game-title');
  assert.equal(await p.title(), 'Magnate of the Iron Road — a Railroad Tycoon tribute');
  assert.equal(await p.getAttribute('.game-title', 'aria-label'), 'Magnate of the Iron Road');
  assert.deepEqual(await p.$$eval('.game-title > span', s => s.map(e => e.textContent)), ['Magnate', 'of the', 'Iron Road']);
  const fit = await p.evaluate(() => {
    const sheet = document.querySelector('.intro').getBoundingClientRect();
    return [...document.querySelectorAll('.game-title > span')].map(s => { const r = s.getBoundingClientRect(); return r.left >= sheet.left - 1 && r.right <= sheet.right + 1; });
  });
  assert.ok(fit.every(Boolean), `the title fits the sheet at ${vp.viewport.width} px`);
  // Magnate and Iron Road as wide as each other (their text, not their boxes), in mixed case
  const [wm, wr] = await p.evaluate(() => ['.t-magnate', '.t-road'].map(q => { const r = document.createRange(); r.selectNodeContents(document.querySelector(`.game-title ${q}`)); return r.getBoundingClientRect().width; }));
  assert.ok(Math.abs(wm - wr) / wr < 0.05, `Magnate ${wm} and Iron Road ${wr} the same width`);
  assert.equal(await p.$eval('.game-title', e => getComputedStyle(e).textTransform), 'none', 'no capitals');
  assert.ok(!(await p.locator('.intro .year').count()), 'no year in the title');
  if (vp.viewport.width > 900) {
    await startGame(p);
    assert.deepEqual(await p.$$eval('.brand > span', s => s.map(e => e.textContent)), ['Magnate', 'of the Iron Road']);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('game-name ok');
