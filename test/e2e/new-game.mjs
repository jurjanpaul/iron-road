// A new game from the Game menu starts clean: nothing of the game before survives on screen (the button icons once
// each, no old news in the ticker, no message, the panel folded and scrolled to the top, the Survey tool, the normal
// speed, no game-over banner) and nothing of it keeps working behind the scenes (the phone panel's height).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, tapPast } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage(), errors = collectErrors(page);
await page.goto(PAGE); await startGame(page);
await buildLine(page);
await closeModals(page);
const fresh = () => page.evaluate(() => ({
  icons: ['trains-btn', 'finance-btn', 'news-btn'].map(id => document.querySelectorAll(`#${id} svg`).length),
  ticker: document.getElementById('ticker').children.length,
  toast: document.getElementById('toast').classList.contains('show'),
  drawer: document.body.classList.contains('drawer-open'),
  sheet: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sheet-h')),
  scroll: document.querySelector('#side .scroll').scrollTop,
  tool: document.body.dataset.tool,
  banner: !document.getElementById('over-banner').hidden,
}));

for (let round = 0; round < 2; round++) {
  // leave the game in a state of its own: the panel opened and scrolled, another tool, a message, news in the ticker
  await page.evaluate(() => { const { game, api } = window.__game; game.stock.price = 9; api.advance(game, 90); });
  await closeModals(page);
  await tapPast(page, '.tool[data-tool="depot"]'); // (news, such as a first train's, may open over the game at any moment)
  await tapPast(page, '#focus');
  await page.waitForTimeout(400);
  await page.evaluate(() => { document.querySelector('#side .scroll').scrollTop = 200; });
  // a new game from the Game menu
  await tapPast(page, '#game-btn');
  await page.waitForSelector('#modal [data-new]');
  await page.tap('#modal [data-new]');
  await page.waitForSelector('.intro [data-begin]');
  await page.tap('.intro [data-begin]');
  await page.waitForFunction(() => window.__game?.game && document.getElementById('loading').hidden, null, { timeout: 180000 });
  await closeModals(page);
  await page.waitForTimeout(800);
  const state = await fresh();
  assert.deepEqual(state.icons, [1, 1, 1], `round ${round + 1}: one icon on each button`);
  assert.equal(state.ticker, 0, 'no old news in the ticker');
  assert.equal(state.toast, false, 'no old message');
  assert.equal(state.drawer, false, 'the panel folded');
  assert.equal(state.scroll, 0, 'scrolled to the top');
  assert.equal(state.tool, 'inspect', 'the Survey tool');
  assert.equal(state.banner, false, 'no game-over banner');
  // the folded panel's height is the new game's own: unchanged when the tab changes (an old game's watcher would
  // set it to that game's height)
  const folded = state.sheet;
  await page.evaluate(() => { document.getElementById('focus-name').textContent = 'A rather long name to wrap the tab'; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { document.getElementById('focus-name').textContent = 'Survey'; });
  await page.waitForTimeout(300);
  assert.equal((await fresh()).sheet, folded, 'the panel stays folded');
}
assert.deepEqual(errors, []);
await browser.close();
console.log('new-game ok');
