// On a computer, the top bar (date, speed, zoom, Game, ?) fits on the map at any width: beside the logo where there is
// room, under it where there is not; never under the panel, never over the logo.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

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
  // the game-over banner, when it shows, clear of all three
  await p.evaluate(() => { const { game, api } = window.__game; const r = api.addRival(game); r.cash = 0; game.stock.holders = { [r.id]: 52000 }; api.advance(game, 30); });
  for (let i = 0; i < 8 && !(await p.$eval('#over-banner', e => !e.hidden)); i++) await closeModals(p, { max: 1, wait: 300 }); // (the warnings and the edition first)
  const ob = await p.$eval('#over-banner', e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
  const hits = ([l, t, rr, bb], [l2, t2, r2, b2]) => l < r2 && rr > l2 && t < b2 && bb > t2;
  assert.ok(!hits(ob, r.logo) && !hits(ob, r.clock) && ob[2] <= r.side - 8, `${width}px: the banner clear of the logo, the bar and the panel: ${ob.map(Math.round)}`);
  assert.deepEqual(errors, []);
  await p.close();
}
await b.close();
console.log('hud-fit ok');
