// Every pop-up dialog can be closed both ways: the × at its top right, and a text button at its bottom.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain, setRoute, PRESS } from '../browser.mjs';

const browser = await launch();
for (const device of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]) {
const page = await (await browser.newContext(device)).newPage();
const errors = collectErrors(page, { console: true });
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page, { zoom: 1.3 });
await closeModals(page);

// checks the open dialog, closes it with `how`, and checks it is gone
async function check(name, how) {
  await page.waitForSelector('#modal:not([hidden]) .sheet');
  const closeX = page.locator('#modal .sheet-head > .close-x[data-close]');
  assert.equal(await closeX.count(), 1, `${name}: a × at the top`);
  // (both measured at once: the dialog may still be moving into place)
  const [box, sheet] = await page.evaluate(() => [document.querySelector('#modal .sheet-head > .close-x[data-close]'), document.querySelector('#modal .sheet')].map(element => { const rect = element.getBoundingClientRect(); return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }; }));
  assert.ok(box.x + box.width > sheet.x + sheet.width - 40 && box.y < sheet.y + 40, `${name}: the × is at the top right`);
  // the × covers no text (any text in the dialog, scrolled to the top)
  const hits = await page.evaluate(() => {
    const closeRect = document.querySelector('#modal .close-x').getBoundingClientRect();
    const out = [];
    const walker = document.createTreeWalker(document.querySelector('#modal .sheet'), NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || node.parentElement.closest('.close-x')) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const rect of range.getClientRects()) if (rect.right > closeRect.left && rect.left < closeRect.right && rect.bottom > closeRect.top && rect.top < closeRect.bottom) out.push(node.textContent.trim().slice(0, 30));
    }
    return out;
  });
  assert.deepEqual(hits, [], `${name}: the × covers text`);
  const bottom = page.locator('#modal .sheet-body [data-close]').last();
  assert.ok(await bottom.count(), `${name}: a close button at the bottom`);
  const text = (await bottom.textContent()).trim();
  assert.ok(text.length > 1 && !/read on/i.test(text), `${name}: the bottom button says what it does (${text})`);
  const bottomBox = await bottom.boundingBox();
  assert.ok(bottomBox.y > sheet.y + sheet.height / 2 || sheet.height < 200, `${name}: at the bottom`);
  await (how === 'x' ? closeX : bottom).click();
  await page.waitForTimeout(150);
  assert.ok(await page.locator('#modal').isHidden(), `${name}: closed with the ${how === 'x' ? '×' : 'bottom button'}`);
}

// Finances, Trains and News: three buttons in a row under Cash and the focused item; no lists in the panel
const boxes = await page.evaluate(() => ['#finance-btn', '#trains-btn', '#news-btn', '#focus', '.cash-box'].map(selector => { const rect = document.querySelector(selector)?.getBoundingClientRect(); return rect && { top: Math.round(rect.top), bottom: Math.round(rect.bottom), left: Math.round(rect.left) }; }));
const [fin, trn, nws, foc, cashBox] = boxes;
assert.ok(fin && trn && nws, 'the three buttons');
assert.ok(fin.top === trn.top && trn.top === nws.top && trn.left < fin.left && fin.left < nws.left, `in one row, in order ${JSON.stringify(boxes)}`);
assert.ok(fin.bottom <= foc.top && fin.bottom <= cashBox.top, 'above the focus tab and Cash (the deck over the folder)');
assert.ok(foc.left < cashBox.left, 'the focused item first, on the left; Cash on its right');
// each with a small line icon before its word (no ›, no counts), in one line: no taller than before
for (const [selector, word] of [['#trains-btn', 'Trains'], ['#finance-btn', 'Finances'], ['#news-btn', 'News']]) {
  const look = await page.$eval(selector, element => { const svg = element.querySelector('svg'), iconRect = svg?.getBoundingClientRect(), textRect = element.querySelector('span')?.getBoundingClientRect();
    return { text: element.innerText.trim(), first: element.firstElementChild?.tagName, hidden: svg?.getAttribute('aria-hidden'), icon: iconRect && { w: iconRect.width, h: iconRect.height, mid: iconRect.top + iconRect.height / 2 }, word: textRect && { left: textRect.left, mid: textRect.top + textRect.height / 2 }, iconRight: iconRect?.right, height: element.getBoundingClientRect().height }; });
  assert.equal(look.text, word, `${selector}: just the word`);
  assert.equal(look.first, 'svg', `${selector}: the icon first`);
  assert.equal(look.hidden, 'true', `${selector}: the icon is decoration`);
  assert.ok(look.iconRight <= look.word.left && Math.abs(look.icon.mid - look.word.mid) < 3, `${selector}: the icon left of the word, on its line`);
  assert.ok(look.height <= 40, `${selector}: one line high (${look.height})`);
}
// Trains: a row of engines, wider than the square icons; Buy Train: one engine (cab, chimney, three wheels), no plus
const tw = await page.$eval('#trains-btn svg', element => element.getBoundingClientRect().width / element.getBoundingClientRect().height);
assert.ok(tw > 1.15, `the Trains icon is wide (${tw.toFixed(2)})`);
assert.equal(await page.locator('#trains-btn svg mask').count(), 1, 'the engine behind hidden where the front one stands');
assert.equal(await page.locator('#tools [data-tool="train"] svg circle').count(), 3, 'Buy Train: an engine with three wheels');
// the panel's top rows share their edges: the focused item and Cash, the three buttons, the tools (and the minimap)
const edges = await page.evaluate(() => ['#focus', '.ledger-links button:first-child', '#tools .tool:first-child', '#minimap'].map(selector => document.querySelector(selector)).filter(element => element && element.offsetParent).map(element => Math.round(element.getBoundingClientRect().left)));
assert.equal(new Set(edges).size, 1, `left edges line up: ${edges}`);
const rights = await page.evaluate(() => ['.cash-box', '.ledger-links button:last-child', '#tools .tool:last-child', '#minimap'].map(selector => document.querySelector(selector)).filter(element => element && element.offsetParent).map(element => Math.round(element.getBoundingClientRect().right)));
assert.equal(new Set(rights).size, 1, `right edges line up: ${rights}`);
// the icons in the dim cream of the tool icons; only the words of buttons that open a dialog are gold
const cream = await page.$eval('#tools [data-tool="track"] svg', element => getComputedStyle(element).stroke);
for (const selector of ['#tools [data-tool="train"] svg', '#trains-btn svg', '#finance-btn svg', '#news-btn svg']) assert.equal(await page.$eval(selector, element => getComputedStyle(element).stroke), cream, `${selector} in cream`);
assert.notEqual(await page.$eval('#trains-btn span', element => getComputedStyle(element).color), cream, 'the word stays gold');
assert.equal(await page.locator('#side #train-list, #side .news-entry').count(), 0, 'no train list or news button lower down the panel');
await page.click('#trains-btn'); await check('trains', 'x');
await page.click('#news-btn'); await check('news (button)', 'bottom');
const api = script => page.evaluate(script);
// a long dialog scrolls as a whole page, not inside its sheet; the ? and ×, the heading and the footer with Buy are
// all part of that page and move with it
if (device.viewport.width < 500) await page.setViewportSize({ width: 375, height: 480 }); // a small phone: the dialog must scroll
await page.keyboard.press('b');
await page.waitForSelector('#modal .buy');
await setRoute(page, [0, 1]); // (with a route: taller)
await page.evaluate(() => { document.getElementById('modal').scrollTop = 0; }); // (back at the top, after the clicks)
// (the dialog slides in: measure once it is still, however long that takes on a busy machine)
await page.waitForFunction(() => document.getAnimations().every(animation => animation.playState !== 'running'), null, { timeout: 15000 });
const parts = () => page.evaluate(() => { const topOf = selector => document.querySelector(`#modal ${selector}`).getBoundingClientRect().top; return { x: topOf('.close-x'), help: topOf('.help-x'), h1: topOf('.sheet-head h1'), foot: topOf('footer'), sheet: topOf('.sheet') }; });
const atTop = await parts();
const scrolled = await page.evaluate(() => {
  const modal = document.getElementById('modal'), body = document.querySelector('#modal .sheet-body');
  const inner = body.scrollHeight - body.clientHeight, outer = modal.scrollHeight - modal.clientHeight;
  modal.scrollTop = 200;
  return { inner, outer, by: modal.scrollTop };
});
assert.equal(scrolled.inner, 0, 'nothing scrolls inside the sheet');
if (device.viewport.width < 500) assert.ok(scrolled.outer > 0, 'on a phone the Buy dialog is taller than the window: the page scrolls');
await page.waitForTimeout(100);
const after = await parts();
for (const part of ['x', 'help', 'h1', 'foot', 'sheet']) assert.ok(Math.abs(atTop[part] - after[part] - scrolled.by) < 1.5, `${part} moves with the page (${atTop[part]} → ${after[part]}, scrolled ${scrolled.by})`);
// the ? and × as they were: no disc behind them
assert.equal(await page.$eval('#modal .close-x', element => getComputedStyle(element).backgroundColor), 'rgba(0, 0, 0, 0)', 'no disc behind the ×');
await page.screenshot({ path: `shots/dialogs-buy-scrolled-${device.viewport.width}.png` });
await page.click('#modal .close-x');
await page.setViewportSize(device.viewport);
// buy a train
await page.keyboard.press('b'); await check('buy a train', 'x');
await page.keyboard.press('b'); await check('buy a train', 'bottom');
// refit
await pickTrain(page, line.train);
await page.click(`[data-edit="${line.train}"]`); await check('refit', 'bottom');
// retire (asks first), from the refit dialog
await pickTrain(page, line.train);
await page.click(`[data-edit="${line.train}"]`);
await page.click(`#modal [data-retire="${line.train}"]`); await check('retire', 'x');
// finances: company, stocks, take over, operate
await page.click('#finance-btn'); await check('finances', 'x');
await page.click('#finance-btn'); await page.click('[data-tab="stocks"]'); await check('stocks', 'bottom');
// the newspaper
await api(() => { const { game, api } = window.__game; api.announce(game, 'Extra!', 'Something happened.', 'economy'); });
await check('gazette', 'bottom');
await api(() => { const { game, api } = window.__game; api.announce(game, 'Extra!', 'Something else.', 'economy'); });
await check('gazette', 'x');
// the news archive
await page.click('#date'); await check('news archive', 'bottom');
// the game menu
await page.click('#game-btn'); await check('game menu', 'x');
// the annual report
await api(() => { const { game, advance } = window.__game; advance(game, 360 - (game.day % 360) + 1); });
for (let i = 0; i < 30 && !(await page.locator('#modal:not([hidden]) table.report').count()); i++) {
  if (await page.locator(PRESS).count()) await page.click(PRESS, { noWaitAfter: true }); // (urgent news over it: later)
  else if (await page.locator('#modal:not([hidden]) [data-close]').count()) await page.click('#modal .close-x', { noWaitAfter: true });
  await page.waitForTimeout(150);
}
await check('annual report', 'bottom');
await page.screenshot({ path: `shots/dialogs-${device.viewport.width}.png` });
assert.deepEqual(errors, []);
}
await browser.close();
console.log('dialogs ok');
