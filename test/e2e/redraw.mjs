// Track and stations are redrawn only where they change (the whole network as one drawing grew to tens of megabytes
// of graphics memory on a crowded map, and a phone's Safari kept some of it on every change): laying a little track
// redraws a block or two, stations that did not change are not drawn again, and graphics memory does not creep.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { map: 'gb' });
await closeModals(page);
await buildLine(page);
await closeModals(page);
await page.evaluate(() => { window.__game.game.speed = 0; });
await page.waitForTimeout(300);
const counts = () => page.evaluate(() => window.__game.scene.redraws());
const before = await counts();
assert.ok(before.trackBlocks >= 1, 'the line drawn');
// a short spur from the line: the blocks it touches are drawn again, no others
const spur = await page.evaluate(() => {
  const { game, api } = window.__game, world = game.world, station = game.stations.find(candidate => candidate.owner === 0);
  game.cash = 1e7;
  for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
    const path = api.findBuildPath(world, station, { x: station.x + dx, y: station.y + dy }, 0);
    if (path && api.layTrack(game, path, 0).ok) return true;
  }
  return false;
});
assert.ok(spur, 'a spur laid');
await page.waitForTimeout(400);
const after = await counts();
assert.ok(after.track - before.track >= 1 && after.track - before.track <= 4, `blocks redrawn: ${after.track - before.track}`);
assert.equal(after.stations, before.stations, 'no station drawn again');
// graphics memory: steady over repeated changes that leave the drawing as it was
const mb = () => page.evaluate(() => window.__game.held.buf / 1e6);
const m0 = await mb();
for (let k = 0; k < 8; k++) {
  await page.evaluate(() => { const { game, scene } = window.__game; game.trackVersion++; scene.redrawTrack(); scene.redrawStations(); });
  await page.waitForTimeout(150);
}
assert.ok(Math.abs(await mb() - m0) < 0.5, `buffers ${m0.toFixed(1)} → ${(await mb()).toFixed(1)} MB`);
assert.deepEqual(errors, []);
console.log('redraw ok');
await browser.close();
