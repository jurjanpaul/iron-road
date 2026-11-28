// Europe on a phone: too big for a phone's memory at full resolution, so the landscape is drawn at half
// resolution and stretched to size; on a computer it stays sharp. (A phone that runs out of memory simply
// reloads the page; this checks what the game asks of it.)
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const sizes = async p => p.evaluate(() => {
  const { terrain, game } = window.__game;
  const px = terrain.chunks.reduce((n, c) => n + c.pw * c.ph, 0);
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
  return terrain.chunks.filter(c => c.pw / terrain.k !== c.tw * 32 || c.ph / terrain.k !== c.th * 32).length;
});
assert.equal(misfit, 0, 'the landscape covers the map');
// zoomed out, the coarse picture is sharp enough: nothing more is painted
await phone.waitForTimeout(500);
assert.equal(await phone.evaluate(() => window.__game.scene.sharpPieces().length), 0, 'zoomed out: no sharp pieces');

// zoomed in on a city, the pieces in view are painted sharp, a slice a frame (the view keeps moving smoothly)
const goTo = name => phone.evaluate(n => { const { game, scene } = window.__game; const c = game.world.cities.find(c => c.name === n); scene.centerOn((c.x + 0.5) * 32, (c.y + 0.5) * 32, 1); }, name);
await goTo('Paris');
await phone.waitForFunction(() => window.__game.scene.sharpPieces().length >= 2, null, { timeout: 30000 });
// each piece painted a slice at a time, over many frames, never in one go (timing frames themselves
// is unreliable on a busy machine; this is what keeps them short)
const spread = await phone.evaluate(() => window.__game.scene.sharpFrames());
assert.ok(spread.length >= 2 && Math.min(...spread) >= 4, `painted over several frames each: ${spread}`);
await phone.waitForTimeout(3000);
await phone.screenshot({ path: 'shots/phone-europe.png' });
const hashOf = `c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 61) h = (h * 31 + d[i]) >>> 0; return h; }`;
const phonePiece = await phone.evaluate(src => { const hash = eval(src); const s = window.__game.scene.sharpPieces()[0]; return { tx: s.tx, ty: s.ty, w: s.canvas.width, hash: hash(s.canvas) }; }, hashOf);
assert.equal(phonePiece.w, 1024, 'a sharp piece: full resolution');

// a tour of the continent: never more than 12 sharp pieces (the least recently seen are freed)
for (const name of ['Berlin', 'Vienna', 'Rome', 'Madrid', 'London', 'Warsaw', 'Moscow']) {
  await goTo(name);
  await phone.waitForTimeout(2500);
  const n = await phone.evaluate(() => window.__game.scene.sharpPieces().length);
  assert.ok(n >= 1 && n <= 12, `${name}: ${n} sharp pieces`);
}
assert.deepEqual(errors, []);

// the US map on a phone, which fits: sharp as before
const us = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await us.goto(PAGE);
await startGame(us, { map: 'us' });
assert.equal((await sizes(us)).k, 0.75, 'the US map, counted with the smaller copies kept for zooming out, is drawn at 0.75 on a phone');

// a computer: Europe sharp; and the phone's sharp piece is exactly the computer's piece (painted again: the
// landscape's pictures are not kept once on the GPU)
const desk = await b.newPage({ viewport: { width: 1280, height: 800 } });
await desk.goto(PAGE);
await startGame(desk, { map: 'eu' });
assert.equal((await sizes(desk)).k, 1, 'sharp on a computer');
const deskHash = await desk.evaluate(([src, tx, ty]) => { const hash = eval(src); const { terrain } = window.__game; return hash(terrain.repaint(terrain.chunks.find(c => c.tx === tx && c.ty === ty))); }, [hashOf, phonePiece.tx, phonePiece.ty]);
assert.equal(phonePiece.hash, deskHash, 'the same picture, pixel for pixel');

await b.close();
console.log('phone-europe ok');
