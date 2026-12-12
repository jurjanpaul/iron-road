// The pause is always at hand: with a dialog open, the clock bar stays above it, live (the date, pause, play), and the
// dialog opens below it; fast, zoom, Game and ? rest meanwhile. Not over the title screen. On a phone, by touch,
// and in a wide window.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, collectErrors, buildLine } from '../browser.mjs';

const browser = await launch();
// what a tap or click at the middle of `sel` would reach
const reaches = (page, sel) => page.evaluate(selector => {
  const rect = document.querySelector(selector).getBoundingClientRect(), hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  return { at: [rect.left + rect.width / 2, rect.top + rect.height / 2], ok: !!hit?.closest(selector) };
}, sel);
const speed = page => page.evaluate(() => +document.querySelector('#speed button.on').dataset.speed);

for (const [name, opts] of [['phone', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }], ['wide', { viewport: { width: 1280, height: 800 } }]]) {
  const ctx = await browser.newContext(opts), page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(PAGE);
  // the title screen: no clock bar over it
  await page.waitForSelector('.intro', { timeout: 90000 });
  assert.equal((await reaches(page, '#date')).ok, false, `${name}: the title screen covers the clock`);
  await startGame(page);
  await buildLine(page); // (stations, for the lists below)
  await closeModals(page);
  await page.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
  assert.equal(await speed(page), 1, 'running');
  await page.evaluate(() => document.getElementById('finance-btn').click());
  await page.waitForSelector('#modal:not([hidden]) .sheet');
  // the dialog below the clock bar
  const at = await page.evaluate(() => ({ clock: document.querySelector('.clock').getBoundingClientRect().bottom, sheet: document.querySelector('#modal .sheet').getBoundingClientRect().top }));
  assert.ok(at.sheet >= at.clock, `${name}: the dialog opens below the clock bar (${JSON.stringify(at)})`);
  // the speed buttons reachable over it, and working; the date going on
  for (const k of [0, 1]) assert.ok((await reaches(page, `#speed [data-speed="${k}"]`)).ok, `${name}: speed ${k} reachable`);
  assert.ok((await reaches(page, '#date')).ok, `${name}: the date in sight`);
  const pause = await reaches(page, '#speed [data-speed="0"]');
  if (opts.hasTouch) await page.touchscreen.tap(...pause.at); else await page.mouse.click(...pause.at);
  assert.equal(await speed(page), 0, `${name}: paused from over the dialog`);
  assert.equal(await page.locator('#modal:not([hidden])').count(), 1, `${name}: the dialog stays open`);
  // fast, zoom, Game and ? rest while it is open
  for (const selector of ['#speed [data-speed="2"]', '#zoom-in', '#game-btn', '#help-btn']) assert.equal((await reaches(page, selector)).ok, false, `${name}: ${selector} rests`);
  await page.screenshot({ path: `shots/pause-over-dialog-${name}.png` });
  await page.click('#modal [data-close]');
  // a list over a dialog stops at the bar, not under it: a station's list with its search field in use (on a phone,
  // at the top of the screen) and, in a window, one opening upwards from a button near the top
  await page.evaluate(() => document.querySelector('.tool[data-tool="train"]').click());
  await page.waitForSelector('#modal [data-add-stop]');
  await page.evaluate(() => document.querySelector('#modal [data-add-stop]').click());
  await page.waitForSelector('#modal .pick-pop input[name="find-station"]');
  await page.focus('#modal .pick-pop input[name="find-station"]');
  await page.waitForTimeout(300);
  const list = await page.evaluate(() => ({ clock: document.querySelector('.clock').getBoundingClientRect().bottom, list: document.querySelector('#modal .pick-pop').getBoundingClientRect().top }));
  assert.ok(list.list >= list.clock, `${name}: the station list below the bar (${JSON.stringify(list)})`);
  await page.click('#modal .pick-pop [data-pick-close]');
  if (!opts.hasTouch) {
    // in a short window, Add stop scrolled low: its list opens upwards (more room there), but not under the bar
    await page.setViewportSize({ width: 1280, height: 320 });
    await page.waitForTimeout(500); // (a list just closed: the next opens after a moment)
    await page.evaluate(() => { const modal = document.getElementById('modal'), button = modal.querySelector('[data-add-stop]'); modal.scrollTop += button.getBoundingClientRect().top - 220; button.click(); });
    await page.waitForSelector('#modal .pick-pop');
    await page.waitForTimeout(200);
    const up = await page.evaluate(() => ({ bar: document.querySelector('.clock').getBoundingClientRect().bottom, list: document.querySelector('#modal .pick-pop').getBoundingClientRect().top, button: document.querySelector('#modal [data-add-stop]').getBoundingClientRect().top }));
    assert.ok(up.list >= up.bar, `${name}: a list opening upwards stops at the bar (${JSON.stringify(up)})`);
    await page.click('#modal .pick-pop [data-pick-close]');
  }
  await closeModals(page);
  for (const selector of ['#speed [data-speed="2"]', '#zoom-in', '#game-btn', '#help-btn']) assert.ok((await reaches(page, selector)).ok, `${name}: ${selector} back once the dialog is closed`);
  assert.deepEqual(errors, []);
  await ctx.close();
}
await browser.close();
console.log('ok');
