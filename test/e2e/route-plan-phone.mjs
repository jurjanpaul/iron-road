// The route-and-wagons control on a phone: nothing jumps. Its lists open as a panel from the bottom of the screen,
// over the dialog, so opening and closing one doesn't change the dialog's length; picking a station or taking a wagon
// off leaves the dialog scrolled where it was, the stop where it was on the screen. The train spans its card, from the
// grip's left edge.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page);
await page.evaluate(() => {
  const { game, api } = window.__game, towns = game.world.cities;
  game.speed = 0;
  for (const town of towns) { if (game.stations.length >= 6) break; const path = api.findBuildPath(game.world, towns[0], town); if (path && api.layTrack(game, path).ok) api.placeStation(game, town.x, town.y); }
});
await closeModals(page);
await pickTrain(page, line.train);
await page.click(`[data-edit="${line.train}"]`);
await page.waitForSelector('#modal .plan-stop');
await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'), null, { timeout: 15000 });

const modal = () => page.evaluate(() => { const modal = document.getElementById('modal'); return { scroll: modal.scrollTop, length: modal.scrollHeight }; });
const cardTop = index => page.evaluate(index => Math.round(document.querySelector(`#modal .plan-stop[data-k="${index}"]`).getBoundingClientRect().top), index);
// a real tap, where the element is on the screen now (no scrolling it into view first, as a test's tap would)
const tapAt = async sel => {
  const rect = await page.evaluate(sel => { const element = [...document.querySelectorAll(sel)].find(candidate => candidate.getBoundingClientRect().height); const rect = element.getBoundingClientRect(); return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }; }, sel);
  await page.touchscreen.tap(rect.x, rect.y);
  await page.waitForTimeout(250);
};

// every stop's train at the same scale (that of the longest): a wagon of a kind is as wide at every stop
await page.evaluate(() => document.querySelector('#modal [data-pick-wagon="0"]').click());
await page.waitForSelector('#modal [data-wagon-choice="mail"]');
await page.evaluate(() => document.querySelector('#modal [data-wagon-choice="mail"]').click());
await page.waitForTimeout(150);
const widthsOf = await page.evaluate(() => [...document.querySelectorAll('#modal .plan-stop')].map(card => [...card.querySelectorAll('.train .w')].map(wagon => Math.round(wagon.getBoundingClientRect().width * 10) / 10)));
const engines = await page.evaluate(() => [...document.querySelectorAll('#modal .plan-stop .train .engine')].map(element => Math.round(element.getBoundingClientRect().width * 10) / 10));
assert.ok(widthsOf[0].length > widthsOf[1].length, `stop 1 longer than stop 2 (${JSON.stringify(widthsOf)})`);
assert.equal(new Set(engines).size, 1, `the engine the same size at every stop (${engines})`);
// a wagon's name: tapped, it shows over the wagon (no move), with a × to take it off; gone at a tap elsewhere
{
  const wagonBox = await page.locator('#modal .plan-stop').first().locator('.train .w').first().boundingBox();
  await page.touchscreen.tap(wagonBox.x + wagonBox.width / 2, wagonBox.y + wagonBox.height / 2);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#modal .wagon-tag').textContent(), 'Mail×', 'tapped: its name, with a ×');
  await page.screenshot({ path: 'shots/route-plan-wagon-name.png' });
  await page.touchscreen.tap(wagonBox.x + wagonBox.width / 2, wagonBox.y + wagonBox.height / 2);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#modal .wagon-tag').count(), 0, 'tapped again: gone');
}
// the train under the station's name, beside the line; Add stop at the end of the line, as text by an open dot
const lefts = await page.evaluate(() => {
  const card = document.querySelector('#modal .plan-stop'), leftOf = element => element.getBoundingClientRect().left;
  return { name: Math.round(leftOf(card.querySelector('.station-pick'))), train: Math.round(leftOf(card.querySelector('.train'))), add: Math.round(leftOf(document.querySelector('#modal [data-add-stop]'))) };
});
assert.ok(Math.abs(lefts.train - lefts.name) <= 1 && Math.abs(lefts.add - lefts.name) <= 1, `the train and Add stop start where the name does (${JSON.stringify(lefts)})`);
assert.equal((await page.textContent('#modal [data-add-stop]')).trim(), 'Add stop▾');

// stop 2's station list: a card near the bottom of the screen; the dialog no longer or shorter for it
await page.evaluate(() => document.querySelector('#modal .plan-stop[data-k="1"]').scrollIntoView({ block: 'center' }));
await page.waitForTimeout(150);
const before = await modal(), top = await cardTop(1);
await tapAt('#modal [data-pick-station="1"]');
const pop = await page.evaluate(() => { const rect = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { left: rect.left, right: rect.right, bottom: rect.bottom }; });
assert.ok(pop.left >= 6 && 375 - pop.right >= 6 && 667 - pop.bottom >= 8 && 667 - pop.bottom <= 16, `a card near the bottom, all its edges in sight (${JSON.stringify(pop)})`);
assert.deepEqual(await modal(), before, 'opening it moves nothing');
await page.screenshot({ path: 'shots/route-plan-phone-stations.png' });
await tapAt('#modal .pick-pop [data-station-choice]:not(:disabled):not(.hl):not(:has(.tag))'); // (one not on the route yet)
assert.deepEqual(await modal(), before, 'picking a station moves nothing');
assert.equal(await cardTop(1), top, 'the stop where it was');

// a wagon taken off: nothing moves either
const first = await cardTop(0);
await tapAt('#modal .plan-stop[data-k="0"] .train .w');
await tapAt('#modal .plan-stop[data-k="0"] .wagon-tag .wagon-x');
assert.equal((await modal()).scroll, before.scroll, 'still scrolled where it was');
assert.equal(await cardTop(0), first, 'the stop where it was');

// the wagon list too; a tap beside it (on the backdrop) closes it and does nothing else
const wagons = await page.locator('#modal .plan-stop[data-k="0"] .w').count();
await tapAt('#modal [data-pick-wagon="0"]');
await page.screenshot({ path: 'shots/route-plan-phone-wagons.png' });
// (the clock bar stays in reach over the list too: pause; the tap beside the list, below the bar)
assert.ok(await page.evaluate(() => { const rect = document.querySelector('#speed [data-speed="0"]').getBoundingClientRect(); return !!document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)?.closest('#speed'); }), 'the pause in reach over the list');
await page.touchscreen.tap(180, await page.evaluate(() => document.querySelector('.clock').getBoundingClientRect().bottom + 30));
await page.waitForTimeout(250);
assert.equal(await page.locator('#modal .pick-pop').count(), 0, 'closed');
assert.equal(await page.locator('#modal .plan-stop[data-k="0"] .w').count(), wagons, 'and nothing else');
assert.equal((await modal()).scroll, before.scroll);
await page.screenshot({ path: 'shots/route-plan-phone.png' });

// on a wide screen: a box under its button, within the window, the dialog no longer for it
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(300);
const len = (await modal()).length;
await page.click('#modal [data-pick-wagon="0"]');
const box = await page.evaluate(() => { const addRect = document.querySelector('#modal [data-pick-wagon="0"]').getBoundingClientRect(), rect = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { add: { top: addRect.top, bottom: addRect.bottom, left: addRect.left, right: addRect.right }, pop: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right } }; });
assert.ok(box.pop.top >= 0 && box.pop.bottom <= 800 && box.pop.right <= 1280, `within the window (${JSON.stringify(box.pop)})`);
assert.ok((Math.abs(box.pop.left - box.add.left) < 2 || Math.abs(box.pop.right - box.add.right) < 2) && (box.pop.top >= box.add.bottom || box.pop.bottom <= box.add.top), `beside its button, lined up with one of its edges (${JSON.stringify(box)})`);
assert.equal((await modal()).length, len, 'the dialog no longer');
assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#modal .pick-pop')).borderTopLeftRadius)) <= 4, 'a list: small corners');
await page.screenshot({ path: 'shots/route-plan-desk-wagons.png' });

assert.deepEqual(errors, []);
await browser.close();
console.log('route-plan-phone ok');
