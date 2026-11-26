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
