// The engine in the Buy and Refit dialogs, as one line like a stop's: its name as large text with ▾, its figures under
// it, its price on the right (in a refit, its age instead). The name opens a list of the engines that can be had (with
// pictures, figures and prices), over the dialog as the station list; picking one redraws the trains with it. In a refit
// the list's first item is "Keep the old engine".
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain, setRoute } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await p.evaluate(() => { const { game } = window.__game; game.cash = 1e8; game.date.year = 1850; });
const available = await p.evaluate(() => window.__game.api.availableLocos(window.__game.game).map(l => ({ id: l.id, name: l.name })));
assert.ok(available.length >= 2, 'engines to choose from');

await p.keyboard.press('b');
await p.waitForSelector('.buy .engine-pick');
await setRoute(p, [0, 1]);
// one line: no cards for the engines
assert.equal(await p.locator('.buy .loco-card').count(), 0, 'no engine cards');
assert.equal((await p.textContent('.buy .engine-pick')).replace('▾', '').trim(), available.at(-1).name, 'the newest engine chosen');
assert.match(await p.textContent('.buy .engine-figs'), /\d+ mph · pulls \d+/, 'its figures under it');
assert.match(await p.textContent('.buy .engine-line .price'), /\$[\d,]+/, 'its price');
const name = await p.locator('.buy .engine-pick').boundingBox();
assert.ok(parseFloat(await p.$eval('.buy .engine-pick', el => getComputedStyle(el).fontSize)) >= 20, 'large, as a stop’s name');
assert.equal(await p.$eval('.buy .engine-pick', el => getComputedStyle(el).borderTopWidth), '0px', 'text, not a box');

// the list: every engine to be had, with pictures; the chosen one marked
await p.click('.buy .engine-pick');
await p.waitForSelector('#modal .engines-pop');
assert.deepEqual(await p.$$eval('#modal .engines-pop [data-loco]', bs => bs.map(x => x.dataset.loco)), available.map(l => l.id));
assert.equal(await p.locator('#modal .engines-pop [data-loco] svg').count(), available.length, 'with pictures');
assert.equal(await p.getAttribute('#modal .engines-pop .hl', 'data-loco'), available.at(-1).id);
assert.equal(await p.locator('#modal .engines-pop [data-keep-engine]').count(), 0, 'buying: nothing to keep');
const pop = await p.locator('#modal .engines-pop').boundingBox();
assert.ok(pop.y >= name.y + name.height - 1 || pop.y + pop.height <= name.y + 1, 'beside its button, not over it');
const engineBefore = await p.innerHTML('#modal .plan-stop .engine');
await p.click(`#modal .engines-pop [data-loco="${available[0].id}"]`);
assert.equal(await p.locator('#modal .engines-pop').count(), 0, 'chosen: closed');
assert.equal((await p.textContent('.buy .engine-pick')).replace('▾', '').trim(), available[0].name);
assert.notEqual(await p.innerHTML('#modal .plan-stop .engine'), engineBefore, 'the trains drawn with it');
await p.click('#modal [data-close]');

// a refit: the engine's age instead of a price; the list starts with "Keep the old engine"
await closeModals(p);
await pickTrain(p, line.train);
await p.click(`[data-edit="${line.train}"]`);
await p.waitForSelector('.buy .engine-pick');
const own = await p.evaluate(id => window.__game.game.trains[id].loco, line.train);
assert.equal((await p.textContent('.buy .engine-pick')).replace('▾', '').trim(), own.name);
assert.match(await p.textContent('.buy .engine-figs'), /years? old/, 'its age');
assert.equal((await p.textContent('.buy .engine-line .price')).trim(), '', 'kept: no price');
assert.equal(await p.locator('.buy [data-new-engine]').count(), 0, 'no separate "Fit a new engine" button');
await p.click('.buy .engine-pick');
assert.match(await p.textContent('#modal .engines-pop .pick-title'), /Fit a new engine/);
const first = await p.$eval('#modal .engines-pop .choices button', x => ({ keep: 'keepEngine' in x.dataset, hl: x.classList.contains('hl'), text: x.textContent }));
assert.ok(first.keep && first.hl && /Keep the old engine/.test(first.text), `first: Keep the old engine, chosen (${JSON.stringify(first)})`);
const other = available.find(l => l.id !== own.id);
await p.click(`#modal .engines-pop [data-loco="${other.id}"]`);
assert.equal((await p.textContent('.buy .engine-pick')).replace('▾', '').trim(), other.name);
assert.match(await p.textContent('.buy .engine-line .price'), /\$[\d,]+/, 'a new one: its price');
assert.match(await p.textContent('.buy footer'), new RegExp(`a new ${other.name}`));
await p.click('.buy .engine-pick');
await p.click('#modal .engines-pop [data-keep-engine]');
assert.equal((await p.textContent('.buy .engine-pick')).replace('▾', '').trim(), own.name, 'kept again');
assert.doesNotMatch(await p.textContent('.buy footer'), /a new /);

// on a phone: the list hangs from the engine's line (there is room under it), across the screen
{
  const ph = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const q = await ph.newPage();
  const errs = collectErrors(q);
  await q.goto(PAGE);
  await startGame(q);
  await buildLine(q);
  await q.evaluate(() => { const { game } = window.__game; game.cash = 1e8; game.date.year = 1850; });
  await closeModals(q);
  await q.keyboard.press('b');
  await q.waitForSelector('.buy .engine-pick');
  await q.tap('.buy .engine-pick');
  await q.waitForSelector('#modal .engines-pop');
  const line = await q.locator('.buy .engine-figs').boundingBox(), pop = await q.locator('#modal .engines-pop').boundingBox();
  assert.ok(pop.y >= line.y + line.height - 2 && pop.y - (line.y + line.height) <= 12, `hanging from the engine's line (${pop.y} under ${line.y + line.height})`);
  assert.ok(pop.x >= 6 && 390 - (pop.x + pop.width) >= 6 && pop.width > 360, 'across the screen');
  assert.ok(pop.y + pop.height <= 844 - 8, 'all of it in sight');
  await q.screenshot({ path: 'shots/engine-list-phone.png' });
  assert.deepEqual(errs, []);
  await ph.close();
}

assert.deepEqual(errors, []);
await b.close();
console.log('engine-line ok');
