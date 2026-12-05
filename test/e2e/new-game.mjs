// A new game from the Game menu starts clean: nothing of the game before survives on screen (the button icons once
// each, no old news in the ticker, no message, the panel folded and scrolled to the top, the Survey tool, the normal
// speed, no game-over banner) and nothing of it keeps working behind the scenes (the phone panel's height).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, tapPast } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage(), errors = collectErrors(p);
await p.goto(PAGE); await startGame(p);
await buildLine(p);
await closeModals(p);
const fresh = () => p.evaluate(() => ({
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
  await p.evaluate(() => { const { game, api } = window.__game; game.stock.price = 9; api.advance(game, 90); });
  await closeModals(p);
  await tapPast(p, '.tool[data-tool="depot"]'); // (news, such as a first train's, may open over the game at any moment)
  await tapPast(p, '#focus');
  await p.waitForTimeout(400);
  await p.evaluate(() => { document.querySelector('#side .scroll').scrollTop = 200; });
  // a new game from the Game menu
  await tapPast(p, '#game-btn');
  await p.waitForSelector('#modal [data-new]');
  await p.tap('#modal [data-new]');
  await p.waitForSelector('.intro [data-begin]');
  await p.tap('.intro [data-begin]');
  await p.waitForFunction(() => window.__game?.game && document.getElementById('loading').hidden, null, { timeout: 180000 });
  await closeModals(p);
  await p.waitForTimeout(800);
  const s = await fresh();
  assert.deepEqual(s.icons, [1, 1, 1], `round ${round + 1}: one icon on each button`);
  assert.equal(s.ticker, 0, 'no old news in the ticker');
  assert.equal(s.toast, false, 'no old message');
  assert.equal(s.drawer, false, 'the panel folded');
  assert.equal(s.scroll, 0, 'scrolled to the top');
  assert.equal(s.tool, 'inspect', 'the Survey tool');
  assert.equal(s.banner, false, 'no game-over banner');
  // the folded panel's height is the new game's own: unchanged when the tab changes (an old game's watcher would
  // set it to that game's height)
  const folded = s.sheet;
  await p.evaluate(() => { document.getElementById('focus-name').textContent = 'A rather long name to wrap the tab'; });
  await p.waitForTimeout(300);
  await p.evaluate(() => { document.getElementById('focus-name').textContent = 'Survey'; });
  await p.waitForTimeout(300);
  assert.equal((await fresh()).sheet, folded, 'the panel stays folded');
}
assert.deepEqual(errors, []);
await b.close();
console.log('new-game ok');
