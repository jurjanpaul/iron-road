// Something going wrong: an error in a frame (here: the map's drawing, for a few frames running) or elsewhere on the page
// is caught, and the game runs on, paused. It becomes one news item (repeats counted), "Something went wrong", whose
// line opens a pop-up in plain words; its button copies the details as JSON (not shown on screen).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, buildStations, collectErrors } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const ids = await buildStations(p, 2);
await closeModals(p);
await p.evaluate(ids => { const { game, api } = window.__game; api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], ids); }, ids);
await p.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
await p.waitForTimeout(500);

// the drawing goes wrong, ten frames running
await p.evaluate(() => {
  const { scene } = window.__game, frame = scene.frame;
  let n = 0;
  scene.frame = (...a) => { if (n++ < 10) throw new Error('Drawing went wrong (a test)'); return frame(...a); };
});
await p.waitForFunction(() => window.__game.game.news.find(n => n.kind === 'error')?.details.count >= 10, null, { timeout: 30000 });
await p.waitForTimeout(300); // (and a frame or two more, drawn as before)
const reported = errors.filter(e => e.includes('Drawing went wrong'));
assert.ok(reported.length >= 10, 'each told the console (for tests)');
errors.length = 0;
const items = await p.evaluate(() => window.__game.game.news.filter(n => n.kind === 'error').map(n => ({ headline: n.headline, where: n.details.where, count: n.details.count })));
assert.deepEqual(items, [{ headline: 'Something went wrong', where: 'drawing', count: 10 }], 'one report, its repeats counted');
assert.equal(await p.getAttribute('#speed .on', 'data-speed'), '0', 'the game paused');

// its line in the ticker opens what to do
const line = p.locator('#ticker .tick.error');
assert.match(await line.textContent(), /Something went wrong/);
await line.click();
await p.waitForSelector('#modal:not([hidden]) .error-sheet');
const text = await p.textContent('#modal .error-sheet');
assert.match(text, /The game ran into a problem it didn't expect\. It is paused/);
assert.doesNotMatch(text, /Drawing went wrong|at |stack/i, 'no details on screen');
// where to report it: the report form, in a tab of its own; copy first, then paste them there
const report = await p.evaluate(() => { const a = document.querySelector('#modal .error-sheet a[data-report-error]'); return a && { href: a.href, target: a.target, rel: a.rel, text: a.textContent.trim() }; });
assert.deepEqual(report, { href: 'https://forms.gle/h3Bxnx5jJvw8CukX9', target: '_blank', rel: 'noopener', text: 'Report it' }, 'a link to the report form');
assert.match(text, /Copy the error details, then paste them into the report form/);
await p.screenshot({ path: 'shots/error-popup.png' });
await p.click('[data-copy-error]');
await p.waitForSelector('#modal .copy-note:not([hidden])');
assert.match(await p.textContent('#modal .copy-note'), /Copied/);
const details = JSON.parse(await p.evaluate(() => navigator.clipboard.readText()));
assert.equal(details.message, 'Drawing went wrong (a test)');
assert.equal(details.where, 'drawing');
assert.equal(details.count, 10);
assert.match(details.stack, /Drawing went wrong/);
assert.match(details.build, /^[0-9a-f]{7,}(\+changes)?$|^unknown/);
assert.ok(details.browser && details.screen && details.first && details.last);
assert.equal(details.game.trains.length, 1);
assert.ok(['state', 'route', 'seg', 'path'].every(k => k in details.game.trains[0]), 'each train: where it is and where it goes');
assert.ok('rateWars' in details.game && 'date' in details.game && 'cash' in details.game);
await p.click('#modal [data-close]');

// the game runs on when the player says so
const day = await p.evaluate(() => window.__game.game.day);
await p.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
await p.waitForTimeout(1200);
assert.ok(await p.evaluate(() => window.__game.game.day) > day, 'runs on');

// and in the back issues, its line opens the same
await p.click('#date');
await p.click('.news-log [data-error-news]');
await p.waitForSelector('#modal:not([hidden]) .error-sheet');
await p.click('#modal [data-close]');

// an error elsewhere on the page (a click, a timer): reported too, as its own
await p.evaluate(() => setTimeout(() => { throw new Error('A click went wrong (a test)'); }));
await p.waitForTimeout(400);
assert.deepEqual(await p.evaluate(() => window.__game.game.news.filter(n => n.kind === 'error').map(n => n.details.where)), ['drawing', 'page']);
assert.deepEqual(errors.filter(e => !e.includes('A click went wrong')), [], 'nothing else');
await b.close();
console.log('errors ok');
