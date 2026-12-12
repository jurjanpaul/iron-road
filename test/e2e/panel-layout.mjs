// The panel: a dark deck (Trains/Finances/News, the minimap, the tools) over a folder whose tab names what is in focus,
// with the cash on the deck beside the tab; the details scroll behind a window in the folder's cover. On a phone the
// folded panel still shows the tab. And the button rules: brass for ordinary actions, the chosen tool outlined (not
// gold), a red yes for what can't be undone.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const browser = await launch();
for (const device of [{ viewport: { width: 1280, height: 800 } }, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }]) {
  const phone = !!device.isMobile, page = await browser.newPage(device), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page);
  const line = await buildLine(page); await closeModals(page);
  await page.evaluate(() => { window.__game.game.speed = 0; });
  await pickTrain(page, line.train); await page.waitForTimeout(300);
  const box = selector => page.$eval(selector, element => { const rect = element.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }; });

  // top to bottom: the buttons, (the minimap,) the tools, then the tab with the cash beside it, then the folder
  const nav = await box('.ledger-links'), tools = await box('#tools'), tab = await box('#focus'), cash = await box('.cash-box'), folder = await box('.folder');
  if (!phone) { const map = await box('#minimap'); assert.ok(nav.bottom <= map.top && map.bottom <= tools.top, 'buttons, minimap, tools'); }
  assert.ok(nav.bottom <= tools.top && tools.bottom <= tab.top, 'the deck over the tab');
  assert.ok(Math.abs(tab.bottom - folder.top) < 1, 'the tab sits on the folder');
  assert.ok(cash.left >= tab.right - 1 && cash.bottom <= folder.top + 1, 'the cash on the deck beside the tab');
  // the tab keeps its width whatever the cash, up to hundreds of millions, and stays 14px clear of it
  const tabWidth = async cash => { await page.evaluate(cash => { window.__game.game.cash = cash; }, cash); await page.waitForTimeout(700); return (await box('#focus')).right; };
  const narrow = await tabWidth(1000), wide = await tabWidth(999999999);
  assert.equal(wide, narrow, 'the tab the same width for 1,000 and 999,999,999');
  const gap = (await page.$eval('#cash', element => element.getBoundingClientRect().left)) - (await box('#focus')).right;
  assert.ok(gap >= 13, `the cash clear of the tab (${gap}px)`);
  assert.ok(await page.$eval('#cash', element => element.scrollWidth <= element.clientWidth + 1), 'and fits');
  // room in the tab for the tools' names, beside the most cash: "New Station" in full (the panel is wider on a computer)
  if (!phone) {
    await page.click('.tool[data-tool="depot"]'); await tabWidth(999999999);
    assert.equal(await page.textContent('#focus-name'), 'New Station');
    assert.ok(await page.$eval('#focus-name', element => element.scrollWidth <= element.clientWidth), '"New Station" not cut short');
    await page.click('.tool[data-tool="inspect"]'); await pickTrain(page, line.train);
  }
  await tabWidth(1000000);
  // "Cash" labelled as the tab's own label: not in italics, in small capitals
  const label = sel => page.$eval(sel, element => { const style = getComputedStyle(element); return { style: style.fontStyle, transform: style.textTransform, size: style.fontSize, color: style.color, spacing: style.letterSpacing }; });
  assert.deepEqual(await label('.cash-box small'), await label('#focus small'), '"Cash" styled as the tab\'s label');
  // the tab names the train, in full on a phone; the details don't repeat it
  assert.equal(await page.textContent('#focus-name'), await page.evaluate(id => window.__game.game.trains.find(train => train.id === id).name, line.train));
  assert.equal(await page.locator('#context h2').count(), 0, 'no repeated name in the details');
  // the details scroll behind the folder's window: inside the folder, with a frame of the cover around it
  const scroll = await box('#side .scroll');
  assert.ok(scroll.top > folder.top && scroll.left > folder.left && scroll.right < folder.right, 'a window in the cover');
  assert.ok(await page.$eval('#side .scroll', element => element.closest('.folder') !== null && getComputedStyle(element).overflowY === 'auto'), 'the details scroll in the window');

  // the folder with rounded corners, the tab on its left edge (its top left the tab's)
  const fr = await page.$eval('.folder', element => { const style = getComputedStyle(element); return [style.borderTopRightRadius, style.borderBottomLeftRadius, style.borderBottomRightRadius].map(parseFloat); });
  assert.ok(fr.every(radius => radius >= 10), `the folder's corners rounded (${fr})`);
  assert.ok(Math.abs(tab.left - folder.left) < 1, 'the tab on the left edge of the folder');

  // the tools in the order a beginner uses them: look around, build a station, lay track to the next, buy a train; and
  // last, the one for undoing
  assert.deepEqual(await page.$$eval('#tools .tool span', es => es.map(element => element.textContent)), ['Survey', 'Station', 'Lay Track', 'Buy Train', 'Remove Track']);
  // the button rules
  const tool = await page.$eval('#tools .tool.on', element => { const style = getComputedStyle(element); return { bg: style.backgroundImage, border: style.borderTopColor }; });
  assert.equal(tool.bg, 'none', 'the chosen tool is not filled gold');
  assert.equal(tool.border, 'rgb(236, 208, 138)', 'but outlined in gold');
  assert.ok(await page.$eval('#side [data-edit]', element => element.classList.contains('brass')), 'Change route & cars in brass');
  if (phone) {
    // folded down, the panel shows the tab with the name in full, and the handle has its room
    await page.evaluate(() => window.__game.ui?.sheet?.close?.());
    await page.evaluate(() => document.querySelector('#drawer-toggle').click());
    await page.waitForTimeout(400);
    if (await page.evaluate(() => document.body.classList.contains('drawer-open'))) { await page.evaluate(() => document.querySelector('#drawer-toggle').click()); await page.waitForTimeout(400); }
    const side = await box('#side'), tab = await box('#focus');
    assert.ok(tab.bottom <= side.bottom + 1 && tab.bottom > side.bottom - 40, `folded, the tab shows at the bottom (${tab.bottom} of ${side.bottom})`);
    const handle = await box('#drawer-toggle span'), nav2 = await box('.ledger-links button');
    assert.ok(nav2.top - handle.bottom >= 3, 'room under the handle');
    await page.screenshot({ path: 'shots/panel-layout-phone-folded.png' });
    // folded, the panel opens by dragging up from its top strip too: the three buttons, as before the tab moved down
    const btn = await box('#trains-btn');
    const x = (btn.left + btn.right) / 2, y0 = (btn.top + btn.bottom) / 2;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await touch('touchStart', y0);
    for (let k = 1; k <= 10; k++) { await touch('touchMove', y0 - k * 25); await page.waitForTimeout(16); }
    await touch('touchEnd'); await page.waitForTimeout(400);
    const after = await box('#side');
    assert.ok(after.top < side.top - 150, `dragged open from the buttons (${side.top} → ${after.top})`);
    assert.ok(!(await page.isVisible('#modal .sheet')), 'a drag is not a tap: no Trains window');
    // and closed and opened again by a tap on the top strip, beside the handle (not only on the handle itself)
    const grip = await box('#drawer-toggle span');
    const tapAt = async () => { const sd = await box('#side'), bt = await box('#trains-btn'); await page.touchscreen.tap(grip.right + 60, (sd.top + bt.top) / 2 + 2); await page.waitForTimeout(400); };
    await tapAt();
    const closed = await box('#side');
    assert.ok(closed.top > after.top + 100, `a tap on the strip closes it (${after.top} → ${closed.top})`);
    await tapAt();
    assert.ok((await box('#side')).top < closed.top - 100, 'and opens it again');
  } else await page.screenshot({ path: 'shots/panel-layout-desk.png' });

  // one look for what is chosen (a gold outline, a light wash): the speed too, not gold-filled
  const speed = await page.$eval('#speed button.on', element => { const style = getComputedStyle(element); return { bg: style.backgroundImage, shadow: style.boxShadow, color: style.backgroundColor }; });
  assert.equal(speed.bg, 'none'); assert.match(speed.shadow, /inset/, 'the chosen speed outlined');
  assert.notEqual(speed.color, 'rgb(201, 162, 74)', 'not filled with brass');
  // cargo chips can't be pressed: no outline
  if (!phone) {
    await page.locator('#context .sub a, #context p a').first().click(); await page.waitForTimeout(300);
    const chip = await page.$eval('#context .chip', element => getComputedStyle(element).borderTopColor);
    assert.equal(chip, 'rgba(0, 0, 0, 0)', 'a cargo chip has no outline');
    await pickTrain(page, line.train); await page.waitForTimeout(200);
  }

  // the Trains list and Finances: brass for their actions
  await page.click('#trains-btn'); await page.waitForTimeout(400);
  assert.ok(await page.$eval('#modal [data-edit]', element => element.classList.contains('brass')), 'Trains list: brass');
  await closeModals(page);
  await page.click('#finance-btn'); await page.waitForTimeout(400);
  const bonds = await page.$$eval('#modal .btn', bs => bs.filter(button => /bond/i.test(button.textContent)).map(button => button.classList.contains('brass')));
  assert.ok(bonds.length >= 1 && bonds.every(Boolean), `Issue and Repay a bond in brass (${bonds})`);
  await closeModals(page);
  // retiring, asked first: the yes in red
  await pickTrain(page, line.train); await page.click(`#side [data-edit="${line.train}"]`); await page.waitForTimeout(400);
  await page.click('#modal [data-retire]'); await page.waitForSelector('[data-confirm-retire]');
  assert.ok(await page.$eval('[data-confirm-retire]', element => element.classList.contains('danger')), 'the yes in red');
  await closeModals(page);

  // the newspaper's Close only leaves: an outline, not gold
  await page.evaluate(() => { const game = window.__game.game; game.speed = 2; });
  await page.waitForSelector('#modal .gazette, #modal [data-close].btn', { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => { window.__game.game.speed = 0; });
  if (await page.locator('#modal .btn[data-close]').count()) assert.ok(await page.$eval('#modal .btn[data-close]', element => element.classList.contains('ghost')), 'Close in an outline');
  await closeModals(page);
  // the Help's current chapter: chosen
  await page.click('#help-btn'); await page.waitForTimeout(500);
  if (!phone) assert.match(await page.$eval('#help .help-toc li.on > a', element => getComputedStyle(element).boxShadow), /inset/, 'the current chapter outlined');
  await page.keyboard.press('Escape');

  assert.deepEqual(errors, []);
  await page.close();
}
await browser.close();
console.log('panel-layout ok');
