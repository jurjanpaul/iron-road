// Europe on a phone: too big for a phone's memory at full resolution, so the landscape is drawn at half
// resolution and stretched to size; on a computer it stays sharp. (A phone that runs out of memory simply
// reloads the page; this checks what the game asks of it.)
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const sizes = async p => p.evaluate(() => {
  const { terrain, game } = window.__game;
  const px = terrain.chunks.reduce((n, c) => n + c.canvas.width * c.canvas.height, 0);
  return { k: terrain.k, mb: Math.round((px * 4) / 1e6), full: game.world.w * game.world.h * 32 * 32, px, region: game.world.region };
});

// a phone
const phone = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const errors = collectErrors(phone);
await phone.goto(PAGE);
await startGame(phone, { map: 'eu' });
await closeModals(phone);
const p = await sizes(phone);
assert.equal(p.region, 'eu');
assert.equal(p.k, 0.5, 'drawn at half resolution');
assert.equal(p.px, p.full / 4, 'a quarter of the pixels');
assert.ok(p.mb < 100, `${p.mb} MB for the landscape`);
// stretched to full size: every piece, at 1/k, spans its share of the map exactly
const misfit = await phone.evaluate(() => {
  const { terrain } = window.__game;
  return terrain.chunks.filter(c => c.canvas.width / terrain.k !== c.tw * 32 || c.canvas.height / terrain.k !== c.th * 32).length;
});
assert.equal(misfit, 0, 'the landscape covers the map');
await phone.evaluate(() => { const { game, scene } = window.__game; const c = game.world.cities.find(c => c.name === 'Paris'); scene.centerOn((c.x + 0.5) * 32, (c.y + 0.5) * 32, 1); });
await phone.waitForTimeout(600);
await phone.screenshot({ path: 'shots/phone-europe.png' });
assert.deepEqual(errors, []);

// the US map on a phone, which fits: sharp as before
const us = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await us.goto(PAGE);
await startGame(us, { map: 'us' });
assert.equal((await sizes(us)).k, 1, 'the US map stays sharp on a phone');

// a computer: Europe sharp
const desk = await b.newPage({ viewport: { width: 1280, height: 800 } });
await desk.goto(PAGE);
await startGame(desk, { map: 'eu' });
assert.equal((await sizes(desk)).k, 1, 'sharp on a computer');

await b.close();
console.log('phone-europe ok');
