// Track and stations are redrawn only where they change (the whole network as one drawing grew to tens of megabytes
// of graphics memory on a crowded map, and a phone's Safari kept some of it on every change): laying a little track
// redraws a block or two, stations that did not change are not drawn again, and graphics memory does not creep.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'gb' });
await closeModals(p);
await buildLine(p);
await closeModals(p);
await p.evaluate(() => { window.__game.game.speed = 0; });
await p.waitForTimeout(300);
const counts = () => p.evaluate(() => window.__game.scene.redraws());
const before = await counts();
assert.ok(before.trackBlocks >= 1, 'the line drawn');
// a short spur from the line: the blocks it touches are drawn again, no others
const spur = await p.evaluate(() => {
  const { game: g, api: m } = window.__game, w = g.world, s = g.stations.find(s => s.owner === 0);
  g.cash = 1e7;
  for (const [dx, dy] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) {
    const path = m.findBuildPath(w, s, { x: s.x + dx, y: s.y + dy }, 0);
    if (path && m.layTrack(g, path, 0).ok) return true;
  }
  return false;
});
assert.ok(spur, 'a spur laid');
await p.waitForTimeout(400);
const after = await counts();
assert.ok(after.track - before.track >= 1 && after.track - before.track <= 4, `blocks redrawn: ${after.track - before.track}`);
assert.equal(after.stations, before.stations, 'no station drawn again');
// graphics memory: steady over repeated changes that leave the drawing as it was
const mb = () => p.evaluate(() => window.__game.held.buf / 1e6);
const m0 = await mb();
for (let k = 0; k < 8; k++) {
  await p.evaluate(() => { const { game: g, scene } = window.__game; g.trackVersion++; scene.redrawTrack(); scene.redrawStations(); });
  await p.waitForTimeout(150);
}
assert.ok(Math.abs(await mb() - m0) < 0.5, `buffers ${m0.toFixed(1)} → ${(await mb()).toFixed(1)} MB`);
assert.deepEqual(errors, []);
console.log('redraw ok');
await b.close();
