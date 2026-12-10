// The start dialog: 800 pixels wide on a computer, and as wide as there is room for on a tablet or a phone. The page
// behind it the game's dark.
import assert from 'node:assert/strict';
import { PAGE, launch, collectErrors } from '../browser.mjs';

const b = await launch();
for (const [w, h, want, touch] of [[1440, 900, 800, false], [1024, 768, 800, true], [768, 1024, null, true], [390, 844, null, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
  const p = await ctx.newPage(), errors = collectErrors(p);
  await p.goto(PAGE);
  await p.waitForSelector('.intro', { timeout: 90000 });
  await p.waitForTimeout(1200);
  const box = await p.$eval('.intro-sheet', e => e.getBoundingClientRect().width);
  if (want) assert.ok(Math.abs(box - want) <= 1, `${w} wide: the dialog ${box}, not ${want}`);
  else assert.ok(box <= w && box >= w - 48, `${w} wide: the dialog fills the screen less its margins (${box})`);
  if (w === 1440) await p.screenshot({ path: 'shots/title-width.png' });
  // the page itself the game's dark, its theme colour (Safari colours its bars from it): no sea blue round the map
  const bg = await p.evaluate(() => [document.documentElement, document.body].map(e => getComputedStyle(e).backgroundColor));
  const theme = await p.getAttribute('meta[name="theme-color"]', 'content');
  assert.equal(theme, '#1c1a16');
  // the page is dark from the very first paint (no white flash before the styles apply)
  assert.equal(await p.getAttribute('meta[name="color-scheme"]', 'content'), 'dark', `${w} wide: color-scheme dark`);
  assert.deepEqual(bg, ['rgb(28, 26, 22)', 'rgb(28, 26, 22)'], `${w} wide: the page's background`);
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('ok');
