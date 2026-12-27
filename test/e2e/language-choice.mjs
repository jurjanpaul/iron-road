// The choice of language (English · Nederlands), on the title screen and in the Game dialog: everything on the screen and
// on the map as if the page had been opened in that language; what was chosen or going on is kept; the address follows. Also
// inside another page, as on itch.io, where the address may not be the page's own to change.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { PAGE, launch, ready, collectErrors, clickTile, startGame } from '../browser.mjs';
import { readScreen } from '../english/recorder.js';

const browser = await launch();
const COMPUTER = { viewport: { width: 1200, height: 800 } }, PHONE = { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
const TO = tag => `#modal .languages [data-language="${tag}"]`, chosen = page => page.$$eval('#modal .languages input', radios => radios.filter(radio => radio.checked).map(radio => radio.value));
async function open(address = PAGE, device = COMPUTER) {
  const page = await (await browser.newContext({ ...device, locale: 'en-US', timezoneId: 'UTC' })).newPage();
  page.errors = collectErrors(page);
  await page.addInitScript(() => { let seed = 7; Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647; });
  await page.goto(address);
  await page.waitForSelector('.intro');
  return page;
}
const read = (page, selector = '#modal') => page.evaluate(readScreen, { selector });
// the page itself: its address, language, name, and what a phone's Home Screen takes from it
const itself = page => page.evaluate(() => ({
  search: location.search, lang: document.documentElement.lang, title: document.title,
  manifest: document.querySelector('link[rel=manifest]').getAttribute('href'), short: document.querySelector('meta[name=apple-mobile-web-app-title]').content,
}));

// ---------- the title screen ----------
for (const device of [COMPUTER, PHONE]) {
  const page = await open(PAGE, device), before = await read(page), was = await itself(page);
  // in sight at once; a choice of one, as the maps are: radio buttons, the language spoken chosen
  const box = await page.locator(TO('nl')).boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height < device.viewport.height / 3, 'at the top');
  if (device === PHONE) assert.ok(box.height >= 40 && box.width >= 40, `big enough to tap: ${box.width}×${box.height}`);
  assert.equal(await page.locator('#modal .languages input[type=radio][name=language]').count(), 2); assert.deepEqual(await chosen(page), ['en']);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/language-choice-title${device === PHONE ? '-phone' : ''}.png` });

  // the map chosen and the name typed are kept
  await page.click('[data-map="nl"]'); await page.fill('#company', 'Zelf & Zoon');
  await page.click(TO('nl'));
  assert.ok(await page.isChecked('[data-map="nl"] input')); assert.equal(await page.inputValue('#company'), 'Zelf & Zoon');
  assert.equal(await page.textContent('[data-begin]'), 'Begin'); assert.deepEqual(await chosen(page), ['nl']);
  const now = await itself(page);
  assert.deepEqual(now, { search: now.search, lang: 'nl', title: 'Magnaat van de IJzeren Weg (Magnate of the Iron Road)', manifest: 'site.nl.webmanifest', short: 'IJzeren Weg' });
  assert.match(now.search, /^\?test=?&lang=nl$/);
  // as a page opened in Dutch
  const dutch = await open(`${PAGE}&lang=nl`, device);
  await dutch.click('[data-map="nl"]'); await dutch.fill('#company', 'Zelf & Zoon');
  assert.deepEqual(await read(page), await read(dutch)); assert.deepEqual(await itself(page), { ...await itself(dutch), search: now.search });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `shots/language-choice-title-nl${device === PHONE ? '-phone' : ''}.png` });
  // the Help in the language chosen, though it was open in the other before
  await page.click('.title-help'); await page.waitForSelector('#help .help-page h1'); assert.match(await page.textContent('#help h1'), /Magnaat/); await page.click('[data-help-close]');
  await page.click(TO('en'));
  await page.click('.title-help'); await page.waitForSelector('#help .help-page h1'); assert.match(await page.textContent('#help h1'), /Magnate/); await page.click('[data-help-close]');
  // and back: as it was
  await page.click('[data-map="gb"]'); await page.fill('#company', '');
  assert.deepEqual((await read(page)).filter(line => !line.startsWith('[value]')), before.filter(line => !line.startsWith('[value]')));
  assert.deepEqual({ ...await itself(page), search: 0 }, { ...was, search: 0 }); assert.doesNotMatch((await itself(page)).search, /lang/);
  assert.deepEqual([page.errors, dutch.errors], [[], []]);
  await page.context().close(); await dutch.context().close();
}
// by keyboard too: the arrows go from one to the other, and the choice keeps the focus
{
  const page = await open();
  await page.focus('#modal .languages input:checked');
  for (const tag of ['nl', 'en', 'nl']) { await page.keyboard.press('ArrowRight'); assert.deepEqual(await chosen(page), [tag]); assert.equal(await page.evaluate(() => document.activeElement.value), tag); }
  await page.context().close();
}
// a name only suggested: another for Europe, where it follows the language; the others stay
{
  const page = await open(), names = async () => { const out = {}; for (const map of ['gb', 'us', 'eu', 'nl']) { await page.click(`[data-map="${map}"]`); out[map] = await page.inputValue('#company'); } return out; };
  const english = await names();
  await page.click(TO('nl')); const dutch = await names();
  assert.deepEqual({ ...dutch, eu: 0 }, { ...english, eu: 0 }); assert.notEqual(dutch.eu, english.eu); assert.match(dutch.eu, /Spoorweg/);
  await page.context().close();
}

// ---------- in a game ----------
// the same game in both: two stations and a line, one station in focus; its Game dialog open
async function play(page) {
  await page.evaluate(() => void window.__boot({ map: 'gb', vary: 'choice', company: 'Trial & Error Railway' }));
  await ready(page);
  await page.evaluate(() => {
    document.querySelector('#speed [data-speed="0"]').click();
    const { game, api, scene } = window.__game, town = name => game.world.cities.find(city => city.title.town === name);
    game.day = 0; game.cash = 5e6;
    const [london, oxford] = ['London', 'Oxford'].map(town);
    api.placeStation(game, london.x, london.y);
    api.layTrack(game, api.findBuildPath(game.world, london, oxford));
    api.placeStation(game, oxford.x, oxford.y);
    scene.centerOn(london.x * 32, london.y * 32, 1);
  });
  await page.waitForTimeout(700);
}
// every text drawn on the map
const onMap = page => page.evaluate(() => {
  const out = [], walk = thing => { if (typeof thing.text === 'string' && thing.text) out.push(thing.text); thing.children?.forEach(walk); };
  walk(window.__game.scene.app.stage); return out.sort();
});
const state = page => page.evaluate(() => {
  const { game, scene } = window.__game, seen = new Set();
  return JSON.stringify({ game, view: { x: scene.view.x, y: scene.view.y, z: scene.view.z } }, (key, value) => { if (key === 'routeCache') return; if (value && typeof value === 'object') { if (seen.has(value)) return '…'; seen.add(value); } return value instanceof Set || value instanceof Map ? [...value] : value; });
});
// where it is in the Game dialog: at the top right, as on the title screen, on one line with the ? and the × and clear of them
async function placed(page) {
  const at = await page.evaluate(() => Object.fromEntries(Object.entries({ sheet: '#modal .sheet', choice: '#modal .languages', help: '#modal .help-x', head: '#modal .masthead h1' }).map(([name, selector]) => [name, document.querySelector(selector).getBoundingClientRect().toJSON()])));
  assert.ok(at.choice.left >= at.sheet.left + 8 && at.choice.right <= at.help.left + 1 && at.choice.right > at.help.left - 20, `beside the ?: ${JSON.stringify(at)}`);
  assert.ok(Math.abs((at.choice.top + at.choice.bottom - at.help.top - at.help.bottom) / 2) < 2 && at.choice.bottom <= at.head.top + 6, `on its line, over the heading: ${JSON.stringify(at)}`);
}
for (const width of [375, 320]) {
  const small = await open(PAGE, { ...PHONE, viewport: { width, height: 667 } });
  await startGame(small);
  for (const tag of ['nl', 'en']) {
    await small.evaluate(() => { if (document.getElementById('modal').hidden) document.getElementById('game-btn').click(); });
    await small.waitForTimeout(450); await placed(small);
    if (width === 375 && tag === 'en') await small.screenshot({ path: 'shots/language-choice-game-phone.png' });
    await small.tap(TO(tag));
  }
  await small.context().close();
}
const page = await open(), dutch = await open(`${PAGE}&lang=nl`);
await play(page); await play(dutch);
assert.ok((await onMap(page)).includes('London')); assert.ok((await onMap(dutch)).includes('Londen'));
for (const p of [page, dutch]) { await clickTile(p, await p.evaluate(() => { const { x, y } = window.__game.game.stations[0]; return { x, y }; })); await p.waitForTimeout(700); }
const canvas = await page.evaluateHandle(() => document.querySelector('#stage canvas')), before = await state(page);
for (const p of [page, dutch]) { await p.click('#game-btn'); await p.waitForSelector(TO('nl')); }
await page.fill('#modal #company', 'Eigen Naam'); await dutch.fill('#modal #company', 'Eigen Naam');
await page.waitForTimeout(500); await placed(page); await page.screenshot({ path: 'shots/language-choice-game.png' });
await page.click(TO('nl'));
await page.waitForTimeout(700); await page.screenshot({ path: 'shots/language-choice-game-nl.png' });
assert.match((await itself(page)).search, /lang=nl/);
assert.equal(await page.inputValue('#modal #company'), 'Eigen Naam', 'the dialog still open, in Dutch');
assert.deepEqual(await read(page, 'body'), await read(dutch, 'body'), 'the whole page as if opened in Dutch');
assert.deepEqual(await onMap(page), await onMap(dutch), 'and the map');
assert.equal(await state(page), before.replaceAll('Trial & Error Railway', 'Eigen Naam'), 'the game not touched');
assert.ok(await page.evaluate(was => was === document.querySelector('#stage canvas'), canvas), 'nor the map drawn anew');
// closed: the station still in focus, its panel in Dutch; and so with every tool
for (const p of [page, dutch]) await p.click('#modal .close-x');
await page.waitForTimeout(700);
assert.match(await page.textContent('#focus-name'), /^Londen/);
assert.deepEqual(await read(page, 'body'), await read(dutch, 'body'));
await page.screenshot({ path: 'shots/language-choice-map-nl.png' });
for (const tool of ['depot', 'track', 'remove', 'inspect']) {
  for (const p of [page, dutch]) { await p.click(`[data-tool="${tool}"]`); await p.waitForTimeout(650); }
  assert.deepEqual(await read(page, 'body'), await read(dutch, 'body'), tool);
}
// it plays on; and back to English
await page.click('#speed [data-speed="1"]'); await page.waitForTimeout(300); await page.click('#speed [data-speed="0"]');
await page.click('#game-btn'); await page.click(TO('en')); await page.click('#modal .close-x'); await page.waitForTimeout(700);
assert.ok((await onMap(page)).includes('London') && !(await onMap(page)).includes('Londen')); assert.equal(await page.textContent('#game-btn'), 'Game');
// a new game from there: the title screen in the language chosen last
await page.click('#game-btn'); await page.click(TO('nl')); await page.click('#modal [data-new]'); await page.waitForSelector('.intro');
assert.deepEqual(await chosen(page), ['nl']); assert.match((await read(page)).join(' '), /Groot-Brittannië/);
assert.deepEqual([page.errors, dutch.errors], [[], []]);
await page.context().close(); await dutch.context().close();

// ---------- inside another page ----------
// from another site (itch.io), shut off from everything of its own (sandboxed: no storage either), and without any address
const TYPES = { html: 'text/html', js: 'text/javascript', webp: 'image/webp', svg: 'image/svg+xml' };
const server = createServer((request, response) => {
  const file = `dist/${request.url.split('?')[0].slice(1) || 'index.html'}`;
  if (!existsSync(file)) { response.writeHead(404); return response.end(); }
  response.writeHead(200, { 'content-type': TYPES[file.split('.').at(-1)] ?? 'application/octet-stream' }); response.end(readFileSync(file));
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const site = `http://127.0.0.1:${server.address().port}/`;
for (const [name, frame] of [
  ['another site', `<iframe src="${site}?test" width="1100" height="750"></iframe>`],
  ['sandboxed', `<iframe src="${site}?test" sandbox="allow-scripts" width="1100" height="750"></iframe>`],
  ['no address', '<iframe sandbox="allow-scripts" width="1100" height="750"></iframe>'],
]) {
  const outer = await browser.newPage({ viewport: { width: 1200, height: 800 } }), errors = collectErrors(outer);
  if (name === 'no address') await outer.goto(`${site}help/content.js`); // (to fetch the game's page from there)
  await outer.setContent(`<!DOCTYPE html><p>${name}</p>${frame}`);
  if (name === 'no address') await outer.evaluate(async site => { document.querySelector('iframe').srcdoc = (await (await fetch(site)).text()).replace('<head>', `<head><base href="${site}">`); }, site);
  const inner = outer.frameLocator('iframe');
  await inner.locator('[data-begin]').waitFor();
  await inner.locator('.languages [data-language="nl"]').click();
  assert.match(await inner.locator('.game-title').getAttribute('aria-label'), /Magnaat/, name);
  await inner.locator('.title-help').click();
  assert.match(await inner.locator('#help h1').textContent(), /Magnaat/, `${name}: the Help too`); await inner.locator('[data-help-close]').click();
  await inner.locator('.languages [data-language="en"]').click();
  assert.match(await inner.locator('.game-title').getAttribute('aria-label'), /Magnate/, name);
  assert.deepEqual(errors, [], name);
  await outer.close();
}
await new Promise(resolve => server.close(resolve));
await browser.close();
console.log('language-choice ok');
