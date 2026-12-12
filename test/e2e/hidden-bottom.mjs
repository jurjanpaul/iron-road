// Phone: when the page reaches further down than the screen shows (as in an app that frames it), the panel folds to
// just below the tab and the cash on the part that is visible, measured as the game runs, and follows changes.
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
// the visible part, as the browser reports it: 24px less than the page
await ctx.addInitScript(() => {
  const vv = new EventTarget();
  let cut = 24;
  Object.defineProperties(vv, {
    height: { get: () => window.innerHeight - cut }, width: { get: () => window.innerWidth },
    offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, pageTop: { get: () => 0 }, pageLeft: { get: () => 0 }, scale: { get: () => 1 },
  });
  Object.defineProperty(window, 'visualViewport', { get: () => vv });
  window.__cut = height => { cut = height; vv.dispatchEvent(new Event('resize')); };
});
const page = await ctx.newPage(), errors = collectErrors(page);
await page.goto(PAGE);
await page.waitForSelector('.intro', { timeout: 60000 });
await page.tap('text=Begin');
await ready(page);
await page.waitForTimeout(500);
const gap = () => page.evaluate(() => (window.innerHeight - window.__cutNow()) - document.querySelector('#side .ledger').getBoundingClientRect().bottom);
await page.evaluate(() => { window.__cutNow = () => window.innerHeight - window.visualViewport.height; });
// (the panel's height eases into place: give it time to settle, also on a busy machine)
const near = async (what) => {
  await page.waitForFunction(() => { const space = (window.innerHeight - window.__cutNow()) - document.querySelector('#side .ledger').getBoundingClientRect().bottom; return space >= 0 && space <= 12; }, null, { timeout: 4000 }).catch(() => {});
  const space = await gap(); assert.ok(space >= 0 && space <= 12, `${what}: the tab and cash end just above the visible bottom (${space}px)`); };
await near('at the start');
// pulled up and back down again
const side = await page.evaluate(() => document.getElementById('side').getBoundingClientRect());
await page.evaluate(() => document.body.classList.contains('drawer-open'));
const drag = async (from, to) => {
  const cdp = await ctx.newCDPSession(page);
  const pt = y => [{ x: 195, y }];
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt(from + (to - from) * k / 8) });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
};
await drag(side.top + 4, side.top - 300);
await page.waitForTimeout(500);
assert.ok(await page.evaluate(() => document.body.classList.contains('drawer-open')), 'pulled up');
const h2 = await page.evaluate(() => document.getElementById('side').getBoundingClientRect().top);
await drag(h2 + 4, 840);
await page.waitForTimeout(500);
await near('pulled down again');
// the visible part changes (a bar comes or goes)
await page.evaluate(() => window.__cut(60));
await page.waitForTimeout(500);
await near('with more hidden');
await page.evaluate(() => window.__cut(0));
await page.waitForTimeout(500);
await near('with nothing hidden');
await page.screenshot({ path: 'shots/hidden-bottom.png' });
assert.deepEqual(errors, []);
await browser.close();
console.log('ok');
