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
assert.equal(await p.locator('#side').isVisible(), false, 'no game interface behind the title');
await p.waitForTimeout(600);
await p.screenshot({ path: 'shots/title-01.png' });
// the maps are a choice of one: radio buttons, in a group of their own
assert.equal(await p.locator('fieldset.maps input[type=radio][name=map]').count(), 2, 'a radio button for each map');
assert.ok(await p.isChecked('[data-map="gb"] input'), 'Great Britain is chosen to begin with');
assert.equal(await p.getAttribute('.maps [data-map]:first-of-type', 'data-map'), 'gb', 'and comes first, on the left');
// with a picture to set the scene
assert.ok(await p.locator('.intro .intro-art svg').isVisible(), 'an intro picture');
assert.ok((await p.locator('.intro .intro-art').boundingBox()).height > 120, 'of some size');
// a suggested company name, picked at random
const suggested = await p.inputValue('#company');
assert.match(suggested, /Railway$/, `a British name: ${suggested}`);

// 2. choosing a map, a seed or a name only records the choice; and nothing on the page jumps
await p.click('[data-map="gb"]');
assert.ok(await p.isChecked('[data-map="gb"] input'), 'Great Britain chosen');
assert.ok(await p.isDisabled('#seed') && await p.isDisabled('#reroll'), 'no map name for the real island');
const layout = () => p.evaluate(() => ({ same: document.querySelector('.intro').dataset.mark === 'x', scroll: document.querySelector('#modal .sheet-body').scrollTop,
  begin: Math.round(document.querySelector('[data-begin]').getBoundingClientRect().top), maps: Math.round(document.querySelector('.maps').getBoundingClientRect().top) }));
await p.evaluate(() => { document.querySelector('.intro').dataset.mark = 'x'; document.querySelector('#modal .sheet-body').scrollTop = 80; });
const before = await layout();
await p.click('[data-map="us"]');
assert.deepEqual(await layout(), before, 'the page stays put: not redrawn, not scrolled, nothing moved');
assert.ok(await p.isChecked('[data-map="us"] input'), 'the Eastern United States chosen');
assert.match(await p.inputValue('#company'), /Rail ?[Rr]oad$/, 'the suggested name follows the map');
await p.click('[data-map="gb"]');
assert.equal(await p.inputValue('#company'), suggested, 'and back again: the same suggestion');
await p.click('[data-map="us"]');
await p.fill('#seed', 'river-bend');
await p.click('#reroll');
assert.notEqual(await p.inputValue('#seed'), 'river-bend', 'a new map name');
await p.fill('#seed', 'river-bend');
await p.click('[data-map="gb"]');
await p.fill('#company', 'Midland Iron Way');
await p.click('[data-map="us"]');
assert.equal(await p.inputValue('#company'), 'Midland Iron Way', 'the name survives picking another map');
assert.equal(await p.inputValue('#seed'), 'river-bend', 'so does the map name');
assert.equal(surveys, 0, 'nothing surveyed yet');
assert.equal(await p.evaluate(() => !!window.__game), false);

// 3. Begin surveys the chosen map and starts the game
await p.click('text=Begin');
await p.waitForFunction(() => window.__game && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(surveys, 1, 'surveyed once');
assert.deepEqual(await p.evaluate(() => [window.__game.game.company, window.__game.game.world.seed, window.__game.game.scenario.id]), ['Midland Iron Way', 'river-bend', 'us']);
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
await p.click('#game-btn');
await p.click('[data-new]');
await p.waitForSelector('.intro');
await p.click('.intro [data-load]');
await p.waitForFunction(() => window.__game?.game.company === 'Midland Iron Way' && document.getElementById('loading').hidden, null, { timeout: 60000 });
assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'the saved game resumes');
assert.deepEqual(errors, []);
console.log('title ok');
await b.close();
