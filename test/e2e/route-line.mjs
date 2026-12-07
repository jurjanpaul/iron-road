// The route drawn as a route line: a gold line down the left through each stop's numbered dot (the dot is what you drag
// to move the stop); the station's name as large text (tap it for the list); the speed and the stop's × on its line; the
// train under it, with a ghost wagon at its back to add a wagon (none when the train is full). A wagon tapped shows its
// name with a × that takes it off; a tap elsewhere hides it. At the end of the line Add stop (an open dot), then "back to"
// the first stop.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, addStop, planOnPage } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const ids = await p.evaluate(() => {
  const { game, api } = window.__game;
  game.cash = 1e8;
  const towns = game.world.cities, served = [towns[0]];
  api.placeStation(game, towns[0].x, towns[0].y);
  while (game.stations.length < 3) {
    let best = null;
    for (const a of served) for (const c of towns) if (!served.includes(c)) { const d = Math.hypot(c.x - a.x, c.y - a.y); if (d > 5 && (!best || d < best.d)) best = { a, c, d }; }
    served.push(best.c);
    const path = api.findBuildPath(game.world, best.a, best.c);
    if (path && api.layTrack(game, path).ok) api.placeStation(game, best.c.x, best.c.y);
  }
  return game.stations.map(s => s.id);
});
const [A, B, C] = ids;
await closeModals(p);
await p.keyboard.press('b');
await p.waitForSelector('#modal .plan');
for (const id of [A, B, C]) await addStop(p, id);
const card = k => `#modal .plan-stop[data-k="${k}"]`;
const box = sel => p.locator(sel).first().boundingBox();

// no boxes round the stops; a line down the left through the numbered dots
const line = await p.$eval(card(0), el => { const s = getComputedStyle(el, '::before'); return { w: parseFloat(s.width), bg: s.backgroundColor, left: parseFloat(s.left), h: parseFloat(s.height) }; });
assert.ok(line.w >= 2 && line.h > 20 && line.bg !== 'rgba(0, 0, 0, 0)', `a line down from each stop's dot (${JSON.stringify(line)})`);
assert.equal(await p.$eval(card(0), el => getComputedStyle(el).borderTopWidth), '0px', 'no box round a stop');
const dots = await Promise.all([0, 1, 2].map(k => box(`${card(k)} .num`)));
const lineX = await p.$eval(card(0), (el, l) => el.getBoundingClientRect().left + l, line.left) + line.w / 2;
for (const d of dots) assert.ok(Math.abs(d.x + d.width / 2 - lineX) < 1.5, `each dot on the line (${d.x + d.width / 2} vs ${lineX})`);
assert.equal(await p.locator(`${card(1)} .num[data-grip]`).count(), 1, 'the dot is what you drag');
// and a ≡ handle at the end of its line, drawn (not a character), that drags it too
const h = await box(`${card(0)} .handle`), xb = await box(`${card(0)} .unstop`);
assert.ok(h && h.x > xb.x, 'the handle last on the line, after the ×');
assert.equal(await p.locator(`${card(0)} .handle[data-grip="0"] svg`).count(), 1, 'drawn');
assert.ok(h.width >= 28 && h.height >= 28, 'big enough to touch');

// the name as large text; speed and × on its line
const name = await box(`${card(0)} .station-pick`), speed = await box(`${card(0)} .speed`), x = await box(`${card(0)} .unstop`);
assert.ok(parseFloat(await p.$eval(`${card(0)} .station-pick`, el => getComputedStyle(el).fontSize)) >= 20, 'the name: large');
assert.equal(await p.$eval(`${card(0)} .station-pick`, el => getComputedStyle(el).borderTopWidth), '0px', 'as text, not a box');
for (const o of [speed, x]) assert.ok(Math.abs(o.y + o.height / 2 - (name.y + name.height / 2)) < 6, 'speed and × on the name’s line');
assert.ok(name.x < speed.x && speed.x < x.x, 'name, speed, ×');
assert.ok(speed.x - (name.x + name.width) <= 14, `the speed right after the name (${speed.x - (name.x + name.width)}px)`);
const head = await box(`${card(0)} .plan-head`), hd = await box(`${card(0)} .handle`);
assert.ok(hd.x + hd.width >= head.x + head.width - 1 && hd.x - (x.x + x.width) <= 12, '× and the handle at the right end');

// the train under it, the ghost wagon at its back (left); no Add wagon button, no × under the wagons
assert.equal(await p.locator('#modal .add-wagon').count(), 0, 'no Add wagon button');
assert.equal(await p.locator('#modal .wagon-x').count(), 0, 'no × until a wagon is tapped');
const first = await p.$eval(`${card(0)} .train`, t => t.firstElementChild.className);
assert.match(first, /ghost-wagon/, 'the ghost wagon first: at the back');
const ghost = await box(`${card(0)} .ghost-wagon`), wagon = await box(`${card(0)} .train .w`);
assert.ok(Math.abs(ghost.y + ghost.height - (wagon.y + wagon.height)) < 2, 'on the same track as the wagons');
assert.ok(ghost.x >= name.x - 1, 'the train right of the line, under the name');
await p.click(`${card(0)} .ghost-wagon`);
await p.waitForSelector('#modal .wagons-pop');
const had = (await planOnPage(p))[0].wagons.length;
await p.click('#modal [data-wagon-choice="coal"]');
assert.equal((await planOnPage(p))[0].wagons.length, had + 1, 'the ghost wagon adds a wagon');

// a full train: no ghost wagon (and the trains keep their scale)
const MAX = await p.evaluate(() => window.__game.api.MAX_CARS);
while ((await planOnPage(p))[0].wagons.length < MAX) { await p.click(`${card(0)} .ghost-wagon`); await p.click('#modal [data-wagon-choice="coal"]'); }
assert.equal(await p.locator(`${card(0)} .ghost-wagon`).count(), 0, 'full: no ghost wagon');
assert.equal(await p.locator(`${card(1)} .ghost-wagon`).count(), 1, 'the others still have one');

// a wagon tapped: its name with a × (that takes it off); a tap elsewhere hides it
const n0 = (await planOnPage(p))[1].wagons.length;
const lastName = await p.getAttribute(`${card(1)} .train .w >> nth=0`, 'data-name');
await p.tap(`${card(1)} .train .w >> nth=0`);
const tag = p.locator(`${card(1)} .wagon-tag`);
assert.equal(await tag.count(), 1, 'tapped: its name');
assert.match(await tag.textContent(), new RegExp(lastName, 'i'), 'the leftmost: the last added');
await p.waitForTimeout(2500);
assert.equal(await tag.count(), 1, 'it stays while you reach for the ×');
await p.tap('#modal .plan .summary');
assert.equal(await p.locator('#modal .wagon-tag').count(), 0, 'a tap elsewhere hides it');
await p.tap(`${card(1)} .train .w >> nth=0`);
await p.tap(`${card(1)} .wagon-tag .wagon-x`);
assert.equal((await planOnPage(p))[1].wagons.length, n0 - 1, 'its × takes it off');

// the end of the line: Add stop as an open dot, then back to the first stop
const add = await box('#modal .route-end [data-add-stop]'), openDot = await box('#modal .route-end .dot.open');
assert.ok(Math.abs(openDot.x + openDot.width / 2 - lineX) < 1.5, 'Add stop’s dot on the line');
assert.ok(Math.abs(add.y + add.height / 2 - (openDot.y + openDot.height / 2)) < 6, 'beside it');
assert.equal(await p.locator('#modal .route-end .route-back .dot svg').count(), 1, 'its arrow drawn, not a character (an emoji on an iPhone)');
assert.doesNotMatch(await p.textContent('#modal .route-end .route-back'), /↩/);
assert.match(await p.textContent('#modal .route-end .route-back'), new RegExp(`back to ${await p.evaluate(i => window.__game.game.stations[i].name, A)}`));

// dragged by its handle (touch): stop 3 to the top
{
  const before = (await planOnPage(p)).map(s => s.station);
  const g = await box(`${card(2)} .handle`), top = await box(card(0));
  const cdp = await ctx.newCDPSession(p), x0 = g.x + g.width / 2, y0 = g.y + g.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let s = 1; s <= 10; s++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0, y: y0 + ((top.y + 5 - y0) * s) / 10, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(200);
  assert.deepEqual((await planOnPage(p)).map(s => s.station), [before[2], before[0], before[1]], 'moved by its handle');
}

assert.deepEqual(errors, []);
await b.close();
console.log('route-line: ok');
