// Europe, 1900: the extra large map in the browser. It starts in 1900 in pounds, with the engines
// of the day and the Continental Railway Journal; trains run and earn.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, tileOnScreen } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { map: 'eu' });
await closeModals(page);

const stats = () => page.evaluate(() => { const { game } = window.__game; return { year: game.date.year, map: game.world.region, w: game.world.w, h: game.world.h, cash: game.cash }; });
const at = await stats();
assert.deepEqual([at.year, at.map], [1900, 'eu']);
assert.ok(at.w > 270 && at.h > 245, `extra large: ${at.w}×${at.h}`);
// the Wadden islands north of Amsterdam: painted from their outlines, land-coloured in the middle
const wadden = await page.evaluate(() => {
  const { game, scene } = window.__game, ams = game.world.cities.find(city => city.name === 'Amsterdam');
  // an island's deepest point: the one farthest inside from its shore (a long thin island's average may be at sea)
  const centre = ring => {
    const xs = ring.map(point => point[0]), ys = ring.map(point => point[1]);
    let best = null, bd = -Infinity;
    for (let y = Math.min(...ys); y <= Math.max(...ys); y += 0.02) for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.02) {
      let inside = false, distance = Infinity;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [ax, ay] = ring[j], [bx, by] = ring[i];
        if ((by > y) !== (ay > y) && x < ((ax - bx) * (y - by)) / (ay - by) + bx) inside = !inside;
        const vx = bx - ax, vy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
        distance = Math.min(distance, Math.hypot(x - ax - t * vx, y - ay - t * vy));
      }
      if (inside && distance > bd) { bd = distance; best = [x, y]; }
    }
    return best;
  };
  const isles = game.world.islets.map(centre).filter(([x, y]) => y < ams.y - 3 && y > ams.y - 10 && Math.abs(x - ams.x - 3) < 6);
  scene.centerOn((ams.x + 3) * 32, (ams.y - 6) * 32, 3);
  return isles;
});
assert.ok(wadden.length >= 4, `Texel, Vlieland, Terschelling, Ameland (${wadden.length})`);
await page.waitForTimeout(800);
for (const [x, y] of wadden) {
  const pt = await tileOnScreen(page, { x, y }, { corner: true });
  const png = await page.screenshot({ clip: { x: pt.x - 2, y: pt.y - 2, width: 4, height: 4 } });
  const [red, green, blue] = await page.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const canvas = new OffscreenCanvas(4, 4), ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, 4, 4).data; const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; }
    return sum.map(value => value / 16);
  }, png.toString('base64'));
  assert.ok(green > blue + 20 && red > blue, `an island at ${x.toFixed(1)},${y.toFixed(1)}: ${[red, green, blue].map(Math.round)}`);
}
await page.screenshot({ path: 'shots/europe-wadden.png' });
// the Bosporus: open water between Constantinople and Asia Minor (the coastline has none at this scale)
const bosporus = await page.evaluate(() => {
  const { game, scene } = window.__game, world = game.world, city = world.cities.find(city => city.name === 'Constantinople');
  let best = null;
  for (let x = city.x + 1; x < city.x + 5 && !best; x++) if (world.terrain[(city.y - 1) * world.w + x] === 0 && world.terrain[(city.y - 1) * world.w + x + 2] !== 0) best = [x, city.y - 1];
  scene.centerOn((best[0] + 0.5) * 32, (best[1] + 0.5) * 32, 3);
  return best;
});
await page.waitForTimeout(800);
{
  const pt = await tileOnScreen(page, { x: bosporus[0], y: bosporus[1] });
  const png = await page.screenshot({ clip: { x: pt.x - 2, y: pt.y - 2, width: 4, height: 4 } });
  const [red, green, blue] = await page.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const canvas = new OffscreenCanvas(4, 4), ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, 4, 4).data; const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; }
    return sum.map(value => value / 16);
  }, png.toString('base64'));
  assert.ok(blue > red + 20 && blue > green, `the Bosporus at ${bosporus}: water-coloured (${[red, green, blue].map(Math.round)})`);
}
await page.screenshot({ path: 'shots/europe-bosporus.png' });

const cashText = await page.textContent('#cash');
assert.match(cashText, /^£/, `in pounds: ${cashText}`);
assert.ok(await page.evaluate(() => window.__game.game.world.cities.some(city => city.name === 'Paris')));

// a line and a train
const line = await buildLine(page, { ranges: [[8, 14]] });
assert.ok(line.train !== undefined, 'a train bought');

// at Play the train can be followed: while moving it covers about a square (in the US: 6 or 7) a real second
await page.click('[data-speed="1"]');
const moved = await page.evaluate(() => new Promise(done => {
  const train = window.__game.game.trains[0], t2 = train;
  const at = () => train.lengths.slice(0, train.seg).reduce((a, b) => a + b, 0) + train.segPos;
  // distance over time while it is moving (not while it stands at a station, nor a turnaround)
  let last = at(), lastT = performance.now(), dist = 0, time = 0;
  const start = lastT;
  (function tick() {
    const now = at(), stamp = performance.now(), step = Math.abs(now - last);
    if (t2.state === 'moving' && step > 0 && step < 20) { dist += step; time += (stamp - lastT) / 1000; }
    last = now; lastT = stamp;
    if (stamp - start < 4000) requestAnimationFrame(tick); else done(time > 1 ? dist / time : -1);
  })();
}));
await page.click('[data-speed="0"]');
assert.ok(moved > 0.3 && moved < 1.3, `squares a second at Play: ${moved.toFixed(2)}`);
console.log(`S 3 at Play: ${moved.toFixed(2)} squares a second`);

// the engines of 1900 in the Buy Train dialog
await page.keyboard.press('b');
await page.waitForSelector('.buy');
await page.click('.buy [data-pick-engine]');
const engines = await page.$$eval('.engines-pop [data-loco] .name', els => els.map(element => element.textContent));
await page.click('#modal [data-pick-close]');
assert.deepEqual(engines, ['S 3', 'de Glehn Atlantic']);
await closeModals(page);

// a year of running
await page.evaluate(() => window.__game.advance(window.__game.game, 360));
const after = await page.evaluate(() => window.__game.game.trains[0].revenueYear + window.__game.game.trains[0].lastYear?.revenue);
assert.ok(after > 0, `the train earns: ${after}`);

// the paper of the day
await closeModals(page); // the year's reports
await page.click('#news-btn');
assert.match(await page.textContent('#modal .masthead'), /Continental Railway Journal/);

await page.screenshot({ path: 'shots/europe.png' });
assert.deepEqual(errors, []);
await browser.close();
console.log('europe ok');
