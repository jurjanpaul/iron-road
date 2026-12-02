// On a computer, the top bar (date, speed, zoom, Game, ?) fits on the map at any width: beside the logo where there is
// room, under it where there is not; never under the panel, never over the logo.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
for (const width of [840, 900, 1024, 1180, 1280, 1440, 1920]) {
  const p = await b.newPage({ viewport: { width, height: 800 } }), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p);
  const r = await p.evaluate(() => {
    const box = q => document.querySelector(q).getBoundingClientRect();
    const c = box('.clock'), side = box('#side'), logo = box('.brand');
    return { clock: [c.left, c.top, c.right, c.bottom], side: side.left, logo: [logo.left, logo.top, logo.right, logo.bottom] };
  });
  const [cl, ct, cr, cb] = r.clock, [ll, lt, lr, lb] = r.logo;
  assert.ok(cr <= r.side - 8, `${width}px: the bar clear of the panel (${cr} vs ${r.side})`);
  assert.ok(cl >= 8, `${width}px: on the screen`);
  const overlaps = cl < lr && cr > ll && ct < lb && cb > lt;
  assert.ok(!overlaps, `${width}px: the bar clear of the logo`);
  assert.deepEqual(errors, []);
  await p.close();
}
await b.close();
console.log('hud-fit ok');
