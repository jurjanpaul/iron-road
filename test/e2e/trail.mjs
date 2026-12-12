// Watches a train being bought, pulled out of the station and reversing at the far end:
// no visible wagon may ever stand off the track. Saves a filmstrip for inspection.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errors = collectErrors(page);
page.on('console', message => message.text().startsWith('OFF') && console.log(message.text()));
await page.goto(PAGE);
await startGame(page, { pause: false });
const line = await buildLine(page, { ranges: [[7, 10], [10, 16]], cars: ['mail', 'passengers', 'passengers', 'passengers', 'mail', 'passengers'], zoom: 2.2 });
const info = { from: [line.from.x, line.from.y], to: [line.to.x, line.to.y], id: line.train };
await page.click('#speed [data-speed="1"]');
// distance from each visible vehicle's centre to the nearest drawn rail; more than 6px is off the track
const offTrack = () => page.evaluate(id => {
  const { game, scene, api } = window.__game;
  const world = game.world;
  const segDist = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
  const off = scene.vehicles(id).map((vehicle, k) => ({ ...vehicle, k })).filter(vehicle => vehicle.visible).filter(vehicle => {
    const tx = Math.floor(vehicle.x / 32), ty = Math.floor(vehicle.y / 32);
    let best = Infinity;
    for (let y = ty - 1; y <= ty + 1; y++) for (let x = tx - 1; x <= tx + 1; x++) {
      const i = y * world.w + x;
      if (world.stationAt[i] >= 0) best = Math.min(best, Math.hypot(vehicle.x - (x + 0.5) * 32, vehicle.y - (y + 0.5) * 32));
      for (const piece of api.tilePieces(world.track[i] ?? 0)) { const pts = api.samplePiece(piece, x, y, 32, 12); for (let k = 1; k < pts.length; k++) best = Math.min(best, segDist(vehicle.x, vehicle.y, pts[k - 1], pts[k])); }
    }
    vehicle.distance = best;
    return best > 6;
  });
  if (off.length) { const view = scene._view(id); const train = game.trains[id]; console.log('OFF', JSON.stringify({ off: off.map(vehicle => [vehicle.k, (vehicle.x / 32).toFixed(2), (vehicle.y / 32).toFixed(2), vehicle.distance.toFixed(1)]), legStart: view.trail.legStart, len: view.trail.length, hb: view.trail.hiddenBefore, path: train.path, state: train.state, seg: train.seg })); }
  return off.length;
}, info.id);
let frame = 0, sawEmerging = false, sawFold = false;
const shot = async tag => page.screenshot({ path: `shots/trail-${String(frame++).padStart(2, '0')}-${tag}.png`, clip: { x: 0, y: 0, width: 640, height: 640 } });
// 1) departure: wagons appear one by one
for (let k = 0; k < 14; k++) {
  await page.waitForTimeout(140);
  assert.equal(await offTrack(), 0, 'no wagon off the track while leaving');
  const vis = await page.evaluate(id => window.__game.scene.vehicles(id).filter(vehicle => vehicle.visible).length, info.id);
  if (vis > 0 && vis < 8) sawEmerging = true;
  if (k % 3 === 0) await shot(`leave-${vis}`);
}
assert.ok(sawEmerging, 'saw a partly emerged train');
// 2) the far end: arrive, reverse, fold over
await page.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 2.2), info.to);
await page.waitForFunction(id => { const train = window.__game.game.trains[id]; return train.stopIdx === 1 && train.state === 'loading'; }, info.id, { timeout: 60000 });
const dismiss = () => closeModals(page, { wait: 100 }); // (and a Stop press slip: Later)
for (let k = 0; k < 24; k++) {
  await dismiss();
  await page.waitForTimeout(120);
  assert.equal(await offTrack(), 0, 'no wagon off the track while reversing');
  const seen = await page.evaluate(id => { const train = window.__game.game.trains[id]; return { state: train.state, seg: train.seg }; }, info.id);
  if (seen.state === 'moving') sawFold = true;
  if (k % 3 === 0) await shot(seen.state);
}
assert.ok(sawFold, 'watched it depart again');
assert.deepEqual(errors, []);
console.log('trail ok');
await browser.close();
