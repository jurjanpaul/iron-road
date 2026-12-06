// The route-and-wagons lists on a phone, as a panel from the bottom of the screen: it ends at the bottom of what the
// screen shows (also when the page reaches further down, as in an app that frames it, here 47px); a long list
// scrolls inside it; while it is open, the dialog behind it doesn't scroll, whatever is touched. (Safari on an iPhone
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
const box = await p.evaluate(() => { const r = document.querySelector('#modal .pick-pop').getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; });
assert.equal(Math.round(box.bottom), 667 - CUT, `the panel ends where the screen does (${box.bottom})`);
assert.ok(box.top > 80, 'and leaves the top of the dialog in sight');
const overflow = () => p.evaluate(() => getComputedStyle(document.getElementById('modal')).overflowY);
assert.equal(await overflow(), 'hidden', 'while a list is open, the dialog cannot scroll');
const before = await scrolls();
assert.ok(await p.evaluate(() => { const l = document.querySelector('#modal .pick-pop .choices'); return l.scrollHeight > l.clientHeight; }), 'a list longer than its panel');
await swipe(190, box.bottom - 40, box.top + 120);
const after = await scrolls();
assert.ok(after.list > before.list, `the list scrolled (${before.list} → ${after.list})`);
assert.equal(after.modal, before.modal, 'the dialog did not');
await p.screenshot({ path: 'shots/route-plan-panel.png' });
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
assert.equal(Math.round(s.bottom), 667 - CUT);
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
