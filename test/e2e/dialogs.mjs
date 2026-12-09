// Every pop-up dialog can be closed both ways: the × at its top right, and a text button at its bottom.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain, setRoute, PRESS } from '../browser.mjs';

const browser = await launch();
for (const device of [{ viewport: { width: 1280, height: 900 } }, { viewport: { width: 375, height: 667 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]) {
const p = await (await browser.newContext(device)).newPage();
const errors = collectErrors(p, { console: true });
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p, { zoom: 1.3 });
await closeModals(p);

// checks the open dialog, closes it with `how`, and checks it is gone
async function check(name, how) {
  await p.waitForSelector('#modal:not([hidden]) .sheet');
  const x = p.locator('#modal .sheet-head > .close-x[data-close]');
  assert.equal(await x.count(), 1, `${name}: a × at the top`);
  // (both measured at once: the dialog may still be moving into place)
  const [box, sheet] = await p.evaluate(() => [document.querySelector('#modal .sheet-head > .close-x[data-close]'), document.querySelector('#modal .sheet')].map(e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; }));
  assert.ok(box.x + box.width > sheet.x + sheet.width - 40 && box.y < sheet.y + 40, `${name}: the × is at the top right`);
  // the × covers no text (any text in the dialog, scrolled to the top)
  const hits = await p.evaluate(() => {
    const x = document.querySelector('#modal .close-x').getBoundingClientRect();
    const out = [];
    const walker = document.createTreeWalker(document.querySelector('#modal .sheet'), NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('.close-x')) continue;
      const r = document.createRange(); r.selectNodeContents(n);
      for (const b of r.getClientRects()) if (b.right > x.left && b.left < x.right && b.bottom > x.top && b.top < x.bottom) out.push(n.textContent.trim().slice(0, 30));
    }
    return out;
  });
  assert.deepEqual(hits, [], `${name}: the × covers text`);
  const bottom = p.locator('#modal .sheet-body [data-close]').last();
  assert.ok(await bottom.count(), `${name}: a close button at the bottom`);
  const text = (await bottom.textContent()).trim();
  assert.ok(text.length > 1 && !/read on/i.test(text), `${name}: the bottom button says what it does (${text})`);
  const b = await bottom.boundingBox();
  assert.ok(b.y > sheet.y + sheet.height / 2 || sheet.height < 200, `${name}: at the bottom`);
  await (how === 'x' ? x : bottom).click();
  await p.waitForTimeout(150);
  assert.ok(await p.locator('#modal').isHidden(), `${name}: closed with the ${how === 'x' ? '×' : 'bottom button'}`);
}

// Finances, Trains and News: three buttons in a row under Cash and the focused item; no lists in the panel
const boxes = await p.evaluate(() => ['#finance-btn', '#trains-btn', '#news-btn', '#focus', '.cash-box'].map(q => { const r = document.querySelector(q)?.getBoundingClientRect(); return r && { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left) }; }));
const [fin, trn, nws, foc, cashBox] = boxes;
assert.ok(fin && trn && nws, 'the three buttons');
assert.ok(fin.top === trn.top && trn.top === nws.top && trn.left < fin.left && fin.left < nws.left, `in one row, in order ${JSON.stringify(boxes)}`);
assert.ok(fin.bottom <= foc.top && fin.bottom <= cashBox.top, 'above the focus tab and Cash (the deck over the folder)');
assert.ok(foc.left < cashBox.left, 'the focused item first, on the left; Cash on its right');
// each with a small line icon before its word (no ›, no counts), in one line: no taller than before
for (const [q, word] of [['#trains-btn', 'Trains'], ['#finance-btn', 'Finances'], ['#news-btn', 'News']]) {
  const b = await p.$eval(q, e => { const svg = e.querySelector('svg'), r = svg?.getBoundingClientRect(), t = e.querySelector('span')?.getBoundingClientRect();
    return { text: e.innerText.trim(), first: e.firstElementChild?.tagName, hidden: svg?.getAttribute('aria-hidden'), icon: r && { w: r.width, h: r.height, mid: r.top + r.height / 2 }, word: t && { left: t.left, mid: t.top + t.height / 2 }, iconRight: r?.right, height: e.getBoundingClientRect().height }; });
  assert.equal(b.text, word, `${q}: just the word`);
  assert.equal(b.first, 'svg', `${q}: the icon first`);
  assert.equal(b.hidden, 'true', `${q}: the icon is decoration`);
  assert.ok(b.iconRight <= b.word.left && Math.abs(b.icon.mid - b.word.mid) < 3, `${q}: the icon left of the word, on its line`);
  assert.ok(b.height <= 40, `${q}: one line high (${b.height})`);
}
// Trains: a row of engines, wider than the square icons; Buy Train: one engine (cab, chimney, three wheels), no plus
const tw = await p.$eval('#trains-btn svg', e => e.getBoundingClientRect().width / e.getBoundingClientRect().height);
assert.ok(tw > 1.15, `the Trains icon is wide (${tw.toFixed(2)})`);
assert.equal(await p.locator('#trains-btn svg mask').count(), 1, 'the engine behind hidden where the front one stands');
assert.equal(await p.locator('#tools [data-tool="train"] svg circle').count(), 3, 'Buy Train: an engine with three wheels');
// the panel's top rows share their edges: the focused item and Cash, the three buttons, the tools (and the minimap)
const edges = await p.evaluate(() => ['#focus', '.ledger-links button:first-child', '#tools .tool:first-child', '#minimap'].map(q => document.querySelector(q)).filter(e => e && e.offsetParent).map(e => Math.round(e.getBoundingClientRect().left)));
assert.equal(new Set(edges).size, 1, `left edges line up: ${edges}`);
const rights = await p.evaluate(() => ['.cash-box', '.ledger-links button:last-child', '#tools .tool:last-child', '#minimap'].map(q => document.querySelector(q)).filter(e => e && e.offsetParent).map(e => Math.round(e.getBoundingClientRect().right)));
assert.equal(new Set(rights).size, 1, `right edges line up: ${rights}`);
// the icons in the dim cream of the tool icons; only the words of buttons that open a dialog are gold
const cream = await p.$eval('#tools [data-tool="track"] svg', e => getComputedStyle(e).stroke);
for (const q of ['#tools [data-tool="train"] svg', '#trains-btn svg', '#finance-btn svg', '#news-btn svg']) assert.equal(await p.$eval(q, e => getComputedStyle(e).stroke), cream, `${q} in cream`);
assert.notEqual(await p.$eval('#trains-btn span', e => getComputedStyle(e).color), cream, 'the word stays gold');
assert.equal(await p.locator('#side #train-list, #side .news-entry').count(), 0, 'no train list or news button lower down the panel');
await p.click('#trains-btn'); await check('trains', 'x');
await p.click('#news-btn'); await check('news (button)', 'bottom');
const api = f => p.evaluate(f);
// a long dialog scrolls as a whole page, not inside its sheet; the ? and ×, the heading and the footer with Buy are
// all part of that page and move with it
if (device.viewport.width < 500) await p.setViewportSize({ width: 375, height: 480 }); // a small phone: the dialog must scroll
await p.keyboard.press('b');
await p.waitForSelector('#modal .buy');
await setRoute(p, [0, 1]); // (with a route: taller)
await p.evaluate(() => { document.getElementById('modal').scrollTop = 0; }); // (back at the top, after the clicks)
// (the dialog slides in: measure once it is still, however long that takes on a busy machine)
await p.waitForFunction(() => document.getAnimations().every(a => a.playState !== 'running'), null, { timeout: 15000 });
const parts = () => p.evaluate(() => { const r = q => document.querySelector(`#modal ${q}`).getBoundingClientRect().top; return { x: r('.close-x'), help: r('.help-x'), h1: r('.sheet-head h1'), foot: r('footer'), sheet: r('.sheet') }; });
const atTop = await parts();
const scrolled = await p.evaluate(() => {
  const m = document.getElementById('modal'), b = document.querySelector('#modal .sheet-body');
  const inner = b.scrollHeight - b.clientHeight, outer = m.scrollHeight - m.clientHeight;
  m.scrollTop = 200;
  return { inner, outer, by: m.scrollTop };
});
assert.equal(scrolled.inner, 0, 'nothing scrolls inside the sheet');
if (device.viewport.width < 500) assert.ok(scrolled.outer > 0, 'on a phone the Buy dialog is taller than the window: the page scrolls');
await p.waitForTimeout(100);
const after = await parts();
for (const k of ['x', 'help', 'h1', 'foot', 'sheet']) assert.ok(Math.abs(atTop[k] - after[k] - scrolled.by) < 1.5, `${k} moves with the page (${atTop[k]} → ${after[k]}, scrolled ${scrolled.by})`);
// the ? and × as they were: no disc behind them
assert.equal(await p.$eval('#modal .close-x', e => getComputedStyle(e).backgroundColor), 'rgba(0, 0, 0, 0)', 'no disc behind the ×');
await p.screenshot({ path: `shots/dialogs-buy-scrolled-${device.viewport.width}.png` });
await p.click('#modal .close-x');
await p.setViewportSize(device.viewport);
// buy a train
await p.keyboard.press('b'); await check('buy a train', 'x');
await p.keyboard.press('b'); await check('buy a train', 'bottom');
// refit
await pickTrain(p, line.train);
await p.click(`[data-edit="${line.train}"]`); await check('refit', 'bottom');
// retire (asks first), from the refit dialog
await pickTrain(p, line.train);
await p.click(`[data-edit="${line.train}"]`);
await p.click(`#modal [data-retire="${line.train}"]`); await check('retire', 'x');
// finances: company, stocks, take over, operate
await p.click('#finance-btn'); await check('finances', 'x');
await p.click('#finance-btn'); await p.click('[data-tab="stocks"]'); await check('stocks', 'bottom');
// the newspaper
await api(() => { const { game, api } = window.__game; api.announce(game, 'Extra!', 'Something happened.', 'economy'); });
await check('gazette', 'bottom');
await api(() => { const { game, api } = window.__game; api.announce(game, 'Extra!', 'Something else.', 'economy'); });
await check('gazette', 'x');
// the news archive
await p.click('#date'); await check('news archive', 'bottom');
// the game menu
await p.click('#game-btn'); await check('game menu', 'x');
// the annual report
await api(() => { const { game, advance } = window.__game; advance(game, 360 - (game.day % 360) + 1); });
for (let i = 0; i < 30 && !(await p.locator('#modal:not([hidden]) table.report').count()); i++) {
  if (await p.locator(PRESS).count()) await p.click(PRESS, { noWaitAfter: true }); // (urgent news over it: later)
  else if (await p.locator('#modal:not([hidden]) [data-close]').count()) await p.click('#modal .close-x', { noWaitAfter: true });
  await p.waitForTimeout(150);
}
await check('annual report', 'bottom');
await p.screenshot({ path: `shots/dialogs-${device.viewport.width}.png` });
assert.deepEqual(errors, []);
}
await browser.close();
console.log('dialogs ok');
