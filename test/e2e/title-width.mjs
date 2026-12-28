// The start dialog: 800 pixels wide on a computer, and as wide as there is room for on a tablet or a phone. The page
// behind it the game's dark.
import assert from 'node:assert/strict';
import { PAGE, launch, collectErrors, aPhone } from '../browser.mjs';

const browser = await launch();
for (const [w, h, want, touch] of [[1440, 900, 800, false], [1024, 768, 800, true], [768, 1024, null, true], [390, 844, null, true]]) {
  const ctx = await browser.newContext(touch ? aPhone({ width: w, height: h, scale: 1 }) : { viewport: { width: w, height: h } });
  const page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(PAGE);
  await page.waitForSelector('.intro', { timeout: 90000 });
  await page.waitForTimeout(1200);
  const box = await page.$eval('.intro-sheet', element => element.getBoundingClientRect().width);
  if (want) assert.ok(Math.abs(box - want) <= 1, `${w} wide: the dialog ${box}, not ${want}`);
  else assert.ok(box <= w && box >= w - 48, `${w} wide: the dialog fills the screen less its margins (${box})`);
  if (w === 1440) await page.screenshot({ path: 'shots/title-width.png' });
  // the page itself the game's dark, its theme colour (Safari colours its bars from it): no sea blue round the map
  const bg = await page.evaluate(() => [document.documentElement, document.body].map(element => getComputedStyle(element).backgroundColor));
  const theme = await page.getAttribute('meta[name="theme-color"]', 'content');
  assert.equal(theme, '#1c1a16');
  // the page is dark from the very first paint (no white flash before the styles apply)
  assert.equal(await page.getAttribute('meta[name="color-scheme"]', 'content'), 'dark', `${w} wide: color-scheme dark`);
  assert.deepEqual(bg, ['rgb(28, 26, 22)', 'rgb(28, 26, 22)'], `${w} wide: the page's background`);
  assert.deepEqual(errors, []);
  await ctx.close();
}
await browser.close();
console.log('ok');
