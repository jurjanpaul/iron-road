// The route-and-wagons control on a phone: nothing jumps. Its lists open as a panel from the bottom of the screen,
// over the dialog, so opening and closing one doesn't change the dialog's length; picking a station or taking a wagon
// off leaves the dialog scrolled where it was, the stop where it was on the screen. The train spans its card, from the
// grip's left edge.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await p.evaluate(() => {
  const { game, api } = window.__game, towns = game.world.cities;
  game.speed = 0;
  for (const c of towns) { if (game.stations.length >= 6) break; const path = api.findBuildPath(game.world, towns[0], c); if (path && api.layTrack(game, path).ok) api.placeStation(game, c.x, c.y); }
});
await closeModals(p);
await pickTrain(p, line.train);
await p.click(`[data-edit="${line.train}"]`);
await p.waitForSelector('#modal .plan-stop');
await p.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'), null, { timeout: 15000 });

const modal = () => p.evaluate(() => { const m = document.getElementById('modal'); return { scroll: m.scrollTop, length: m.scrollHeight }; });
const cardTop = k => p.evaluate(k => Math.round(document.querySelector(`#modal .plan-stop[data-k="${k}"]`).getBoundingClientRect().top), k);
// a real tap, where the element is on the screen now (no scrolling it into view first, as a test's tap would)
const tapAt = async sel => {
  const r = await p.evaluate(sel => { const e = [...document.querySelectorAll(sel)].find(e => e.getBoundingClientRect().height); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sel);
  await p.touchscreen.tap(r.x, r.y);
  await p.waitForTimeout(250);
};

// every stop's train at the same scale (that of the longest): a wagon of a kind is as wide at every stop
await p.evaluate(() => document.querySelector('#modal [data-pick-wagon="0"]').click());
await p.waitForSelector('#modal [data-wagon-choice="mail"]');
await p.evaluate(() => document.querySelector('#modal [data-wagon-choice="mail"]').click());
await p.waitForTimeout(150);
const widthsOf = await p.evaluate(() => [...document.querySelectorAll('#modal .plan-stop')].map(c => [...c.querySelectorAll('.train .w')].map(w => Math.round(w.getBoundingClientRect().width * 10) / 10)));
const engines = await p.evaluate(() => [...document.querySelectorAll('#modal .plan-stop .train .engine')].map(e => Math.round(e.getBoundingClientRect().width * 10) / 10));
assert.ok(widthsOf[0].length > widthsOf[1].length, `stop 1 longer than stop 2 (${JSON.stringify(widthsOf)})`);
assert.equal(new Set(engines).size, 1, `the engine the same size at every stop (${engines})`);
// a wagon's name: tapped, it shows over the wagon (no move), with a × to take it off; gone at a tap elsewhere
{
  const w = await p.locator('#modal .plan-stop').first().locator('.train .w').first().boundingBox();
  await p.touchscreen.tap(w.x + w.width / 2, w.y + w.height / 2);
  await p.waitForTimeout(100);
  assert.equal(await p.locator('#modal .wagon-tag').textContent(), 'Mail×', 'tapped: its name, with a ×');
  await p.screenshot({ path: 'shots/route-plan-wagon-name.png' });
  await p.touchscreen.tap(w.x + w.width / 2, w.y + w.height / 2);
  await p.waitForTimeout(100);
  assert.equal(await p.locator('#modal .wagon-tag').count(), 0, 'tapped again: gone');
}
// the train under the station's name, beside the line; Add stop at the end of the line, as text by an open dot
const lefts = await p.evaluate(() => {
  const c = document.querySelector('#modal .plan-stop'), x = e => e.getBoundingClientRect().left;
  return { name: Math.round(x(c.querySelector('.station-pick'))), train: Math.round(x(c.querySelector('.train'))), add: Math.round(x(document.querySelector('#modal [data-add-stop]'))) };
});
assert.ok(Math.abs(lefts.train - lefts.name) <= 1 && Math.abs(lefts.add - lefts.name) <= 1, `the train and Add stop start where the name does (${JSON.stringify(lefts)})`);
assert.equal((await p.textContent('#modal [data-add-stop]')).trim(), 'Add stop▾');

// stop 2's station list: a card near the bottom of the screen; the dialog no longer or shorter for it
await p.evaluate(() => document.querySelector('#modal .plan-stop[data-k="1"]').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(150);
const before = await modal(), top = await cardTop(1);
await tapAt('#modal [data-pick-station="1"]');
const pop = await p.evaluate(() => { const r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; });
assert.ok(pop.left >= 6 && 375 - pop.right >= 6 && 667 - pop.bottom >= 8 && 667 - pop.bottom <= 16, `a card near the bottom, all its edges in sight (${JSON.stringify(pop)})`);
assert.deepEqual(await modal(), before, 'opening it moves nothing');
await p.screenshot({ path: 'shots/route-plan-phone-stations.png' });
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
const wagons = await p.locator('#modal .plan-stop[data-k="0"] .w').count();
await tapAt('#modal [data-pick-wagon="0"]');
await p.screenshot({ path: 'shots/route-plan-phone-wagons.png' });
// (the clock bar stays in reach over the list too: pause; the tap beside the list, below the bar)
assert.ok(await p.evaluate(() => { const r = document.querySelector('#speed [data-speed="0"]').getBoundingClientRect(); return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('#speed'); }), 'the pause in reach over the list');
await p.touchscreen.tap(180, await p.evaluate(() => document.querySelector('.clock').getBoundingClientRect().bottom + 30));
await p.waitForTimeout(250);
assert.equal(await p.locator('#modal .pick-pop').count(), 0, 'closed');
assert.equal(await p.locator('#modal .plan-stop[data-k="0"] .w').count(), wagons, 'and nothing else');
assert.equal((await modal()).scroll, before.scroll);
await p.screenshot({ path: 'shots/route-plan-phone.png' });

// on a wide screen: a box under its button, within the window, the dialog no longer for it
await p.setViewportSize({ width: 1280, height: 800 });
await p.waitForTimeout(300);
const len = (await modal()).length;
await p.click('#modal [data-pick-wagon="0"]');
const box = await p.evaluate(() => { const a = document.querySelector('#modal [data-pick-wagon="0"]').getBoundingClientRect(), r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { a: { top: a.top, bottom: a.bottom, left: a.left, right: a.right }, r: { top: r.top, bottom: r.bottom, left: r.left, right: r.right } }; });
assert.ok(box.r.top >= 0 && box.r.bottom <= 800 && box.r.right <= 1280, `within the window (${JSON.stringify(box.r)})`);
assert.ok((Math.abs(box.r.left - box.a.left) < 2 || Math.abs(box.r.right - box.a.right) < 2) && (box.r.top >= box.a.bottom || box.r.bottom <= box.a.top), `beside its button, lined up with one of its edges (${JSON.stringify(box)})`);
assert.equal((await modal()).length, len, 'the dialog no longer');
assert.ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#modal .pick-pop')).borderTopLeftRadius)) <= 4, 'a list: small corners');
await p.screenshot({ path: 'shots/route-plan-desk-wagons.png' });

assert.deepEqual(errors, []);
await b.close();
console.log('route-plan-phone ok');
