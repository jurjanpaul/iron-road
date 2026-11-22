// Watches a train being bought, pulled out of the station and reversing at the far end:
// no visible wagon may ever stand off the track. Saves a filmstrip for inspection.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
const errors = collectErrors(p);
p.on('console', m => m.text().startsWith('OFF') && console.log(m.text()));
await p.goto(PAGE);
await startGame(p, { pause: false });
const line = await buildLine(p, { ranges: [[7, 10], [10, 16]], cars: ['mail', 'passengers', 'passengers', 'passengers', 'mail', 'passengers'], zoom: 2.2 });
const info = { a: [line.a.x, line.a.y], c: [line.c.x, line.c.y], id: line.train };
await p.click('#speed [data-speed="1"]');
// distance from each visible vehicle's centre to the nearest drawn rail; more than 6px is off the track
const offTrack = () => p.evaluate(id => {
  const { game, scene, api: m } = window.__game;
  const w = game.world;
  const segDist = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
  const off = scene.vehicles(id).map((v, k) => ({ ...v, k })).filter(v => v.visible).filter(v => {
    const tx = Math.floor(v.x / 32), ty = Math.floor(v.y / 32);
    let best = Infinity;
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      const i = y * w.w + x;
      if (w.stationAt[i] >= 0) best = Math.min(best, Math.hypot(v.x - (x + 0.5) * 32, v.y - (y + 0.5) * 32));
      for (const piece of m.tilePieces(w.track[i] ?? 0)) { const pts = m.samplePiece(piece, x, y, 32, 12); for (let k = 1; k < pts.length; k++) best = Math.min(best, segDist(v.x, v.y, pts[k - 1], pts[k])); }
    }
    v.d = best;
    return best > 6;
  });
  if (off.length) { const v = scene._view(id); const t = game.trains[id]; console.log('OFF', JSON.stringify({ off: off.map(o => [o.k, (o.x / 32).toFixed(2), (o.y / 32).toFixed(2), o.d.toFixed(1)]), legStart: v.trail.legStart, len: v.trail.length, hb: v.trail.hiddenBefore, path: t.path, state: t.state, seg: t.seg })); }
  return off.length;
}, info.id);
let frame = 0, sawEmerging = false, sawFold = false;
const shot = async tag => p.screenshot({ path: `shots/trail-${String(frame++).padStart(2, '0')}-${tag}.png`, clip: { x: 0, y: 0, width: 640, height: 640 } });
// 1) departure: wagons appear one by one
for (let k = 0; k < 14; k++) {
  await p.waitForTimeout(140);
  assert.equal(await offTrack(), 0, 'no wagon off the track while leaving');
  const vis = await p.evaluate(id => window.__game.scene.vehicles(id).filter(v => v.visible).length, info.id);
  if (vis > 0 && vis < 8) sawEmerging = true;
  if (k % 3 === 0) await shot(`leave-${vis}`);
}
assert.ok(sawEmerging, 'saw a partly emerged train');
// 2) the far end: arrive, reverse, fold over
await p.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 2.2), info.c);
await p.waitForFunction(id => { const t = window.__game.game.trains[id]; return t.stopIdx === 1 && t.state === 'loading'; }, info.id, { timeout: 60000 });
const dismiss = async () => { while (await p.locator('#modal:not([hidden]) [data-close]').count()) { await p.click('#modal [data-close]', { noWaitAfter: true }); await p.waitForTimeout(100); } };
for (let k = 0; k < 24; k++) {
  await dismiss();
  await p.waitForTimeout(120);
  assert.equal(await offTrack(), 0, 'no wagon off the track while reversing');
  const t = await p.evaluate(id => { const t = window.__game.game.trains[id]; return { state: t.state, seg: t.seg }; }, info.id);
  if (t.state === 'moving') sawFold = true;
  if (k % 3 === 0) await shot(t.state);
}
assert.ok(sawFold, 'watched it depart again');
assert.deepEqual(errors, []);
console.log('trail ok');
await b.close();
