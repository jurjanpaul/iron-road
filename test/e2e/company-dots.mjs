// A railroad's colour dot sits just before its name, on the name's first line, also when the name wraps on a phone.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await p.evaluate(() => {
  const { game, api } = window.__game;
  api.addRival(game).name = 'Allegheny Central';
  api.addRival(game).name = 'Chesapeake & Western';
});

// each dot: left of the name's first letter, centred within the first letter's line
const dots = () => p.evaluate(() => [...document.querySelectorAll('.co')].map(co => {
  const dot = co.querySelector('.co-dot');
  const walk = document.createTreeWalker(co, NodeFilter.SHOW_TEXT); // the name's first text (it may be a link)
  let text; while ((text = walk.nextNode()) && !text.textContent.trim());
  const range = document.createRange();
  const start = text.textContent.search(/\S/);
  range.setStart(text, start); range.setEnd(text, start + 1);
  const d = dot?.getBoundingClientRect(), c = range.getClientRects()[0];
  return { name: co.textContent.trim(), dot: d && { left: d.left, right: d.right, mid: (d.top + d.bottom) / 2 }, first: { left: c.left, top: c.top, bottom: c.bottom }, lines: Math.round(co.getBoundingClientRect().height / c.height) };
}));
const check = (list, where) => {
  assert.ok(list.length >= 3, `${where}: all railroads listed`);
  for (const { name, dot, first } of list) {
    assert.ok(dot, `${where}: ${name} has a dot`);
    assert.ok(dot.right <= first.left + 0.5 && first.left - dot.right < 12, `${where}: ${name}'s dot sits just before the name ${JSON.stringify({ dot, first })}`);
    assert.ok(dot.mid > first.top && dot.mid < first.bottom, `${where}: ${name}'s dot is on the name's first line ${JSON.stringify({ dot, first })}`);
  }
};

await p.click('#finance-btn');
await p.click('[data-tab="stocks"]');
await p.waitForTimeout(300);
const list = await dots();
assert.ok(list.some(d => d.lines > 1), 'a name wraps on a phone (the case being tested)');
check(list, 'stock market');
await p.screenshot({ path: 'shots/company-dots.png' });

// a rival's station names its railroad in the panel, with the same dot
await p.click('#modal [data-close]');
await p.evaluate(() => {
  const { game, api, scene } = window.__game;
  const r = game.rivals[0], c = game.world.cities[3];
  api.placeStation(game, c.x, c.y, r.id);
  scene.redrawStations();
});
const panel = await p.evaluate(() => {
  const s = window.__game.game.stations.at(-1);
  return { x: s.x, y: s.y };
});
await p.evaluate(({ x, y }) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.5), panel);
await p.waitForTimeout(300);
const { x, y } = await p.evaluate(({ x, y }) => {
  const { scene } = window.__game; const v = scene.viewport(); const r = scene.app.canvas.getBoundingClientRect();
  return { x: r.left + ((x + 0.5) * 32 - v.x) * scene.view.z, y: r.top + ((y + 0.5) * 32 - v.y) * scene.view.z };
}, panel);
await p.touchscreen.tap(x, y);
await p.waitForSelector('#context .co');
const inPanel = await dots();
assert.equal(inPanel.length, 1);
const [{ name, dot, first }] = inPanel;
assert.ok(dot && dot.right <= first.left + 0.5 && dot.mid > first.top && dot.mid < first.bottom, `panel: ${name}'s dot before the name`);

assert.deepEqual(errors, []);
await b.close();
console.log('company dots ok');
