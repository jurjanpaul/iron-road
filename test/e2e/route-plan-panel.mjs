// The route-and-wagons lists on a phone, as a panel near the bottom of the screen: a card with a visible bottom edge, a
// little above the bottom of what the screen shows (also when the page reaches further down, as in an app that frames
// it, here 47px), so it plainly ends there; a long list
// scrolls inside it, shaded at its foot while some of it is below what shows and at its top while some is above (no
// buttons or counts: the borders and the shading say enough); first under the search field "— no station —";
// while it is open, the dialog behind it doesn't scroll, whatever is touched. (Safari on an iPhone
// passes a swipe on the panel on to the dialog behind it, Chrome here doesn't: so the dialog itself must not scroll.)
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain } from '../browser.mjs';

const CUT = 47;
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await ctx.addInitScript(cut => { // (the visible part, as the browser reports it: CUT px less than the page; less still
  // with the keyboard up: window.__keyboard px, as on an iPhone, where the keyboard covers the page without shortening it)
  const vv = new EventTarget();
  window.__keyboard = 0;
  Object.defineProperties(vv, {
    height: { get: () => window.innerHeight - Math.max(cut, window.__keyboard) }, width: { get: () => window.innerWidth },
    offsetTop: { get: () => 0 }, offsetLeft: { get: () => 0 }, pageTop: { get: () => 0 }, pageLeft: { get: () => 0 }, scale: { get: () => 1 },
  });
  Object.defineProperty(window, 'visualViewport', { get: () => vv });
}, CUT);
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await p.evaluate(() => {
  const { game, api } = window.__game, towns = game.world.cities;
  game.speed = 0;
  game.cash = 1e9;
  // stations at the towns nearest to those already served, until there are fourteen (a list longer than its panel)
  const served = game.stations.map(st => ({ x: st.x, y: st.y })), tried = new Set();
  while (game.stations.length < 14) {
    let best = null;
    for (const a of served) for (const c of towns) {
      if (tried.has(c) || served.some(s => Math.hypot(s.x - c.x, s.y - c.y) < 6)) continue;
      const d = Math.hypot(c.x - a.x, c.y - a.y);
      if (!best || d < best.d) best = { a, c, d };
    }
    if (!best) break;
    tried.add(best.c);
    const path = api.findBuildPath(game.world, best.a, best.c);
    if (path && api.layTrack(game, path).ok && api.placeStation(game, best.c.x, best.c.y)?.ok !== false) served.push({ x: best.c.x, y: best.c.y });
  }
});
await closeModals(p);
await pickTrain(p, line.train);
await p.click(`[data-edit="${line.train}"]`);
await p.waitForSelector('#modal .plan-stop');
await p.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'), null, { timeout: 15000 });
await p.evaluate(() => { document.getElementById('modal').scrollTop = 150; });

const cdp = await ctx.newCDPSession(p);
const swipe = async (x, from, to) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: from, id: 1 }] });
  for (let k = 1; k <= 10; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: from + ((to - from) * k) / 10, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(400);
};
const scrolls = () => p.evaluate(() => ({ modal: document.getElementById('modal').scrollTop, list: document.querySelector('#modal .pick-pop .choices')?.scrollTop ?? null }));
const open = async sel => { await p.evaluate(sel => document.querySelector(sel).click(), sel); await p.waitForSelector('#modal .pick-pop'); await p.waitForTimeout(300); };

// a long list (the stations): ends at the bottom of what the screen shows; a swipe on it scrolls it, not the dialog
await open('#modal [data-pick-station="1"]');
const box = await p.evaluate(() => { const e = document.querySelector('#modal .pick-pop'), r = e.getBoundingClientRect(), c = getComputedStyle(e); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, edge: parseFloat(c.borderBottomWidth), round: parseFloat(c.borderBottomLeftRadius) }; });
const gap = 667 - CUT - box.bottom;
assert.ok(gap >= 8 && gap <= 16, `the panel ends a little above the bottom of the screen (${gap}px)`);
assert.ok(box.edge >= 1, 'with a visible bottom edge');
assert.ok(box.round <= 4, `a list, not a dialog: small corners (${box.round}px)`);
assert.ok(box.left >= 6 && 375 - box.right >= 6, 'a card, its sides in sight too');
assert.ok(box.top > 80, 'and leaves the top of the dialog in sight');
const overflow = () => p.evaluate(() => getComputedStyle(document.getElementById('modal')).overflowY);
assert.equal(await overflow(), 'hidden', 'while a list is open, the dialog cannot scroll');
const before = await scrolls();
assert.ok(await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'); return l.scrollHeight > l.clientHeight; }), 'a list longer than its panel');
// no grab handle (the panel can't be dragged); shaded at the foot, where there is more; no buttons, no count
assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#modal .pick-pop'), '::before').content), 'none', 'no grab handle');
const shade = way => p.evaluate(way => { const c = document.querySelector(`#modal .pick-pop .shade.${way}`); return !!c && !c.hidden && getComputedStyle(c).display !== 'none'; }, way);
assert.deepEqual([await shade('up'), await shade('down')], [false, true], 'at the top: shaded below only');
assert.equal(await p.locator('#modal .pick-pop button[data-more], #modal .pick-pop .list-end').count(), 0, 'no "more" buttons, no count');
// first under the search field: "— no station —" (removes the stop)
assert.equal(await p.evaluate(() => document.querySelector('#modal .pick-pop .choices li:first-child button')?.textContent.trim()), '— no station —');
assert.equal(await p.locator('#modal .pick-pop .remove-stop').count(), 0, 'no Remove stop button in the list');
await swipe(190, box.bottom - 100, box.top + 120);
const after = await scrolls();
assert.ok(after.list > before.list, `the list scrolled (${before.list} → ${after.list})`);
assert.equal(after.modal, before.modal, 'the dialog did not');
// halfway: shaded at both ends
await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'); l.scrollTop = (l.scrollHeight - l.clientHeight) / 2; });
await p.waitForTimeout(200);
assert.deepEqual([await shade('up'), await shade('down')], [true, true], 'halfway: both');
await p.screenshot({ path: 'shots/route-plan-panel-middle.png' });
// at the end: shaded at the top only
for (let k = 0; k < 3; k++) await swipe(190, box.bottom - 100, box.top + 60);
assert.deepEqual([await shade('up'), await shade('down')], [true, false], 'at the end: shaded above only');
await p.screenshot({ path: 'shots/route-plan-panel.png' });
// swiped beyond its end: still not the dialog
await swipe(190, box.bottom - 40, box.top + 60);
await swipe(190, box.bottom - 40, box.top + 60);
assert.equal((await scrolls()).modal, before.modal, 'nor past the end of the list');
// typing in the search field: the keyboard comes up (300px); the list stays above it, the field and some stations in sight
await p.evaluate(() => { window.__keyboard = 300; window.visualViewport.dispatchEvent(new Event('resize')); });
await p.waitForTimeout(200);
const typing = await p.evaluate(() => {
  const pop = document.querySelector('#modal .pick-pop').getBoundingClientRect(), field = document.querySelector('#modal .pick-pop input').getBoundingClientRect();
  const shown = [...document.querySelectorAll('#modal .pick-pop [data-station-choice]')].filter(b => { const r = b.getBoundingClientRect(); return r.top >= field.bottom && r.bottom <= pop.bottom; }).length;
  return { bottom: pop.bottom, top: pop.top, field: field.top >= pop.top && field.bottom <= pop.bottom, shown };
});
assert.ok(typing.bottom <= 667 - 300 && typing.top >= 0, `above the keyboard (${JSON.stringify(typing)})`);
assert.ok(typing.field && typing.shown >= 2, `the field and some stations in sight (${JSON.stringify(typing)})`);
await p.screenshot({ path: 'shots/route-plan-panel-keyboard.png' });
// the keyboard gone: back where it was
await p.evaluate(() => { window.__keyboard = 0; window.visualViewport.dispatchEvent(new Event('resize')); });
await p.waitForTimeout(200);
assert.ok(Math.abs(await p.evaluate(() => document.querySelector('#modal .pick-pop').getBoundingClientRect().bottom) - box.bottom) < 1, 'keyboard gone: back down');
// typing, the field in focus: the list at the top of the screen (below the clock bar), growing down, so the matches left sit near the top,
// clear of the keyboard; also where the browser does not report the keyboard (as in some apps' web views: here
// __keyboard stays 0), and with its bar of suggestions over the list's foot
{
  const field = '#modal .pick-pop input[name="find-station"]';
  await p.focus(field);
  const name = await p.evaluate(() => [...document.querySelectorAll('#modal .pick-pop [data-station-choice]')].at(-1).textContent.trim());
  await p.fill(field, name.slice(0, 3));
  await p.waitForTimeout(200);
  const t = await p.evaluate(() => {
    const pop = document.querySelector('#modal .pick-pop').getBoundingClientRect();
    const shown = [...document.querySelectorAll('#modal .pick-pop [data-station-choice]')].filter(b => !b.parentElement.hidden);
    return { top: pop.top, bottom: pop.bottom, last: shown.at(-1)?.getBoundingClientRect().bottom, n: shown.length, bar: document.querySelector('.clock').getBoundingClientRect().bottom };
  });
  assert.ok(t.n >= 1, `some matches (${JSON.stringify(t)})`);
  assert.ok(t.top >= t.bar && t.top <= t.bar + 24, `at the top of the screen, just below the clock bar (which stays in reach) (${JSON.stringify(t)})`);
  assert.ok(t.last <= 667 * 0.45, `the last match well clear of the keyboard (${JSON.stringify(t)})`);
  await p.screenshot({ path: 'shots/route-plan-panel-typing.png' });
  // the reported keyboard up as well: still at the top, all of it above the keyboard
  await p.evaluate(() => { window.__keyboard = 300; window.visualViewport.dispatchEvent(new Event('resize')); });
  await p.waitForTimeout(200);
  const k = await p.evaluate(() => document.querySelector('#modal .pick-pop').getBoundingClientRect());
  assert.ok(k.top >= t.bar && k.top <= t.bar + 24 && k.bottom <= 667 - 300, `at the top, above the keyboard (${k.top}, ${k.bottom})`);
  // done typing (the field left, the keyboard gone): back down
  await p.fill(field, '');
  await p.evaluate(() => { document.activeElement.blur(); window.__keyboard = 0; window.visualViewport.dispatchEvent(new Event('resize')); });
  await p.waitForTimeout(200);
  assert.ok(Math.abs(await p.evaluate(() => document.querySelector('#modal .pick-pop').getBoundingClientRect().bottom) - box.bottom) < 1, 'done typing: back down');
}

await p.click('#modal [data-pick-close]');

// a short list, nothing to scroll (stop 2's wagons, or not short at all: then this is the same as above); a swipe on
// it, or on the dialog beside it, moves nothing
await open('#modal [data-pick-wagon="1"]');
const s = await p.evaluate(() => { const r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
assert.ok(667 - CUT - s.bottom >= 8 && 667 - CUT - s.bottom <= 16, 'this one too');
await swipe(190, s.bottom - 30, s.top + 10);
assert.equal((await scrolls()).modal, before.modal, 'a swipe on a short list: the dialog stays');
await swipe(190, s.top - 20, 60);
assert.equal((await scrolls()).modal, before.modal, 'a swipe on the dialog behind: it stays');
await p.click('#modal [data-pick-close]');
assert.notEqual(await overflow(), 'hidden', 'closed: the dialog can scroll again');
// closed: the dialog scrolls again (swiped beside the dialog's box: a swipe on a wagon would move the wagon)
await swipe(12, 300, 500); // (back up: the dialog may not reach much further down)
assert.notEqual((await scrolls()).modal, before.modal, 'closed: the dialog scrolls again');

assert.deepEqual(errors, []);
await b.close();
console.log('route-plan-panel ok');
