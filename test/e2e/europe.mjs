// Europe, 1900: the extra large map in the browser. It starts in 1900 in pounds, with the engines
// of the day and the Continental Railway Journal; trains run and earn.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'eu' });
await closeModals(p);

const g = () => p.evaluate(() => { const { game } = window.__game; return { year: game.date.year, map: game.world.region, w: game.world.w, h: game.world.h, cash: game.cash }; });
const at = await g();
assert.deepEqual([at.year, at.map], [1900, 'eu']);
assert.ok(at.w > 270 && at.h > 245, `extra large: ${at.w}×${at.h}`);
// the Wadden islands north of Amsterdam: painted from their outlines, land-coloured in the middle
const wadden = await p.evaluate(() => {
  const { game, scene } = window.__game, ams = game.world.cities.find(c => c.name === 'Amsterdam');
  // an island's deepest point: the one farthest inside from its shore (a long thin island's average may be at sea)
  const centre = r => {
    const xs = r.map(p => p[0]), ys = r.map(p => p[1]);
    let best = null, bd = -Infinity;
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.02) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.02) {
      let inside = false, d = Infinity;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [ax, ay] = r[j], [bx, by] = r[i];
        if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
        const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
        d = Math.min(d, Math.hypot(x - ax - t * vx, y - ay - t * vy));
      }
      if (inside && d > bd) { bd = d; best = [x, y]; }
    }
    return best;
  };
  const isles = game.world.islets.map(centre).filter(([x, y]) => y < ams.y - 3 && y > ams.y - 10 && Math.abs(x - ams.x - 3) < 6);
  scene.centerOn((ams.x + 3) * 32, (ams.y - 6) * 32, 3);
  return isles;
});
assert.ok(wadden.length >= 4, `Texel, Vlieland, Terschelling, Ameland (${wadden.length})`);
await p.waitForTimeout(800);
for (const [x, y] of wadden) {
  const pt = await p.evaluate(([x, y]) => { const { scene } = window.__game; const v = scene.viewport(); return { x: (x * 32 - v.x) * scene.view.z, y: (y * 32 - v.y) * scene.view.z }; }, [x, y]);
  const png = await p.screenshot({ clip: { x: pt.x - 2, y: pt.y - 2, width: 4, height: 4 } });
  const [r, g, b] = await p.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(4, 4), ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, 4, 4).data; const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    return s.map(v => v / 16);
  }, png.toString('base64'));
  assert.ok(g > b + 20 && r > b, `an island at ${x.toFixed(1)},${y.toFixed(1)}: ${[r, g, b].map(Math.round)}`);
}
await p.screenshot({ path: 'shots/europe-wadden.png' });
// the Bosporus: open water between Constantinople and Asia Minor (the coastline has none at this scale)
const bosporus = await p.evaluate(() => {
  const { game, scene } = window.__game, w = game.world, c = w.cities.find(c => c.name === 'Constantinople');
  let best = null;
  for (let x = c.x + 1; x < c.x + 5 && !best; x++) if (w.terrain[(c.y - 1) * w.w + x] === 0 && w.terrain[(c.y - 1) * w.w + x + 2] !== 0) best = [x, c.y - 1];
  scene.centerOn((best[0] + 0.5) * 32, (best[1] + 0.5) * 32, 3);
  return best;
});
await p.waitForTimeout(800);
{
  const pt = await p.evaluate(([x, y]) => { const { scene } = window.__game; const v = scene.viewport(); return { x: ((x + 0.5) * 32 - v.x) * scene.view.z, y: ((y + 0.5) * 32 - v.y) * scene.view.z }; }, bosporus);
  const png = await p.screenshot({ clip: { x: pt.x - 2, y: pt.y - 2, width: 4, height: 4 } });
  const [r, g, b] = await p.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(4, 4), ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, 4, 4).data; const s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    return s.map(v => v / 16);
  }, png.toString('base64'));
  assert.ok(b > r + 20 && b > g, `the Bosporus at ${bosporus}: water-coloured (${[r, g, b].map(Math.round)})`);
}
await p.screenshot({ path: 'shots/europe-bosporus.png' });

const cashText = await p.textContent('#cash');
assert.match(cashText, /^£/, `in pounds: ${cashText}`);
assert.ok(await p.evaluate(() => window.__game.game.world.cities.some(c => c.name === 'Paris')));

// a line and a train
const line = await buildLine(p, { ranges: [[8, 14]] });
assert.ok(line.train !== undefined, 'a train bought');

// at Play the train can be followed: while moving it covers about a square (in the US: 6 or 7) a real second
await p.click('[data-speed="1"]');
const moved = await p.evaluate(() => new Promise(done => {
  const t = window.__game.game.trains[0], t2 = t;
  const at = () => t.lengths.slice(0, t.seg).reduce((a, b) => a + b, 0) + t.segPos;
  // distance over time while it is moving (not while it stands at a station, nor a turnaround)
  let last = at(), lastT = performance.now(), dist = 0, time = 0;
  const start = lastT;
  (function tick() {
    const now = at(), t = performance.now(), d = Math.abs(now - last);
    if (t2.state === 'moving' && d > 0 && d < 20) { dist += d; time += (t - lastT) / 1000; }
    last = now; lastT = t;
    if (t - start < 4000) requestAnimationFrame(tick); else done(time > 1 ? dist / time : -1);
  })();
}));
await p.click('[data-speed="0"]');
assert.ok(moved > 0.3 && moved < 1.3, `squares a second at Play: ${moved.toFixed(2)}`);
console.log(`S 3 at Play: ${moved.toFixed(2)} squares a second`);

// the engines of 1900 in the Buy Train dialog
await p.keyboard.press('b');
await p.waitForSelector('.buy');
const engines = await p.$$eval('.buy [data-loco] b', els => els.map(e => e.textContent));
assert.deepEqual(engines, ['S 3', 'de Glehn Atlantic']);
await closeModals(p);

// a year of running
await p.evaluate(() => window.__game.advance(window.__game.game, 360));
const after = await p.evaluate(() => window.__game.game.trains[0].revenueYear + window.__game.game.trains[0].lastYear?.revenue);
assert.ok(after > 0, `the train earns: ${after}`);

// the paper of the day
await closeModals(p); // the year's reports
await p.click('#news-btn');
assert.match(await p.textContent('#modal .masthead'), /Continental Railway Journal/);

await p.screenshot({ path: 'shots/europe.png' });
assert.deepEqual(errors, []);
await b.close();
console.log('europe ok');
