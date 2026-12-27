// Without a graphics card (no WebGL, no WebGPU: a robot's browser, or a very old computer): the map is drawn all the
// same, by the 2D canvas, looks as it does with one, and the game can be played on it, on the largest map too.
import assert from 'node:assert/strict';
import { PAGE, launch, launchWithoutGpu, startGame, collectErrors, clickTile, tileOnScreen, addStop, buildLine, closeModals } from '../browser.mjs';

const VIEW = { viewport: { width: 1200, height: 800 } };
const [withGpu, without] = await Promise.all([launch(), launchWithoutGpu()]);
async function open(browser, map) {
  const page = await browser.newPage(VIEW);
  page.errors = collectErrors(page);
  await page.goto(PAGE);
  await startGame(page, { map });
  await closeModals(page);
  return page;
}
const page = await open(without, 'small');
assert.deepEqual(await page.evaluate(async () => [...['webgl2', 'webgl'].map(kind => !!document.createElement('canvas').getContext(kind)), !!(await navigator.gpu?.requestAdapter())]), [false, false, false], 'really without');

// what the map shows, small (40 × 30 dots) and without its clouds (they drift at random), and how far two such pictures
// are apart (0–255, on average; or at most, in one place)
const look = page => page.evaluate(async () => {
  const { app } = window.__game.scene, small = document.createElement('canvas'), ctx = small.getContext('2d');
  small.width = 40; small.height = 30;
  const layers = app.stage.children[0].children; // (scene.js: … 'shadows', 'labels', 'fx', 'clouds', 'ui')
  layers.at(-2).renderable = layers.at(-5).renderable = false;
  await new Promise(resolve => requestAnimationFrame(resolve));
  app.renderer.render(app.stage);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(app.canvas, 0, 0, 40, 30);
  return [...ctx.getImageData(0, 0, 40, 30).data].filter((_, i) => i % 4 < 3);
});
const apart = (a, b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
const most = (a, b) => Math.max(...a.map((value, i) => Math.abs(value - b[i])));
const centre = (page, zoom) => page.evaluate(zoom => { const { game, scene } = window.__game, town = game.world.cities[0]; scene.centerOn((town.x + 0.5) * 32, (town.y + 0.5) * 32, zoom); }, zoom);

// ---------- it looks the same ----------
const other = await open(withGpu, 'small');
const line = await buildLine(page, { zoom: 1 });
assert.deepEqual(await buildLine(other, { zoom: 1 }), line);
for (const [zoom, name] of [[2.2, 'close'], [1, 'near'], [0.5, 'far']]) {
  for (const each of [page, other]) { await centre(each, zoom); await each.waitForTimeout(500); }
  const [seen, wanted] = [await look(page), await look(other)];
  await page.screenshot({ path: `shots/no-gpu-${name}.png` }); await other.screenshot({ path: `shots/no-gpu-${name}-with.png` });
  assert.ok(apart(wanted, wanted.map(() => 20)) > 40, 'a map, not a dark page');
  assert.ok(apart(seen, wanted) < 8, `${name}: as with a graphics card (${apart(seen, wanted).toFixed(1)} apart)`);
}
await other.close();

// ---------- it can be played ----------
// a station, track (its route shown first) and another station, by hand; a train bought and run until it has earned
const player = await open(without, 'small');
const [from, to] = await player.evaluate(({ from, to }) => { const { game, scene } = window.__game; game.cash = 5e6; scene.centerOn(((from.x + to.x) / 2 + 0.5) * 32, ((from.y + to.y) / 2 + 0.5) * 32, 1); return [from, to]; }, line);
await player.waitForTimeout(300);
await player.click('#tools [data-tool="depot"]'); await clickTile(player, from); await closeModals(player);
// (after a first station: laying track, from there)
await player.waitForTimeout(400);
const bare = await look(player);
assert.ok(most(bare, await look(player)) < 6, 'nothing else changes meanwhile');
const over = await tileOnScreen(player, to);
await player.mouse.move(over.x, over.y, { steps: 5 }); await player.waitForTimeout(400);
await player.screenshot({ path: 'shots/no-gpu-route.png' });
assert.ok(most(bare, await look(player)) > 15, `the surveyed route is drawn (${most(bare, await look(player))})`);
await player.screenshot({ path: 'shots/no-gpu-route.png' });
await player.mouse.click(over.x, over.y); await player.waitForTimeout(300);
await player.click('#tools [data-tool="depot"]'); await clickTile(player, to); await closeModals(player);
const stations = await player.evaluate(() => window.__game.game.stations.map(station => station.id));
assert.equal(stations.length, 2);
await player.click('#tools [data-tool="train"]');
for (const id of stations) await addStop(player, id);
await player.click('#modal [data-buy]');
await closeModals(player);
await player.click('#speed [data-speed="1"]');
await player.waitForTimeout(2500); await closeModals(player);
await player.screenshot({ path: 'shots/no-gpu-train.png' });
for (let i = 0; i < 120 && !(await player.evaluate(() => window.__game.game.trains[0].revenueTotal)); i++) { await player.waitForTimeout(500); await closeModals(player); }
assert.ok(await player.evaluate(() => window.__game.game.trains[0].revenueTotal) > 0, 'the train has earned');
// smooth enough: a robot's computer draws it all by itself
const frames = await player.evaluate(() => new Promise(done => { let count = 0; const start = performance.now(); (function next() { count++; if (performance.now() - start < 2000) requestAnimationFrame(next); else done(count / 2); })(); }));
assert.ok(frames > 8, `${frames} frames a second`);
// the landscape painted again where an industry opens: still there around it
await player.click('#speed [data-speed="0"]'); await closeModals(player);
await player.evaluate(() => { const { game, scene } = window.__game, { x, y } = game.world.industries[0]; scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1); });
await player.waitForTimeout(300);
const before = await look(player);
await player.evaluate(() => { const { game, scene } = window.__game; scene.openIndustry(game.world.industries[0]); });
await player.waitForTimeout(300);
assert.ok(apart(before, await look(player)) < 4, 'painted again as it was');
// and another game after it
await player.click('#game-btn'); await player.click('#modal [data-new]');
await startGame(player, { map: 'small' }); await closeModals(player);
assert.ok(apart(await look(player), bare.map(() => 20)) > 40, 'the next game has a map too');
await player.close();

// ---------- Europe ----------
const europe = await open(without, 'eu');
await buildLine(europe, { ranges: [[8, 16]], bigTown: true, zoom: 1 });
await europe.waitForTimeout(500);
assert.ok(apart(await look(europe), bare.map(() => 20)) > 40, 'Europe is drawn');
await europe.screenshot({ path: 'shots/no-gpu-europe.png' });
await europe.evaluate(() => { const { scene } = window.__game; scene.centerOn(scene.W / 2, scene.H / 2, 0.01); }); await europe.waitForTimeout(500);
await europe.screenshot({ path: 'shots/no-gpu-europe-far.png' });
assert.deepEqual([page.errors, player.errors, other.errors, europe.errors], [[], [], [], []]);
await Promise.all([withGpu.close(), without.close()]);
console.log(`no-gpu ok (${frames} frames a second)`);
