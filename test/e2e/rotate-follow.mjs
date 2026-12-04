// A phone turned to landscape and back: the map takes the size of its place again even when the browser's resize came
// before its layout had settled (as on an iPhone), and a train being followed is back in the middle.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage(), errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await closeModals(p);
// following the train, on its way
await p.evaluate(id => {
  const { game, advance } = window.__game, t = game.trains.find(t => t.id === id);
  for (let d = 0; d < 300 && !(t.state === 'moving' && t.seg >= 3); d += 0.05) advance(game, 0.05);
}, line.train);
await pickTrain(p, line.train);
await closeModals(p);
assert.equal(await p.evaluate(() => window.__game.ui.following()), line.train, 'following');
const fit = () => p.evaluate(() => {
  const host = document.getElementById('stage'), c = window.__game.scene.app.canvas.getBoundingClientRect();
  return { host: [host.clientWidth, host.clientHeight], canvas: [Math.round(c.width), Math.round(c.height)] };
});
// the place of the map changes size without the window saying so (its resize event came too early)
await p.evaluate(() => { document.getElementById('stage').style.right = '120px'; });
await p.waitForTimeout(600);
let f = await fit();
assert.deepEqual(f.canvas, f.host, 'the map fits its smaller place');
await p.evaluate(() => { document.getElementById('stage').style.right = ''; });
await p.waitForTimeout(600);
f = await fit();
assert.deepEqual(f.canvas, f.host, 'and its place again');
// turned to landscape and back
await p.setViewportSize({ width: 844, height: 390 });
await p.waitForTimeout(600);
await p.setViewportSize({ width: 390, height: 844 });
await p.waitForTimeout(800);
f = await fit();
assert.deepEqual(f.canvas, f.host, 'back in portrait: the map fits');
const head = await p.evaluate(id => { const { scene } = window.__game, h = scene.trainHead(id), v = scene.viewport(); return (h.x - v.x) / v.w; }, line.train);
assert.ok(Math.abs(head - 0.5) < 0.08, `the train back in the middle (${head.toFixed(2)} across)`);
assert.deepEqual(errors, []);
await b.close();
console.log('ok');
