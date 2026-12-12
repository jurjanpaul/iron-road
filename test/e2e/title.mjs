// The title screen comes first; the land is only surveyed (the map generated) once Begin is clicked.
import assert from 'node:assert/strict';
import { PAGE, launch, collectErrors } from '../browser.mjs';
const b = await launch();
const p = await b.newPage({ viewport: { width: 1200, height: 860 } });
const errors = collectErrors(p);
let surveys = 0;
await p.exposeFunction('__surveyed', () => { surveys++; });
await p.addInitScript(() => new MutationObserver(() => {
  const l = document.getElementById('loading');
  if (l && !l.hidden && !l.dataset.seen) { l.dataset.seen = '1'; window.__surveyed(); }
  if (l && l.hidden) delete l.dataset.seen;
}).observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden'], childList: true }));
await p.goto(PAGE);

// 1. the title screen, with nothing surveyed yet
await p.waitForSelector('.intro', { timeout: 15000 });
assert.equal(await p.evaluate(() => !!window.__game), false, 'no game yet');
assert.equal(await p.locator('#loading').isHidden(), true, 'no surveying');
assert.equal(await p.locator('#stage canvas').count(), 0, 'no map drawn');
// the chosen map in the look for what is chosen: outlined, with a light wash
assert.match(await p.$eval('.map-option:has(input:checked)', e => getComputedStyle(e).boxShadow), /inset/, 'the chosen map outlined');
// every map with its starting year, in the order offered
assert.deepEqual(await p.$$eval('.map-option b', bs => bs.map(b => b.textContent)), ['Great Britain, 1828', 'Eastern United States, 1830', 'Europe, 1900', 'The Netherlands, 1839']);
assert.equal(await p.locator('#side').isVisible(), false, 'no game interface behind the title');
await p.waitForTimeout(600);
await p.screenshot({ path: 'shots/title-01.png' });
// the maps are a choice of one: radio buttons, in a group of their own
assert.equal(await p.locator('fieldset.maps input[type=radio][name=map]').count(), 4, 'a radio button for each map');
assert.match(await p.textContent('[data-map="eu"]'), /1900[\s\S]*computer/, 'Europe, from 1900: very large, for a computer');
assert.ok(await p.isChecked('[data-map="gb"] input'), 'Great Britain is chosen to begin with');
assert.equal(await p.getAttribute('.maps [data-map]:first-of-type', 'data-map'), 'gb', 'and comes first');
// the maps stacked, one under another, each as wide as the list
const boxes = await p.$$eval('.map-option', os => os.map(o => o.getBoundingClientRect().toJSON()));
const list = await p.$eval('.maps', e => e.getBoundingClientRect().width);
boxes.forEach((r, i) => {
  assert.ok(Math.abs(r.width - list) < 2, `map ${i} as wide as the list`);
  if (i) assert.ok(r.top >= boxes[i - 1].bottom - 1, `map ${i} under the one before`);
});
// each with its own outline, a decoration only, on the right
for (const id of ['gb', 'us', 'eu', 'nl']) {
  const o = p.locator(`[data-map="${id}"] svg.map-outline`);
  assert.equal(await o.count(), 1, `${id}: an outline`);
  assert.equal(await p.getAttribute(`[data-map="${id}"] .map-art`, 'aria-hidden'), 'true', `${id}: hidden from screen readers`);
  const [ob, mb] = [await o.boundingBox(), await p.locator(`[data-map="${id}"]`).boundingBox()];
  assert.ok(Math.abs(ob.x + ob.width - (mb.x + mb.width - 6)) < 2, `${id}: right-aligned`);
  assert.ok((await o.locator('path').getAttribute('d')).length > 500, `${id}: a real coastline`);
}
// the Netherlands' description without the credit (that is in the Help's credits)
assert.doesNotMatch(await p.textContent('[data-map="nl"]'), /OpenStreetMap/, 'no credit in the description');
assert.match(await p.textContent('[data-map="nl"]'), /Cadzand to Delfzijl/, 'from Cadzand to Delfzijl');
// with a picture to set the scene
assert.ok(await p.locator('.intro .intro-art > svg').isVisible(), 'an intro picture');
assert.ok((await p.locator('.intro .intro-art').boundingBox()).height > 120, 'of some size');
// a suggested company name, picked at random
const suggested = await p.inputValue('#company');
assert.match(suggested, /Railway$/, `a British name: ${suggested}`);

// 2. choosing a map or a name only records the choice; and nothing on the page jumps
// both maps are real places, chosen alike: no map name, no new-map button
assert.equal(await p.locator('#seed, #reroll, .seed').count(), 0, 'nothing about making up a map');
assert.match(await p.textContent('[data-map="us"]'), /Maine to Georgia/, 'the eastern United States: a real map too');
await p.click('[data-map="gb"]');
assert.ok(await p.isChecked('[data-map="gb"] input'), 'Great Britain chosen');
const layout = () => p.evaluate(() => ({ same: document.querySelector('.intro').dataset.mark === 'x', scroll: document.querySelector('#modal .sheet-body').scrollTop,
  begin: Math.round(document.querySelector('[data-begin]').getBoundingClientRect().top), maps: Math.round(document.querySelector('.maps').getBoundingClientRect().top) }));
await p.evaluate(() => { document.querySelector('.intro').dataset.mark = 'x'; document.querySelector('#modal .sheet-body').scrollTop = 80; });
await p.locator('[data-map="us"]').scrollIntoViewIfNeeded(); // (the click itself would otherwise scroll it into view)
const before = await layout();
await p.click('[data-map="us"]');
assert.deepEqual(await layout(), before, 'the page stays put: not redrawn, not scrolled, nothing moved');
assert.ok(await p.isChecked('[data-map="us"] input'), 'the Eastern United States chosen');
assert.match(await p.inputValue('#company'), /Rail ?[Rr]oad$/, 'the suggested name follows the map');
await p.click('[data-map="gb"]');
assert.equal(await p.inputValue('#company'), suggested, 'and back again: the same suggestion');
await p.click('[data-map="gb"]');
await p.fill('#company', 'Midland Iron Way');
await p.click('[data-map="us"]');
assert.equal(await p.inputValue('#company'), 'Midland Iron Way', 'the name survives picking another map');
assert.equal(surveys, 0, 'nothing surveyed yet');
assert.equal(await p.evaluate(() => !!window.__game), false);

// 3. Begin surveys the chosen map and starts the game
await p.click('text=Begin');
await p.waitForFunction(() => window.__game && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(surveys, 1, 'surveyed once');
assert.deepEqual(await p.evaluate(() => [window.__game.game.company, window.__game.game.world.region, window.__game.game.scenario.id]), ['Midland Iron Way', 'us', 'us']);
assert.ok(await p.evaluate(() => window.__game.game.world.cities.some(c => c.name === 'Philadelphia')), 'the real eastern United States');
const firstVary = await p.evaluate(() => window.__game.game.worldSpec.vary);
assert.ok(firstVary, 'this game has its own variation of town sizes and industry');
assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'straight into the game');
assert.equal(await p.locator('#side').isVisible(), true, 'the game interface is there');
await p.screenshot({ path: 'shots/title-02-game.png' });

// 4. save; New game… goes back to the title screen; Continue there loads the save
await p.click('#game-btn');
await p.click('[data-save]');
await p.waitForSelector('.game-menu .save-row');
await p.click('[data-new]');
await p.waitForSelector('.intro');
assert.equal(await p.evaluate(() => !!window.__game), false, 'the old game is gone');
assert.equal(surveys, 1, 'no surveying for the title screen');
assert.match(await p.textContent('.intro .save-row'), /Midland Iron Way/);
await p.click('[data-map="gb"]');
await p.click('text=Begin');
await p.waitForFunction(() => window.__game?.game.scenario.id === 'gb' && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(surveys, 2);
assert.ok(await p.evaluate(v => { const s = window.__game.game.worldSpec; return s.map === 'gb' && s.vary && s.vary !== v; }, firstVary), 'Great Britain, varied too, differently');
await p.click('#game-btn');
await p.click('[data-new]');
await p.waitForSelector('.intro');
await p.click('.intro [data-load]');
await p.waitForFunction(() => window.__game?.game.company === 'Midland Iron Way' && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'the saved game resumes');
assert.deepEqual(errors, []);
console.log('title ok');
// on a short window the start page scrolls as a whole: the sheet at full height, the scrollbar at the window's edge
{
  const q = await b.newPage({ viewport: { width: 1280, height: 600 } });
  await q.goto(PAGE); await q.waitForTimeout(600);
  const s = await q.evaluate(() => {
    const body = document.querySelector('.intro-sheet .sheet-body'), modal = document.getElementById('modal');
    return { inner: body.scrollHeight - body.clientHeight, sheetH: document.querySelector('.intro-sheet').getBoundingClientRect().height,
      outer: modal.scrollHeight - modal.clientHeight, overflow: getComputedStyle(modal).overflowY };
  });
  assert.equal(s.inner, 0, 'nothing scrolls inside the sheet');
  assert.ok(s.sheetH > 600, `the sheet at its full height (${s.sheetH})`);
  assert.ok(s.outer > 0 && s.overflow === 'auto', 'the screen behind it scrolls');
  // scrolled to the end, the Start button is reachable; at the top, the sheet starts on screen
  assert.ok(await q.evaluate(() => document.querySelector('.intro-sheet').getBoundingClientRect().top >= 0), 'the top on screen');
  await q.evaluate(() => { const m = document.getElementById('modal'); m.scrollTop = m.scrollHeight; });
  assert.ok(await q.isVisible('[data-begin]'));
  const r = await q.$eval('[data-begin]', e => e.getBoundingClientRect());
  assert.ok(r.bottom <= 600, 'the Begin button within the window');
  await q.close();
}
await b.close();

