// The route drawn as a route line: a gold line down the left through each stop's numbered dot (the dot is what you drag
// to move the stop); the station's name as large text (tap it for the list); the speed and the stop's × on its line; the
// train under it, its engine at the right (every stop's engine in one column; a shorter train starts further right), and
// under the engine an Add wagon ▾ button (a small ghost button; none when the train is full).
// A wagon tapped shows its name with a × that takes it off; a tap elsewhere hides it. At the end of the line Add stop ▾
// (a ghost button as large as the station names, by an open dot), then "back to" the first stop.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, addStop, planOnPage, buildStations } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const ids = await buildStations(page, 3);
const [first, second, third] = ids;
await closeModals(page);
await page.keyboard.press('b');
await page.waitForSelector('#modal .plan');
for (const id of [first, second, third]) await addStop(page, id);
const card = index => `#modal .plan-stop[data-k="${index}"]`;
const box = sel => page.locator(sel).first().boundingBox();

// no boxes round the stops; a line down the left through the numbered dots
const line = await page.$eval(card(0), el => { const style = getComputedStyle(el, '::before'); return { w: parseFloat(style.width), bg: style.backgroundColor, left: parseFloat(style.left), h: parseFloat(style.height) }; });
assert.ok(line.w >= 2 && line.h > 20 && line.bg !== 'rgba(0, 0, 0, 0)', `a line down from each stop's dot (${JSON.stringify(line)})`);
assert.equal(await page.$eval(card(0), el => getComputedStyle(el).borderTopWidth), '0px', 'no box round a stop');
const dots = await Promise.all([0, 1, 2].map(index => box(`${card(index)} .num`)));
const lineX = await page.$eval(card(0), (el, offset) => el.getBoundingClientRect().left + offset, line.left) + line.w / 2;
for (const dot of dots) assert.ok(Math.abs(dot.x + dot.width / 2 - lineX) < 1.5, `each dot on the line (${dot.x + dot.width / 2} vs ${lineX})`);
assert.equal(await page.locator(`${card(1)} .num[data-grip]`).count(), 1, 'the dot is what you drag');
// and a ≡ handle at the end of its line, drawn (not a character), that drags it too
const handle = await box(`${card(0)} .handle`), xb = await box(`${card(0)} .unstop`);
assert.ok(handle && handle.x > xb.x, 'the handle last on the line, after the ×');
assert.equal(await page.locator(`${card(0)} .handle[data-grip="0"] svg`).count(), 1, 'drawn');
assert.ok(handle.width >= 28 && handle.height >= 28, 'big enough to touch');

// the name as large text, × and the handle at the right end of its line; no speed there (it is the engine's: tap it)
const name = await box(`${card(0)} .station-pick`), unstop = await box(`${card(0)} .unstop`);
assert.ok(parseFloat(await page.$eval(`${card(0)} .station-pick`, el => getComputedStyle(el).fontSize)) >= 20, 'the name: large');
assert.equal(await page.$eval(`${card(0)} .station-pick`, el => getComputedStyle(el).borderTopWidth), '0px', 'as text, not a box');
assert.ok(Math.abs(unstop.y + unstop.height / 2 - (name.y + name.height / 2)) < 6, '× on the name’s line');
assert.equal(await page.locator(`${card(0)} .plan-head .speed`).count(), 0, 'no speed on the stop’s line');
const head = await box(`${card(0)} .plan-head`), hd = await box(`${card(0)} .handle`);
assert.ok(hd.x + hd.width >= head.x + head.width - 1 && hd.x - (unstop.x + unstop.width) <= 12, '× and the handle at the right end');

// a long name wraps (in the same large type), its ▾ with its last word; × and the handle stay at the top right, level
// with the dot
await page.evaluate(id => { const game = window.__game.game; game.stations[id].name = 'Edinburgh Crossing Junction'; }, first);
await page.click(`${card(1)} .station-pick`); // (a redraw: a list opened and closed)
await page.click('#modal [data-pick-close]');
{
  const nm = await box(`${card(0)} .station-pick`), xx = await box(`${card(0)} .unstop`), dot = await box(`${card(0)} .num`), hh = await box(`${card(0)} .handle`);
  const size = parseFloat(await page.$eval(`${card(0)} .station-pick`, el => getComputedStyle(el).fontSize));
  assert.match(await page.textContent(`${card(0)} .station-pick`), /Junction/);
  {
    assert.ok(nm.height > size * 1.8, `wrapped over lines (${nm.height}px at ${size}px)`);
    assert.ok(size >= 20, 'still large');
    assert.ok(nm.x + nm.width <= xx.x + 1, 'never under the ×');
    assert.ok(Math.abs(xx.y + xx.height / 2 - (dot.y + dot.height / 2)) < 6 && Math.abs(hh.y + hh.height / 2 - (dot.y + dot.height / 2)) < 6, '× and handle level with the dot');
    const caret = await page.$eval(`${card(0)} .station-pick`, el => { const caretRect = el.querySelector('.caret').getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(el.firstChild); const rs = [...range.getClientRects()]; const last = rs.at(-1); return Math.abs(caretRect.bottom - last.bottom) < 12 && caretRect.left >= last.right - 1; });
    assert.ok(caret, 'the ▾ after the last word');
  }
}

// the engine tapped: its name and the train's speed (as it leaves this stop); a tap elsewhere hides it
await page.tap(`${card(0)} .train .engine`);
const etag = page.locator(`${card(0)} .engine-tag`);
assert.equal(await etag.count(), 1, 'tapped: a tag');
assert.match(await etag.textContent(), /Locomotion|[A-Z]/);
assert.match(await page.$eval(`${card(0)} .engine-tag i`, el => el.textContent), /^\d+ mph$/, 'the speed in italics');
assert.equal(await etag.locator('button').count(), 0, 'no × (an engine stays)');
await page.tap('#modal .plan .summary');
assert.equal(await page.locator('#modal .engine-tag').count(), 0, 'a tap elsewhere hides it');

// the train under it, and under its engine (right) Add wagon ▾: a small ghost button; no × under the wagons
assert.equal(await page.locator('#modal .ghost-wagon').count(), 0, 'no ghost wagon');
assert.equal(await page.locator('#modal .wagon-x').count(), 0, 'no × until a wagon is tapped');
const addW = `${card(0)} .add-wagon`;
assert.match(await page.textContent(addW), /^Add wagon\s*▾$/, 'Add wagon, with the list triangle');
assert.equal(await page.getAttribute(addW, 'class'), 'btn ghost small add-wagon', 'the game’s own small ghost button');
const engine0 = await box(`${card(0)} .train .engine`), train0 = await box(`${card(0)} .train`), aw = await box(addW);
assert.ok(Math.abs(aw.x + aw.width - (engine0.x + engine0.width)) < 1.5, `under the engine, its right edge in line with it (${aw.x + aw.width} vs ${engine0.x + engine0.width})`);
// the triangle level with the text, as in Add stop: on the baseline
const lift = sel => page.$eval(sel, el => getComputedStyle(el).verticalAlign);
assert.equal(await lift(`${addW} .caret`), 'baseline', 'its triangle on the baseline');
assert.ok(aw.y >= train0.y + train0.height && aw.y - (train0.y + train0.height) < 10, 'just under it');
assert.ok(aw.height <= 32, `not tall (${aw.height})`);
assert.ok(aw.x >= name.x - 1, 'the train right of the line, under the name');
await page.click(addW);
await page.waitForSelector('#modal .wagons-pop');
const had = (await planOnPage(page))[0].wagons.length;
await page.click('#modal [data-wagon-choice="coal"]');
assert.equal((await planOnPage(page))[0].wagons.length, had + 1, 'Add wagon adds a wagon');

// a shorter train ends where the others do: every stop's engine in one column
{
  const ends = await page.$$eval('#modal .plan-stop .train .engine', es => es.map(element => Math.round(element.getBoundingClientRect().right)));
  const lens = (await planOnPage(page)).map(st => st.wagons.length);
  assert.ok(new Set(lens).size > 1, `(trains of different lengths: ${lens})`);
  assert.ok(Math.max(...ends) - Math.min(...ends) <= 1, `the engines in one column (${ends})`);
}

// a full train: no Add wagon (and the trains keep their scale)
const MAX = await page.evaluate(() => window.__game.api.MAX_CARS);
while ((await planOnPage(page))[0].wagons.length < MAX) { await page.click(addW); await page.click('#modal [data-wagon-choice="coal"]'); }
assert.equal(await page.locator(addW).count(), 0, 'full: no Add wagon');
assert.equal(await page.locator(`${card(1)} .add-wagon`).count(), 1, 'the others still have one');

// a wagon tapped: its name with a × (that takes it off); a tap elsewhere hides it
const n0 = (await planOnPage(page))[1].wagons.length;
const lastName = await page.getAttribute(`${card(1)} .train .w >> nth=0`, 'data-name');
await page.tap(`${card(1)} .train .w >> nth=0`);
const tag = page.locator(`${card(1)} .wagon-tag`);
assert.equal(await tag.count(), 1, 'tapped: its name');
assert.match(await tag.textContent(), new RegExp(lastName, 'i'), 'the leftmost: the last added');
await page.waitForTimeout(2500);
assert.equal(await tag.count(), 1, 'it stays while you reach for the ×');
await page.tap('#modal .plan .summary');
assert.equal(await page.locator('#modal .wagon-tag').count(), 0, 'a tap elsewhere hides it');
await page.tap(`${card(1)} .train .w >> nth=0`);
await page.tap(`${card(1)} .wagon-tag .wagon-x`);
assert.equal((await planOnPage(page))[1].wagons.length, n0 - 1, 'its × takes it off');

// the end of the line: Add stop as an open dot, then back to the first stop
const add = await box('#modal .route-end [data-add-stop]'), openDot = await box('#modal .route-end .dot.open');
assert.ok(Math.abs(openDot.x + openDot.width / 2 - lineX) < 1.5, 'Add stop’s dot on the line');
assert.ok(Math.abs(add.y + add.height / 2 - (openDot.y + openDot.height / 2)) < 6, 'beside it');
assert.match(await page.textContent('#modal .route-end [data-add-stop]'), /^Add stop\s*▾$/, 'Add stop, with the list triangle');
assert.match(await page.getAttribute('#modal .route-end [data-add-stop]', 'class'), /\bbtn ghost\b/, 'a ghost button');
const font = sel => page.$eval(sel, el => { const style = getComputedStyle(el); return `${style.fontFamily} ${style.fontWeight} ${style.fontSize}`; });
assert.equal(await font('#modal .route-end [data-add-stop]'), await font(`${card(0)} .station-pick`), 'as large as the station names');
assert.ok(Math.abs(add.x - name.x) < 1.5, 'in line with the station names');
assert.equal(await page.locator('#modal .route-end .route-back .dot svg').count(), 1, 'its arrow drawn, not a character (an emoji on an iPhone)');
assert.doesNotMatch(await page.textContent('#modal .route-end .route-back'), /↩/);
const lineColor = await page.$eval(card(0), el => getComputedStyle(el, '::before').backgroundColor);
assert.equal(await page.$eval('#modal .route-back .dot', el => getComputedStyle(el).color), lineColor, 'the arrow in the line’s colour');
assert.match(await page.textContent('#modal .route-end .route-back'), new RegExp(`back to ${await page.evaluate(id => window.__game.game.stations[id].name, first)}`));

// the wagons the train needs: of each kind the most any stop has, added up (said by kind); the price counts those
{
  await page.click(`${card(2)} .add-wagon`); await page.click('#modal [data-wagon-choice="mail"]');
  const plan = await planOnPage(page), most = {};
  for (const st of plan) { const here = {}; for (const cargo of st.wagons) here[cargo] = (here[cargo] ?? 0) + 1; for (const [cargo, count] of Object.entries(here)) most[cargo] = Math.max(most[cargo] ?? 0, count); }
  const need = Object.values(most).reduce((a, b) => a + b, 0), longest = Math.max(...plan.map(st => st.wagons.length));
  assert.ok(need > longest, `(a plan where that differs from the longest set: ${need} vs ${longest})`);
  const text = await page.textContent('#modal .plan .summary');
  assert.match(text, new RegExp(`needs ${need} wagons: `), `the summary (${text})`);
  assert.match(text, /\d+ mail/, 'by kind');
  assert.match(await page.textContent('#modal footer'), new RegExp(`\\+ ${need} cars at`), 'the price counts them');
}

// dragged by its handle (touch): stop 3 to the top
{
  const before = (await planOnPage(page)).map(stop => stop.station);
  const handle = await box(`${card(2)} .handle`), top = await box(card(0));
  const cdp = await ctx.newCDPSession(page), x0 = handle.x + handle.width / 2, y0 = handle.y + handle.height / 2;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let step = 1; step <= 10; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0, y: y0 + ((top.y + 5 - y0) * step) / 10, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(200);
  assert.deepEqual((await planOnPage(page)).map(stop => stop.station), [before[2], before[0], before[1]], 'moved by its handle');
}

assert.deepEqual(errors, []);
await browser.close();
console.log('route-line: ok');
