// On a computer, the top bar (date, speed, zoom, Game, ?) fits on the map at any width: beside the logo where there is
// room, under it where there is not; never under the panel, never over the logo.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const browser = await launch();
for (const width of [840, 900, 1024, 1180, 1280, 1440, 1920]) {
  const page = await browser.newPage({ viewport: { width, height: 800 } }), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page);
  const rect = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    const clock = box('.clock'), side = box('#side'), logo = box('.brand');
    return { clock: [clock.left, clock.top, clock.right, clock.bottom], side: side.left, logo: [logo.left, logo.top, logo.right, logo.bottom] };
  });
  const [cl, ct, cr, cb] = rect.clock, [ll, lt, lr, lb] = rect.logo;
  assert.ok(cr <= rect.side - 8, `${width}px: the bar clear of the panel (${cr} vs ${rect.side})`);
  assert.ok(cl >= 8, `${width}px: on the screen`);
  const overlaps = cl < lr && cr > ll && ct < lb && cb > lt;
  assert.ok(!overlaps, `${width}px: the bar clear of the logo`);
  // the game-over banner, when it shows, clear of all three
  await page.evaluate(() => { const { game, api } = window.__game; const rival = api.addRival(game); rival.cash = 0; game.stock.holders = { [rival.id]: 52000 }; api.advance(game, 30); });
  for (let i = 0; i < 8 && !(await page.$eval('#over-banner', element => !element.hidden)); i++) await closeModals(page, { max: 1, wait: 300 }); // (the warnings and the edition first)
  const ob = await page.$eval('#over-banner', element => { const rect = element.getBoundingClientRect(); return [rect.left, rect.top, rect.right, rect.bottom]; });
  const hits = ([left, top, right, bottom], [otherLeft, otherTop, otherRight, otherBottom]) => left < otherRight && right > otherLeft && top < otherBottom && bottom > otherTop;
  assert.ok(!hits(ob, rect.logo) && !hits(ob, rect.clock) && ob[2] <= rect.side - 8, `${width}px: the banner clear of the logo, the bar and the panel: ${ob.map(Math.round)}`);
  assert.deepEqual(errors, []);
  await page.close();
}
await browser.close();
console.log('hud-fit ok');
