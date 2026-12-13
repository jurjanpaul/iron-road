// The title screen comes first; the land is only surveyed (the map generated) once Begin is clicked.
import assert from 'node:assert/strict';
import { PAGE, launch, collectErrors } from '../browser.mjs';
const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
const errors = collectErrors(page);
let surveys = 0;
await page.exposeFunction('__surveyed', () => { surveys++; });
await page.addInitScript(() => new MutationObserver(() => {
  const loading = document.getElementById('loading');
  if (loading && !loading.hidden && !loading.dataset.seen) { loading.dataset.seen = '1'; window.__surveyed(); }
  if (loading && loading.hidden) delete loading.dataset.seen;
}).observe(document, { subtree: true, attributes: true, attributeFilter: ['hidden'], childList: true }));
await page.goto(PAGE);

// 1. the title screen, with nothing surveyed yet
await page.waitForSelector('.intro', { timeout: 15000 });
assert.equal(await page.evaluate(() => !!window.__game), false, 'no game yet');
assert.equal(await page.locator('#loading').isHidden(), true, 'no surveying');
assert.equal(await page.locator('#stage canvas').count(), 0, 'no map drawn');
// the chosen map in the look for what is chosen: outlined, with a light wash
assert.match(await page.$eval('.map-option:has(input:checked)', element => getComputedStyle(element).boxShadow), /inset/, 'the chosen map outlined');
// every map with its starting year, in the order offered
assert.deepEqual(await page.$$eval('.map-option b', bs => bs.map(button => button.textContent)), ['Great Britain, 1828', 'Eastern United States, 1830', 'Europe, 1900', 'The Netherlands, 1839']);
assert.equal(await page.locator('#side').isVisible(), false, 'no game interface behind the title');
await page.waitForTimeout(600);
await page.screenshot({ path: 'shots/title-01.png' });
// the maps are a choice of one: radio buttons, in a group of their own
assert.equal(await page.locator('fieldset.maps input[type=radio][name=map]').count(), 4, 'a radio button for each map');
assert.match(await page.textContent('[data-map="eu"]'), /1900[\s\S]*computer/, 'Europe, from 1900: very large, for a computer');
assert.ok(await page.isChecked('[data-map="gb"] input'), 'Great Britain is chosen to begin with');
assert.equal(await page.getAttribute('.maps [data-map]:first-of-type', 'data-map'), 'gb', 'and comes first');
// the maps stacked, one under another, each as wide as the list
const boxes = await page.$$eval('.map-option', os => os.map(outline => outline.getBoundingClientRect().toJSON()));
const list = await page.$eval('.maps', element => element.getBoundingClientRect().width);
boxes.forEach((rect, i) => {
  assert.ok(Math.abs(rect.width - list) < 2, `map ${i} as wide as the list`);
  if (i) assert.ok(rect.top >= boxes[i - 1].bottom - 1, `map ${i} under the one before`);
});
// each with its own outline, a decoration only, on the right
for (const id of ['gb', 'us', 'eu', 'nl']) {
  const outline = page.locator(`[data-map="${id}"] svg.map-outline`);
  assert.equal(await outline.count(), 1, `${id}: an outline`);
  assert.equal(await page.getAttribute(`[data-map="${id}"] .map-art`, 'aria-hidden'), 'true', `${id}: hidden from screen readers`);
  const [ob, mb] = [await outline.boundingBox(), await page.locator(`[data-map="${id}"]`).boundingBox()];
  assert.ok(Math.abs(ob.x + ob.width - (mb.x + mb.width - 6)) < 2, `${id}: right-aligned`);
  assert.ok((await outline.locator('path').getAttribute('d')).length > 500, `${id}: a real coastline`);
}
// the Netherlands' description without the credit (that is in the Help's credits)
assert.doesNotMatch(await page.textContent('[data-map="nl"]'), /OpenStreetMap/, 'no credit in the description');
assert.match(await page.textContent('[data-map="nl"]'), /Cadzand to Delfzijl/, 'from Cadzand to Delfzijl');
// with a picture to set the scene
assert.ok(await page.locator('.intro .intro-art > svg').isVisible(), 'an intro picture');
assert.ok((await page.locator('.intro .intro-art').boundingBox()).height > 120, 'of some size');
// a suggested company name, picked at random
const suggested = await page.inputValue('#company');
assert.match(suggested, /Railway$/, `a British name: ${suggested}`);

// 2. choosing a map or a name only records the choice; and nothing on the page jumps
// both maps are real places, chosen alike: no map name, no new-map button
assert.equal(await page.locator('#seed, #reroll, .seed').count(), 0, 'nothing about making up a map');
assert.match(await page.textContent('[data-map="us"]'), /Maine to Georgia/, 'the eastern United States: a real map too');
await page.click('[data-map="gb"]');
assert.ok(await page.isChecked('[data-map="gb"] input'), 'Great Britain chosen');
const layout = () => page.evaluate(() => ({ same: document.querySelector('.intro').dataset.mark === 'x', scroll: document.querySelector('#modal .sheet-body').scrollTop,
  begin: Math.round(document.querySelector('[data-begin]').getBoundingClientRect().top), maps: Math.round(document.querySelector('.maps').getBoundingClientRect().top) }));
await page.evaluate(() => { document.querySelector('.intro').dataset.mark = 'x'; document.querySelector('#modal .sheet-body').scrollTop = 80; });
await page.locator('[data-map="us"]').scrollIntoViewIfNeeded(); // (the click itself would otherwise scroll it into view)
const before = await layout();
await page.click('[data-map="us"]');
assert.deepEqual(await layout(), before, 'the page stays put: not redrawn, not scrolled, nothing moved');
assert.ok(await page.isChecked('[data-map="us"] input'), 'the Eastern United States chosen');
assert.match(await page.inputValue('#company'), /Rail ?[Rr]oad$/, 'the suggested name follows the map');
// the capital in the chosen map's currency, whichever map is chosen
const capital = () => page.textContent('[data-capital]');
assert.equal(await capital(), '$1,000,000', 'the capital in dollars in the United States');
for (const [id, money] of [['nl', 'ƒ1,000,000'], ['eu', '£1,000,000'], ['gb', '£1,000,000']]) {
  await page.click(`[data-map="${id}"]`);
  assert.equal(await capital(), money, `the capital in ${id}'s currency`);
}
assert.equal(await page.inputValue('#company'), suggested, 'and back again: the same suggestion');
await page.click('[data-map="gb"]');
await page.fill('#company', 'Midland Iron Way');
await page.click('[data-map="us"]');
assert.equal(await page.inputValue('#company'), 'Midland Iron Way', 'the name survives picking another map');
assert.equal(surveys, 0, 'nothing surveyed yet');
assert.equal(await page.evaluate(() => !!window.__game), false);

// 3. Begin surveys the chosen map and starts the game
await page.click('text=Begin');
await page.waitForFunction(() => window.__game && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(surveys, 1, 'surveyed once');
assert.deepEqual(await page.evaluate(() => [window.__game.game.company, window.__game.game.world.region, window.__game.game.scenario.id]), ['Midland Iron Way', 'us', 'us']);
assert.ok(await page.evaluate(() => window.__game.game.world.cities.some(city => city.name === 'Philadelphia')), 'the real eastern United States');
const firstVary = await page.evaluate(() => window.__game.game.worldSpec.vary);
assert.ok(firstVary, 'this game has its own variation of town sizes and industry');
assert.equal(await page.locator('#modal:not([hidden])').count(), 0, 'straight into the game');
assert.equal(await page.locator('#side').isVisible(), true, 'the game interface is there');
await page.screenshot({ path: 'shots/title-02-game.png' });

// 4. save; New game… goes back to the title screen; Continue there loads the save
await page.click('#game-btn');
await page.click('[data-save]');
await page.waitForSelector('.game-menu .save-row');
await page.click('[data-new]');
await page.waitForSelector('.intro');
assert.equal(await page.evaluate(() => !!window.__game), false, 'the old game is gone');
assert.equal(surveys, 1, 'no surveying for the title screen');
assert.match(await page.textContent('.intro .save-row'), /Midland Iron Way/);
await page.click('[data-map="gb"]');
await page.click('text=Begin');
await page.waitForFunction(() => window.__game?.game.scenario.id === 'gb' && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(surveys, 2);
assert.ok(await page.evaluate(vary => { const spec = window.__game.game.worldSpec; return spec.map === 'gb' && spec.vary && spec.vary !== vary; }, firstVary), 'Great Britain, varied too, differently');
await page.click('#game-btn');
await page.click('[data-new]');
await page.waitForSelector('.intro');
await page.click('.intro [data-load]');
await page.waitForFunction(() => window.__game?.game.company === 'Midland Iron Way' && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(await page.locator('#modal:not([hidden])').count(), 0, 'the saved game resumes');
assert.deepEqual(errors, []);
console.log('title ok');
// on a short window the start page scrolls as a whole: the sheet at full height, the scrollbar at the window's edge
{
  const shortPage = await browser.newPage({ viewport: { width: 1280, height: 600 } });
  await shortPage.goto(PAGE); await shortPage.waitForTimeout(600);
  const sizes = await shortPage.evaluate(() => {
    const body = document.querySelector('.intro-sheet .sheet-body'), modal = document.getElementById('modal');
    return { inner: body.scrollHeight - body.clientHeight, sheetH: document.querySelector('.intro-sheet').getBoundingClientRect().height,
      outer: modal.scrollHeight - modal.clientHeight, overflow: getComputedStyle(modal).overflowY };
  });
  assert.equal(sizes.inner, 0, 'nothing scrolls inside the sheet');
  assert.ok(sizes.sheetH > 600, `the sheet at its full height (${sizes.sheetH})`);
  assert.ok(sizes.outer > 0 && sizes.overflow === 'auto', 'the screen behind it scrolls');
  // scrolled to the end, the Start button is reachable; at the top, the sheet starts on screen
  assert.ok(await shortPage.evaluate(() => document.querySelector('.intro-sheet').getBoundingClientRect().top >= 0), 'the top on screen');
  await shortPage.evaluate(() => { const modal = document.getElementById('modal'); modal.scrollTop = modal.scrollHeight; });
  assert.ok(await shortPage.isVisible('[data-begin]'));
  const rect = await shortPage.$eval('[data-begin]', element => element.getBoundingClientRect());
  assert.ok(rect.bottom <= 600, 'the Begin button within the window');
  await shortPage.close();
}
await browser.close();

