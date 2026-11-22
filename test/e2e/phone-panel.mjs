// Phone layout: nothing selectable, a draggable bottom panel whose collapsed state shows the whole toolbar,
// and only pause / play / fast.
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors } from '../browser.mjs';
const b = await launch();
for (const viewport of [{ width: 375, height: 667 }, { width: 390, height: 844 }]) {
  const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const p = await ctx.newPage();
  const errors = collectErrors(p);
  await p.goto(PAGE);
  await p.waitForSelector('.intro', { timeout: 60000 });
  const style = (sel, prop) => p.evaluate(([s, k]) => getComputedStyle(document.querySelector(s))[k], [sel, prop]);
  // the company name can still be edited and selected on the title screen
  assert.equal(await style('#company', 'webkitUserSelect'), 'text', 'inputs stay selectable');
  await p.tap('text=Begin');
  await ready(p);
  await p.waitForTimeout(400);

  // 1. nothing on screen can be selected (no iOS selection popup)
  for (const sel of ['body', '#date', '.tool span', '#cash', '#focus-name', '#context']) {
    assert.equal(await style(sel, 'webkitUserSelect'), 'none', `${sel} not selectable`);
    assert.equal(await style(sel, 'webkitTouchCallout') ?? 'none', 'none', `${sel} no callout`);
  }

  // 4. only pause, play and fast, drawn as icons (iOS turns the ❚❚ ▶ characters into emoji)
  assert.equal(await p.locator('#speed [data-speed]').count(), 3);
  assert.equal(await p.locator('#speed [data-speed] svg').count(), 3);
  assert.equal((await p.textContent('#speed')).trim(), '', 'no characters in the speed buttons');
  // the date stays on one line, even in September, and the bar fits the screen
  await p.evaluate(() => { const { game } = window.__game; game.date.month = 8; });
  await p.waitForFunction(() => /September/.test(document.querySelector('#date').textContent), null, { timeout: 5000 });
  const date = await p.evaluate(() => { const d = document.querySelector('#date'); return { h: d.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(d).lineHeight) || parseFloat(getComputedStyle(d).fontSize) * 1.35 }; });
  assert.ok(date.h < date.lh * 1.5, `date on one line (${date.h} vs line ${date.lh})`);
  const spill = await p.evaluate(() => { const d = document.querySelector('#date'); return d.scrollWidth - d.clientWidth; });
  assert.ok(spill <= 0, `the date fits its box (${spill}px over)`);
  const bar = await p.evaluate(() => [...document.querySelectorAll('.clock > *')].map(e => e.getBoundingClientRect()).map(r => [r.left, r.right]));
  for (const [l, r] of bar) assert.ok(l >= 0 && r <= viewport.width, `bar item inside the screen (${l}–${r})`);
  for (let k = 1; k < bar.length; k++) assert.ok(bar[k][0] >= bar[k - 1][1] - 0.5, 'bar items do not overlap');
  await p.screenshot({ path: `shots/phone-${viewport.height}-bar.png`, clip: { x: 0, y: 0, width: viewport.width, height: 80 } });

  // 3. collapsed, the whole toolbar is on screen
  const rect = sel => p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height }; }, sel);
  const tools = await rect('#tools');
  assert.ok(tools.bottom <= viewport.height - 2, `toolbar fully visible (${tools.bottom} of ${viewport.height})`);
  for (const t of await p.locator('.tool').all()) {
    const r = await t.boundingBox();
    assert.ok(r.y + r.height <= viewport.height - 2, 'each tool button fully visible');
  }
  // breathing room under the handle; no lines above or below the toolbar
  const grip = await p.evaluate(() => document.querySelector('#drawer-toggle span').getBoundingClientRect().bottom);
  const strip = await p.evaluate(() => Math.min(...[...document.querySelectorAll('.ledger button')].map(b => b.getBoundingClientRect().top)));
  assert.ok(strip - grip >= 12, `room under the handle (${(strip - grip).toFixed(1)}px)`);
  assert.equal(await style('.ledger', 'borderBottomWidth'), '0px', 'no line above the toolbar');
  assert.equal(await style('#context', 'borderTopWidth'), '0px', 'no line below the toolbar');
  const collapsed = (await rect('#side')).height;
  assert.ok(collapsed < viewport.height * 0.45, 'collapsed is a strip, not half the screen');
  await p.screenshot({ path: `shots/phone-${viewport.height}-collapsed.png` });

  // 2. the panel follows a finger dragging its handle, and stays where it is let go
  const cdp = await ctx.newCDPSession(p);
  const drag = async (fromY, toY) => {
    const x = viewport.width / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: fromY, id: 1 }] });
    for (let k = 1; k <= 8; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: fromY + ((toY - fromY) * k) / 8, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await p.waitForTimeout(450);
  };
  const handleY = async () => (await rect('#drawer-toggle')).top + 8;
  await drag(await handleY(), (await handleY()) - 180);
  const up = (await rect('#side')).height;
  assert.ok(Math.abs(up - (collapsed + 180)) < 12, `dragged up by 180 (${collapsed} → ${up})`);
  await p.screenshot({ path: `shots/phone-${viewport.height}-dragged.png` });
  await drag(await handleY(), (await handleY()) + 70);
  const down = (await rect('#side')).height;
  assert.ok(Math.abs(down - (up - 70)) < 12, `and down by 70, no snapping (${up} → ${down})`);
  // not past the top bar, not below the toolbar
  await drag(await handleY(), 0);
  const clock = await rect('.clock');
  assert.ok((await rect('#side')).top >= clock.bottom, 'stops below the date bar');
  await drag(await handleY(), viewport.height + 100);
  assert.ok(Math.abs((await rect('#side')).height - collapsed) < 2, 'stops at the collapsed strip');
  // dragging the cash strip works too, without opening the finances
  const cashY = (await rect('#cash')).top + 5;
  await drag(cashY, cashY - 120);
  assert.ok((await rect('#side')).height > collapsed + 100, 'dragged by the cash strip');
  assert.equal(await p.locator('#modal:not([hidden])').count(), 0, 'a drag is not a tap');
  // a tap on the handle still opens and closes it
  await p.tap('#drawer-toggle'); await p.waitForTimeout(450);
  assert.ok(Math.abs((await rect('#side')).height - collapsed) < 2, 'tap closes');
  await p.tap('#drawer-toggle'); await p.waitForTimeout(450);
  assert.ok((await rect('#side')).height > collapsed + 100, 'tap opens');
  assert.deepEqual(errors, []);
  await ctx.close();
}
console.log('phone panel ok');
await b.close();
