// The pause is always at hand: with a dialog open, the clock bar stays above it, live (the date, pause, play), and the
// dialog opens below it; fast, zoom, Game and ? rest meanwhile. Not over the title screen. On a phone, by touch,
// and in a wide window.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, buildLine } from '../browser.mjs';

const b = await launch();
// what a tap or click at the middle of `sel` would reach
const reaches = (p, sel) => p.evaluate(s => {
  const r = document.querySelector(s).getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { at: [r.left + r.width / 2, r.top + r.height / 2], ok: !!hit?.closest(s) };
}, sel);
const speed = p => p.evaluate(() => +document.querySelector('#speed button.on').dataset.speed);

for (const [name, opts] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['wide', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await b.newContext(opts), p = await ctx.newPage(), errors = collectErrors(p);
  await p.goto(PAGE);
  // the title screen: no clock bar over it
  await p.waitForSelector('.intro', { timeout: 90000 });
  assert.equal((await reaches(p, '#date')).ok, false, `${name}: the title screen covers the clock`);
  await startGame(p);
  await buildLine(p); // (stations, for the lists below)
  await closeModals(p);
  await p.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
  assert.equal(await speed(p), 1, 'running');
  await p.evaluate(() => document.getElementById('finance-btn').click());
  await p.waitForSelector('#modal:not([hidden]) .sheet');
  // the dialog below the clock bar
  const at = await p.evaluate(() => ({ clock: document.querySelector('.clock').getBoundingClientRect().bottom, sheet: document.querySelector('#modal .sheet').getBoundingClientRect().top }));
  assert.ok(at.sheet >= at.clock, `${name}: the dialog opens below the clock bar (${JSON.stringify(at)})`);
  // the speed buttons reachable over it, and working; the date going on
  for (const k of [0, 1]) assert.ok((await reaches(p, `#speed [data-speed="${k}"]`)).ok, `${name}: speed ${k} reachable`);
  assert.ok((await reaches(p, '#date')).ok, `${name}: the date in sight`);
  const pause = await reaches(p, '#speed [data-speed="0"]');
  if (opts.hasTouch) await p.touchscreen.tap(...pause.at); else await p.mouse.click(...pause.at);
  assert.equal(await speed(p), 0, `${name}: paused from over the dialog`);
  assert.equal(await p.locator('#modal:not([hidden])').count(), 1, `${name}: the dialog stays open`);
  // fast, zoom, Game and ? rest while it is open
  for (const s of ['#speed [data-speed="2"]', '#zoom-in', '#game-btn', '#help-btn']) assert.equal((await reaches(p, s)).ok, false, `${name}: ${s} rests`);
  await p.screenshot({ path: `shots/pause-over-dialog-${name}.png` });
  await p.click('#modal [data-close]');
  // a list over a dialog stops at the bar, not under it: a station's list with its search field in use (on a phone,
  // at the top of the screen) and, in a window, one opening upwards from a button near the top
  await p.evaluate(() => document.querySelector('.tool[data-tool="train"]').click());
  await p.waitForSelector('#modal [data-add-stop]');
  await p.evaluate(() => document.querySelector('#modal [data-add-stop]').click());
  await p.waitForSelector('#modal .pick-pop input[name="find-station"]');
  await p.focus('#modal .pick-pop input[name="find-station"]');
  await p.waitForTimeout(300);
  const list = await p.evaluate(() => ({ clock: document.querySelector('.clock').getBoundingClientRect().bottom, list: document.querySelector('#modal .pick-pop').getBoundingClientRect().top }));
  assert.ok(list.list >= list.clock, `${name}: the station list below the bar (${JSON.stringify(list)})`);
  await p.click('#modal .pick-pop [data-pick-close]');
  if (!opts.hasTouch) {
    // in a short window, Add stop scrolled low: its list opens upwards (more room there), but not under the bar
    await p.setViewportSize({ width: 1280, height: 320 });
    await p.waitForTimeout(500); // (a list just closed: the next opens after a moment)
    await p.evaluate(() => { const m = document.getElementById('modal'), b = m.querySelector('[data-add-stop]'); m.scrollTop += b.getBoundingClientRect().top - 220; b.click(); });
    await p.waitForSelector('#modal .pick-pop');
    await p.waitForTimeout(200);
    const up = await p.evaluate(() => ({ bar: document.querySelector('.clock').getBoundingClientRect().bottom, list: document.querySelector('#modal .pick-pop').getBoundingClientRect().top, button: document.querySelector('#modal [data-add-stop]').getBoundingClientRect().top }));
    assert.ok(up.list >= up.bar, `${name}: a list opening upwards stops at the bar (${JSON.stringify(up)})`);
    await p.click('#modal .pick-pop [data-pick-close]');
  }
  await closeModals(p);
  for (const s of ['#speed [data-speed="2"]', '#zoom-in', '#game-btn', '#help-btn']) assert.ok((await reaches(p, s)).ok, `${name}: ${s} back once the dialog is closed`);
  assert.deepEqual(errors, []);
  await ctx.close();
}
await b.close();
console.log('ok');
