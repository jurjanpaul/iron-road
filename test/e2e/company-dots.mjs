// A railroad's colour dot sits just before its name, on the name's first line, also when the name wraps on a phone.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, tapTile } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await page.evaluate(() => {
  const { game, api } = window.__game;
  api.addRival(game).name = 'Allegheny Central';
  api.addRival(game).name = 'Chesapeake & Western';
});

// each dot: left of the name's first letter, centred within the first letter's line
const dots = () => page.evaluate(() => [...document.querySelectorAll('.co')].map(co => {
  const dot = co.querySelector('.co-dot');
  const walk = document.createTreeWalker(co, NodeFilter.SHOW_TEXT); // the name's first text (it may be a link)
  let text; while ((text = walk.nextNode()) && !text.textContent.trim());
  const range = document.createRange();
  const start = text.textContent.search(/\S/);
  range.setStart(text, start); range.setEnd(text, start + 1);
  const dotRect = dot?.getBoundingClientRect(), lineRect = range.getClientRects()[0];
  return { name: co.textContent.trim(), dot: dotRect && { left: dotRect.left, right: dotRect.right, mid: (dotRect.top + dotRect.bottom) / 2 }, first: { left: lineRect.left, top: lineRect.top, bottom: lineRect.bottom }, lines: Math.round(co.getBoundingClientRect().height / lineRect.height) };
}));
const check = (list, where) => {
  assert.ok(list.length >= 3, `${where}: all railroads listed`);
  for (const { name, dot, first } of list) {
    assert.ok(dot, `${where}: ${name} has a dot`);
    assert.ok(dot.right <= first.left + 0.5 && first.left - dot.right < 12, `${where}: ${name}'s dot sits just before the name ${JSON.stringify({ dot, first })}`);
    assert.ok(dot.mid > first.top && dot.mid < first.bottom, `${where}: ${name}'s dot is on the name's first line ${JSON.stringify({ dot, first })}`);
  }
};

await page.click('#finance-btn');
await page.click('[data-tab="stocks"]');
await page.waitForTimeout(300);
const list = await dots();
assert.ok(list.some(entry => entry.lines > 1), 'a name wraps on a phone (the case being tested)');
check(list, 'stock market');
await page.screenshot({ path: 'shots/company-dots.png' });

// a rival's station names its railroad in the panel, with the same dot
await page.click('#modal [data-close]');
await page.evaluate(() => {
  const { game, api, scene } = window.__game;
  const rival = game.rivals[0], city = game.world.cities[3];
  api.placeStation(game, city.x, city.y, rival.id);
  scene.redrawStations();
});
const panel = await page.evaluate(() => {
  const station = window.__game.game.stations.at(-1);
  return { x: station.x, y: station.y };
});
await page.evaluate(({ x, y }) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.5), panel);
await page.waitForTimeout(300);
await tapTile(page, panel, { wait: 0 });
await page.waitForSelector('#context .co');
const inPanel = await dots();
assert.equal(inPanel.length, 1);
const [{ name, dot, first }] = inPanel;
assert.ok(dot && dot.right <= first.left + 0.5 && dot.mid > first.top && dot.mid < first.bottom, `panel: ${name}'s dot before the name`);

assert.deepEqual(errors, []);
await browser.close();
console.log('company dots ok');
