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
// a wagon's name: tapped, it shows over the wagon (no move); gone at the next tap elsewhere
{
  const w = await p.locator('#modal .plan-stop').first().locator('.train .w').first().boundingBox();
  await p.touchscreen.tap(w.x + w.width / 2, w.y + w.height / 2);
  await p.waitForTimeout(100);
  const label = await p.evaluate(() => { const n = document.querySelector('#modal .wagon-name'); return n && getComputedStyle(n).display !== 'none' ? n.textContent : null; });
  assert.equal(label, 'Mail', 'tapped: its name');
  await p.screenshot({ path: 'shots/route-plan-wagon-name.png' });
  await p.waitForTimeout(2300);
  assert.equal(await p.locator('#modal .wagon-name').count(), 0, 'gone after a while');
}
// the train and the row under it start where the grip does: the space under the grip is the train's too
// (as drawn: the grip's leftmost dots, the rail under the last wagon, Add wagon's border; not boxes, which can be wider)
const lefts = await p.evaluate(() => {
  const c = document.querySelector('#modal .plan-stop'), x = e => e.getBoundingClientRect().left;
  const dots = Math.min(...[...c.querySelectorAll('.grip circle')].map(x));
  return { dots: Math.round(dots), train: Math.round(x(c.querySelector('.train .w svg'))), add: Math.round(x(c.querySelector('.add-wagon'))) };
});
assert.ok(Math.abs(lefts.train - lefts.dots) <= 1 && Math.abs(lefts.add - lefts.dots) <= 1, `the train and Add wagon start where the grip's dots do (${JSON.stringify(lefts)})`);
assert.match(await p.locator('#modal .add-wagon').first().textContent(), /Add wagon/);
assert.equal(await p.locator('#modal .add-wagon').first().locator('svg.icon').count(), 1, 'with its icon');
// Add wagon and Add stop: buttons in the game's own style (outlined), named alike; Add stop the rest of its row (Remove
// last stop on its left), taller
const adds = await p.evaluate(() => {
  const w = document.querySelector('#modal .add-wagon'), s = document.querySelector('#modal [data-add-stop]'), list = document.querySelector('#modal .plan-list');
  const r = e => e.getBoundingClientRect();
  return { styled: [w, s].every(e => e.matches('.btn.ghost')), stop: s.textContent.replace(/\s+/g, ' ').trim(), icon: !!s.querySelector('svg.icon') && s.querySelector('svg.icon').getBoundingClientRect().width >= 30, full: Math.abs(r(s).right - r(list).right) < 2 && Math.abs(r(s.parentElement).width - r(list).width) < 2, tall: r(s).height >= 44 && r(s).height > r(w).height };
});
assert.deepEqual(adds, { styled: true, stop: '+ Add stop', icon: true, full: true, tall: true }, 'the Add buttons (Add stop with its route-line icon)');

// stop 2's station list: a card near the bottom of the screen; the dialog no longer or shorter for it
await p.evaluate(() => document.querySelector('#modal .plan-stop[data-k="1"]').scrollIntoView({ block: 'center' }));
await p.waitForTimeout(150);
const before = await modal(), top = await cardTop(1);
await tapAt('#modal [data-pick-station="1"]');
const pop = await p.evaluate(() => { const r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { left: r.left, right: r.right, bottom: r.bottom }; });
assert.ok(pop.left >= 6 && 375 - pop.right >= 6 && 667 - pop.bottom >= 8 && 667 - pop.bottom <= 16, `a card near the bottom, all its edges in sight (${JSON.stringify(pop)})`);
assert.deepEqual(await modal(), before, 'opening it moves nothing');
await p.screenshot({ path: 'shots/route-plan-phone-stations.png' });
await tapAt('#modal .pick-pop [data-station-choice]:not(:disabled):not(.hl)');
assert.deepEqual(await modal(), before, 'picking a station moves nothing');
assert.equal(await cardTop(1), top, 'the stop where it was');

// a wagon taken off: nothing moves either
const first = await cardTop(0);
await tapAt('#modal .plan-stop[data-k="0"] .wagon-x');
assert.equal((await modal()).scroll, before.scroll, 'still scrolled where it was');
assert.equal(await cardTop(0), first, 'the stop where it was');

// the wagon list too; a tap beside it (on the backdrop) closes it and does nothing else
const wagons = await p.locator('#modal .plan-stop[data-k="0"] .w').count();
await tapAt('#modal [data-pick-wagon="0"]');
await p.screenshot({ path: 'shots/route-plan-phone-wagons.png' });
await p.touchscreen.tap(180, 40);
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
const box = await p.evaluate(() => { const a = document.querySelector('#modal [data-pick-wagon="0"]').getBoundingClientRect(), r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { a: { top: a.top, bottom: a.bottom, left: a.left }, r: { top: r.top, bottom: r.bottom, left: r.left, right: r.right } }; });
assert.ok(box.r.top >= 0 && box.r.bottom <= 800 && box.r.right <= 1280, `within the window (${JSON.stringify(box.r)})`);
assert.ok(Math.abs(box.r.left - box.a.left) < 2 && (box.r.top >= box.a.bottom || box.r.bottom <= box.a.top), `beside its button (${JSON.stringify(box)})`);
assert.equal((await modal()).length, len, 'the dialog no longer');
assert.ok(await p.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#modal .pick-pop')).borderTopLeftRadius)) <= 4, 'a list: small corners');
await p.screenshot({ path: 'shots/route-plan-desk-wagons.png' });

assert.deepEqual(errors, []);
await b.close();
console.log('route-plan-phone ok');
