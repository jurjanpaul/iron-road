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
assert.match(await p.textContent('#cash'), /^£/, 'in pounds');
assert.ok(await p.evaluate(() => window.__game.game.world.cities.some(c => c.name === 'Paris')));

// a line and a train
const line = await buildLine(p, { ranges: [[8, 14]] });
assert.ok(line.train !== undefined, 'a train bought');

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
