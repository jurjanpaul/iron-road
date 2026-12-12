// A phone turned to landscape and back: the map takes the size of its place again even when the browser's resize came
// before its layout had settled (as on an iPhone), and a train being followed is back in the middle.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage(), errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page);
await closeModals(page);
// following the train, on its way
await page.evaluate(id => {
  const { game, advance } = window.__game, train = game.trains.find(candidate => candidate.id === id);
  for (let day = 0; day < 300 && !(train.state === 'moving' && train.seg >= 3); day += 0.05) advance(game, 0.05);
}, line.train);
await pickTrain(page, line.train);
await closeModals(page);
assert.equal(await page.evaluate(() => window.__game.ui.following()), line.train, 'following');
const fit = () => page.evaluate(() => {
  const host = document.getElementById('stage'), canvas = window.__game.scene.app.canvas.getBoundingClientRect();
  return { host: [host.clientWidth, host.clientHeight], canvas: [Math.round(canvas.width), Math.round(canvas.height)] };
});
// the place of the map changes size without the window saying so (its resize event came too early)
await page.evaluate(() => { document.getElementById('stage').style.right = '120px'; });
await page.waitForTimeout(600);
let fitted = await fit();
assert.deepEqual(fitted.canvas, fitted.host, 'the map fits its smaller place');
await page.evaluate(() => { document.getElementById('stage').style.right = ''; });
await page.waitForTimeout(600);
fitted = await fit();
assert.deepEqual(fitted.canvas, fitted.host, 'and its place again');
// turned to landscape and back
await page.setViewportSize({ width: 844, height: 390 });
await page.waitForTimeout(600);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(800);
fitted = await fit();
assert.deepEqual(fitted.canvas, fitted.host, 'back in portrait: the map fits');
const head = await page.evaluate(id => { const { scene } = window.__game, head = scene.trainHead(id), view = scene.viewport(); return (head.x - view.x) / view.w; }, line.train);
assert.ok(Math.abs(head - 0.5) < 0.08, `the train back in the middle (${head.toFixed(2)} across)`);
assert.deepEqual(errors, []);
await browser.close();
console.log('ok');
