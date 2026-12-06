// The route-and-wagons lists on a phone, as a panel near the bottom of the screen: a card with a visible bottom edge, a
// little above the bottom of what the screen shows (also when the page reaches further down, as in an app that frames
// it, here 47px), so it plainly ends there; a long list
// scrolls inside it, with "▾ n more" at its foot while some of it is below what shows and "▴ n more" at its top while
// some is above (a tap scrolls that way), a marked end ("14 stations");
// while it is open, the dialog behind it doesn't scroll, whatever is touched. (Safari on an iPhone
// passes a swipe on the panel on to the dialog behind it, Chrome here doesn't: so the dialog itself must not scroll.)
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain } from '../browser.mjs';

const CUT = 47;
const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
await ctx.addInitScript(cut => { // (the visible part, as the browser reports it: CUT px less than the page)
  const vv = new EventTarget();
  Object.defineProperties(vv, {
    height: { get: () => window.innerHeight - cut }, width: { get: () => window.innerWidth },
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
assert.ok(box.edge >= 1 && box.round >= 8, 'with a visible, rounded bottom edge');
assert.ok(box.left >= 6 && 375 - box.right >= 6, 'a card, its sides in sight too');
assert.ok(box.top > 80, 'and leaves the top of the dialog in sight');
const overflow = () => p.evaluate(() => getComputedStyle(document.getElementById('modal')).overflowY);
assert.equal(await overflow(), 'hidden', 'while a list is open, the dialog cannot scroll');
const before = await scrolls();
assert.ok(await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'); return l.scrollHeight > l.clientHeight; }), 'a list longer than its panel');
// no grab handle (the panel can't be dragged); a cue says how many more are below
assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('#modal .pick-pop'), '::before').content), 'none', 'no grab handle');
const cue = (way = 'down') => p.evaluate(way => { const c = document.querySelector(`#modal .pick-pop .more-cue.${way}`); return c && !c.hidden ? c.textContent.trim() : null; }, way);
assert.equal(await cue('up'), null, 'at the top: nothing above');
const more = await cue();
assert.match(more ?? '', /^▾ \d+ more$/, `a cue: more below (${more})`);
const hiddenBelow = await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'), b = l.getBoundingClientRect().bottom; return [...l.querySelectorAll('[data-station-choice]')].filter(e => e.getBoundingClientRect().bottom > b + 1).length; });
assert.equal(more, `▾ ${hiddenBelow} more`, 'counting those out of sight');
await p.screenshot({ path: 'shots/route-plan-panel-more.png' });
await swipe(190, box.bottom - 100, box.top + 120);
const after = await scrolls();
assert.ok(after.list > before.list, `the list scrolled (${before.list} → ${after.list})`);
assert.equal(after.modal, before.modal, 'the dialog did not');
// halfway: more above and below
await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'); l.scrollTop = (l.scrollHeight - l.clientHeight) / 2; });
await p.waitForTimeout(200);
assert.ok((await cue('up')) && (await cue('down')), 'halfway: both');
await p.screenshot({ path: 'shots/route-plan-panel-middle.png' });
await p.screenshot({ path: 'shots/route-plan-panel.png' });
// at the end: no cue; the end marked, in sight
for (let k = 0; k < 3; k++) await swipe(190, box.bottom - 100, box.top + 60);
assert.equal(await cue(), null, 'at the end: no cue');
const up = await cue('up');
const hiddenAbove = await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'), t = l.getBoundingClientRect().top; return [...l.querySelectorAll('[data-station-choice]')].filter(e => e.getBoundingClientRect().top < t - 1).length; });
assert.equal(up, `▴ ${hiddenAbove} more`, `above: how many (${up})`);
// a tap on it scrolls back up
const at = await p.evaluate(() => document.querySelector('#modal .pick-pop .choices').scrollTop);
await p.evaluate(() => document.querySelector('#modal .pick-pop .more-cue.up button').click());
await p.waitForTimeout(600);
assert.ok(await p.evaluate(() => document.querySelector('#modal .pick-pop .choices').scrollTop) < at, 'tapped: up');
for (let k = 0; k < 3; k++) await swipe(190, box.bottom - 100, box.top + 60);
const end = await p.evaluate(() => { const e = document.querySelector('#modal .pick-pop .list-end'), l = document.querySelector('#modal .pick-pop .choices'); return { text: e?.textContent.trim(), inSight: e && e.getBoundingClientRect().bottom <= l.getBoundingClientRect().bottom + 1 }; });
assert.deepEqual(end, { text: `${await p.evaluate(() => document.querySelectorAll('#modal [data-station-choice]').length)} stations`, inSight: true }, 'the end marked');
// swiped beyond its end: still not the dialog
await swipe(190, box.bottom - 40, box.top + 60);
await swipe(190, box.bottom - 40, box.top + 60);
assert.equal((await scrolls()).modal, before.modal, 'nor past the end of the list');
await p.click('#modal [data-pick-close]');

// a short list, nothing to scroll (stop 2's wagons: only "Same wagons as it came" and the kinds that suit the
// route... or not short at all: then this is the same as above); a swipe on it, or on the dialog beside it, moves nothing
await p.evaluate(() => document.querySelector('#modal [data-change="1"]')?.click());
await open('#modal [data-pick-wagon="1"]');
const s = await p.evaluate(() => { const r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
assert.ok(667 - CUT - s.bottom >= 8 && 667 - CUT - s.bottom <= 16, 'this one too');
await swipe(190, s.bottom - 30, s.top + 10);
assert.equal((await scrolls()).modal, before.modal, 'a swipe on a short list: the dialog stays');
await swipe(190, s.top - 20, 60);
assert.equal((await scrolls()).modal, before.modal, 'a swipe on the dialog behind: it stays');
await p.click('#modal [data-pick-close]');
assert.notEqual(await overflow(), 'hidden', 'closed: the dialog can scroll again');
// closed: the dialog scrolls again
await swipe(190, 500, 300);
assert.notEqual((await scrolls()).modal, before.modal, 'closed: the dialog scrolls again');

assert.deepEqual(errors, []);
await b.close();
console.log('route-plan-panel ok');
