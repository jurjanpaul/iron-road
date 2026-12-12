// The panel: a dark deck (Trains/Finances/News, the minimap, the tools) over a folder whose tab names what is in focus,
// with the cash on the deck beside the tab; the details scroll behind a window in the folder's cover. On a phone the
// folded panel still shows the tab. And the button rules: brass for ordinary actions, the chosen tool outlined (not
// gold), a red yes for what can't be undone.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const b = await launch();
for (const device of [{ viewport: { width: 1280, height: 800 } }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
  const phone = !!device.isMobile, p = await b.newPage(device), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p);
  const line = await buildLine(p); await closeModals(p);
  await p.evaluate(() => { window.__game.game.speed = 0; });
  await pickTrain(p, line.train); await p.waitForTimeout(300);
  const box = q => p.$eval(q, e => { const r = e.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });

  // top to bottom: the buttons, (the minimap,) the tools, then the tab with the cash beside it, then the folder
  const nav = await box('.ledger-links'), tools = await box('#tools'), tab = await box('#focus'), cash = await box('.cash-box'), folder = await box('.folder');
  if (!phone) { const map = await box('#minimap'); assert.ok(nav.bottom <= map.top && map.bottom <= tools.top, 'buttons, minimap, tools'); }
  assert.ok(nav.bottom <= tools.top && tools.bottom <= tab.top, 'the deck over the tab');
  assert.ok(Math.abs(tab.bottom - folder.top) < 1, 'the tab sits on the folder');
  assert.ok(cash.left >= tab.right - 1 && cash.bottom <= folder.top + 1, 'the cash on the deck beside the tab');
  // the tab keeps its width whatever the cash, up to hundreds of millions, and stays 14px clear of it
  const tabWidth = async cash => { await p.evaluate(c => { window.__game.game.cash = c; }, cash); await p.waitForTimeout(700); return (await box('#focus')).right; };
  const narrow = await tabWidth(1000), wide = await tabWidth(999999999);
  assert.equal(wide, narrow, 'the tab the same width for 1,000 and 999,999,999');
  const gap = (await p.$eval('#cash', e => e.getBoundingClientRect().left)) - (await box('#focus')).right;
  assert.ok(gap >= 13, `the cash clear of the tab (${gap}px)`);
  assert.ok(await p.$eval('#cash', e => e.scrollWidth <= e.clientWidth + 1), 'and fits');
  // room in the tab for the tools' names, beside the most cash: "New Station" in full (the panel is wider on a computer)
  if (!phone) {
    await p.click('.tool[data-tool="depot"]'); await tabWidth(999999999);
    assert.equal(await p.textContent('#focus-name'), 'New Station');
    assert.ok(await p.$eval('#focus-name', e => e.scrollWidth <= e.clientWidth), '"New Station" not cut short');
    await p.click('.tool[data-tool="inspect"]'); await pickTrain(p, line.train);
  }
  await tabWidth(1000000);
  // "Cash" labelled as the tab's own label: not in italics, in small capitals
  const label = sel => p.$eval(sel, e => { const c = getComputedStyle(e); return { style: c.fontStyle, transform: c.textTransform, size: c.fontSize, color: c.color, spacing: c.letterSpacing }; });
  assert.deepEqual(await label('.cash-box small'), await label('#focus small'), '"Cash" styled as the tab\'s label');
  // the tab names the train, in full on a phone; the details don't repeat it
  assert.equal(await p.textContent('#focus-name'), await p.evaluate(id => window.__game.game.trains.find(t => t.id === id).name, line.train));
  assert.equal(await p.locator('#context h2').count(), 0, 'no repeated name in the details');
  // the details scroll behind the folder's window: inside the folder, with a frame of the cover around it
  const scroll = await box('#side .scroll');
  assert.ok(scroll.top > folder.top && scroll.left > folder.left && scroll.right < folder.right, 'a window in the cover');
  assert.ok(await p.$eval('#side .scroll', e => e.closest('.folder') !== null && getComputedStyle(e).overflowY === 'auto'), 'the details scroll in the window');

  // the folder with rounded corners, the tab on its left edge (its top left the tab's)
  const fr = await p.$eval('.folder', e => { const c = getComputedStyle(e); return [c.borderTopRightRadius, c.borderBottomLeftRadius, c.borderBottomRightRadius].map(parseFloat); });
  assert.ok(fr.every(v => v >= 10), `the folder's corners rounded (${fr})`);
  assert.ok(Math.abs(tab.left - folder.left) < 1, 'the tab on the left edge of the folder');

  // the tools in the order a beginner uses them: look around, build a station, lay track to the next, buy a train; and
  // last, the one for undoing
  assert.deepEqual(await p.$$eval('#tools .tool span', es => es.map(e => e.textContent)), ['Survey', 'Station', 'Lay Track', 'Buy Train', 'Remove Track']);
  // the button rules
  const tool = await p.$eval('#tools .tool.on', e => { const c = getComputedStyle(e); return { bg: c.backgroundImage, border: c.borderTopColor }; });
  assert.equal(tool.bg, 'none', 'the chosen tool is not filled gold');
  assert.equal(tool.border, 'rgb(236, 208, 138)', 'but outlined in gold');
  assert.ok(await p.$eval('#side [data-edit]', e => e.classList.contains('brass')), 'Change route & cars in brass');
  if (phone) {
    // folded down, the panel shows the tab with the name in full, and the handle has its room
    await p.evaluate(() => window.__game.ui?.sheet?.close?.());
    await p.evaluate(() => document.querySelector('#drawer-toggle').click());
    await p.waitForTimeout(400);
    if (await p.evaluate(() => document.body.classList.contains('drawer-open'))) { await p.evaluate(() => document.querySelector('#drawer-toggle').click()); await p.waitForTimeout(400); }
    const side = await box('#side'), t = await box('#focus');
    assert.ok(t.bottom <= side.bottom + 1 && t.bottom > side.bottom - 40, `folded, the tab shows at the bottom (${t.bottom} of ${side.bottom})`);
    const handle = await box('#drawer-toggle span'), nav2 = await box('.ledger-links button');
    assert.ok(nav2.top - handle.bottom >= 3, 'room under the handle');
    await p.screenshot({ path: 'shots/panel-layout-phone-folded.png' });
    // folded, the panel opens by dragging up from its top strip too: the three buttons, as before the tab moved down
    const btn = await box('#trains-btn');
    const x = (btn.left + btn.right) / 2, y0 = (btn.top + btn.bottom) / 2;
    const cdp = await p.context().newCDPSession(p);
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', y0);
    for (let k = 1; k <= 10; k++) { await touch('touchMove', y0 - k * 25); await p.waitForTimeout(16); }
    await touch('touchEnd'); await p.waitForTimeout(400);
    const after = await box('#side');
    assert.ok(after.top < side.top - 150, `dragged open from the buttons (${side.top} → ${after.top})`);
    assert.ok(!(await p.isVisible('#modal .sheet')), 'a drag is not a tap: no Trains window');
    // and closed and opened again by a tap on the top strip, beside the handle (not only on the handle itself)
    const h = await box('#drawer-toggle span');
    const tapAt = async () => { const sd = await box('#side'), bt = await box('#trains-btn'); await p.touchscreen.tap(h.right + 60, (sd.top + bt.top) / 2 + 2); await p.waitForTimeout(400); };
    await tapAt();
    const closed = await box('#side');
    assert.ok(closed.top > after.top + 100, `a tap on the strip closes it (${after.top} → ${closed.top})`);
    await tapAt();
    assert.ok((await box('#side')).top < closed.top - 100, 'and opens it again');
  } else await p.screenshot({ path: 'shots/panel-layout-desk.png' });

  // one look for what is chosen (a gold outline, a light wash): the speed too, not gold-filled
  const speed = await p.$eval('#speed button.on', e => { const c = getComputedStyle(e); return { bg: c.backgroundImage, shadow: c.boxShadow, color: c.backgroundColor }; });
  assert.equal(speed.bg, 'none'); assert.match(speed.shadow, /inset/, 'the chosen speed outlined');
  assert.notEqual(speed.color, 'rgb(201, 162, 74)', 'not filled with brass');
  // cargo chips can't be pressed: no outline
  if (!phone) {
    await p.locator('#context .sub a, #context p a').first().click(); await p.waitForTimeout(300);
    const chip = await p.$eval('#context .chip', e => getComputedStyle(e).borderTopColor);
    assert.equal(chip, 'rgba(0, 0, 0, 0)', 'a cargo chip has no outline');
    await pickTrain(p, line.train); await p.waitForTimeout(200);
  }

  // the Trains list and Finances: brass for their actions
  await p.click('#trains-btn'); await p.waitForTimeout(400);
  assert.ok(await p.$eval('#modal [data-edit]', e => e.classList.contains('brass')), 'Trains list: brass');
  await closeModals(p);
  await p.click('#finance-btn'); await p.waitForTimeout(400);
  const bonds = await p.$$eval('#modal .btn', bs => bs.filter(b => /bond/i.test(b.textContent)).map(b => b.classList.contains('brass')));
  assert.ok(bonds.length >= 1 && bonds.every(Boolean), `Issue and Repay a bond in brass (${bonds})`);
  await closeModals(p);
  // retiring, asked first: the yes in red
  await pickTrain(p, line.train); await p.click(`#side [data-edit="${line.train}"]`); await p.waitForTimeout(400);
  await p.click('#modal [data-retire]'); await p.waitForSelector('[data-confirm-retire]');
  assert.ok(await p.$eval('[data-confirm-retire]', e => e.classList.contains('danger')), 'the yes in red');
  await closeModals(p);

  // the newspaper's Close only leaves: an outline, not gold
  await p.evaluate(() => { const g = window.__game.game; g.speed = 2; });
  await p.waitForSelector('#modal .gazette, #modal [data-close].btn', { timeout: 20000 }).catch(() => {});
  await p.evaluate(() => { window.__game.game.speed = 0; });
  if (await p.locator('#modal .btn[data-close]').count()) assert.ok(await p.$eval('#modal .btn[data-close]', e => e.classList.contains('ghost')), 'Close in an outline');
  await closeModals(p);
  // the Help's current chapter: chosen
  await p.click('#help-btn'); await p.waitForTimeout(500);
  if (!phone) assert.match(await p.$eval('#help .help-toc li.on > a', e => getComputedStyle(e).boxShadow), /inset/, 'the current chapter outlined');
  await p.keyboard.press('Escape');

  assert.deepEqual(errors, []);
  await p.close();
}
await b.close();
console.log('panel-layout ok');
