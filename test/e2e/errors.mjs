// Something going wrong: an error in a frame (here: the map's drawing, for a few frames running) or elsewhere on the page
// is caught, and the game runs on, paused. It becomes one news item (repeats counted), "Something went wrong", whose
// line opens a pop-up in plain words; its button copies the details as JSON (not shown on screen).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, buildStations, collectErrors } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const ids = await buildStations(page, 2);
await closeModals(page);
await page.evaluate(ids => { const { game, api } = window.__game; api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], ids); }, ids);
await page.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
await page.waitForTimeout(500);

// the drawing goes wrong, ten frames running
await page.evaluate(() => {
  const { scene } = window.__game, frame = scene.frame;
  let calls = 0;
  scene.frame = (...args) => { if (calls++ < 10) throw new Error('Drawing went wrong (a test)'); return frame(...args); };
});
await page.waitForFunction(() => window.__game.game.news.find(item => item.kind === 'error')?.details.count >= 10, null, { timeout: 30000 });
await page.waitForTimeout(300); // (and a frame or two more, drawn as before)
const reported = errors.filter(message => message.includes('Drawing went wrong'));
assert.ok(reported.length >= 10, 'each told the console (for tests)');
errors.length = 0;
const items = await page.evaluate(() => window.__game.game.news.filter(item => item.kind === 'error').map(item => ({ headline: item.headline, where: item.details.where, count: item.details.count })));
assert.deepEqual(items, [{ headline: 'Something went wrong', where: 'drawing', count: 10 }], 'one report, its repeats counted');
assert.equal(await page.getAttribute('#speed .on', 'data-speed'), '0', 'the game paused');

// its line in the ticker opens what to do
const line = page.locator('#ticker .tick.error');
assert.match(await line.textContent(), /Something went wrong/);
await line.click();
await page.waitForSelector('#modal:not([hidden]) .error-sheet');
const text = await page.textContent('#modal .error-sheet');
assert.match(text, /The game ran into a problem it didn't expect\. It is paused/);
assert.doesNotMatch(text, /Drawing went wrong|at |stack/i, 'no details on screen');
// where to report it: the report form, in a tab of its own; copy first, then paste them there
const report = await page.evaluate(() => { const link = document.querySelector('#modal .error-sheet a[data-report-error]'); return link && { href: link.href, target: link.target, rel: link.rel, text: link.textContent.trim() }; });
assert.deepEqual(report, { href: 'https://forms.gle/h3Bxnx5jJvw8CukX9', target: '_blank', rel: 'noopener', text: 'Report it' }, 'a link to the report form');
assert.match(text, /Copy the error details, then paste them into the report form/);
await page.screenshot({ path: 'shots/error-popup.png' });
await page.click('[data-copy-error]');
await page.waitForSelector('#modal .copy-note:not([hidden])');
assert.match(await page.textContent('#modal .copy-note'), /Copied/);
const details = JSON.parse(await page.evaluate(() => navigator.clipboard.readText()));
assert.equal(details.message, 'Drawing went wrong (a test)');
assert.equal(details.where, 'drawing');
assert.equal(details.count, 10);
assert.match(details.stack, /Drawing went wrong/);
assert.match(details.build, /^[0-9a-f]{7,}(\+changes)?$|^unknown/);
assert.ok(details.browser && details.screen && details.first && details.last);
assert.equal(details.game.trains.length, 1);
assert.ok(['state', 'route', 'seg', 'path'].every(key => key in details.game.trains[0]), 'each train: where it is and where it goes');
assert.ok('rateWars' in details.game && 'date' in details.game && 'cash' in details.game);
await page.click('#modal [data-close]');

// the game runs on when the player says so
const day = await page.evaluate(() => window.__game.game.day);
await page.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
await page.waitForTimeout(1200);
assert.ok(await page.evaluate(() => window.__game.game.day) > day, 'runs on');

// and in the back issues, its line opens the same
await page.click('#date');
await page.click('.news-log [data-error-news]');
await page.waitForSelector('#modal:not([hidden]) .error-sheet');
await page.click('#modal [data-close]');

// an error elsewhere on the page (a click, a timer): reported too, as its own
await page.evaluate(() => setTimeout(() => { throw new Error('A click went wrong (a test)'); }));
await page.waitForTimeout(400);
assert.deepEqual(await page.evaluate(() => window.__game.game.news.filter(item => item.kind === 'error').map(item => item.details.where)), ['drawing', 'page']);
assert.deepEqual(errors.filter(message => !message.includes('A click went wrong')), [], 'nothing else');
await browser.close();
console.log('errors ok');
