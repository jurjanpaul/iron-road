// The title screen on a small phone: everything can be scrolled to, down to Begin and the saved games.
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 375, height: 600 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await p.waitForSelector('.intro', { timeout: 90000 });
const begin = p.locator('[data-begin]');
const out = await begin.evaluate(el => el.getBoundingClientRect().top > innerHeight);
assert.ok(out, 'Begin starts below the fold (the case being tested)');
// the title's three lines sit centred on each other, their text too (not just their boxes: the widely spaced
// MAGNATE gives back the space after its last letter)
const centre = q => p.evaluate(sel => { const el = document.querySelector(sel), r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return b.left + b.width / 2; }, q);
const [magnate, of, road] = [await centre('.intro .game-title .t-magnate'), await centre('.intro .game-title .t-of-text'), await centre('.intro .game-title .t-road')];
assert.ok(Math.abs(magnate - road) < 6 && Math.abs(of - road) < 6, `the title's lines centred: ${magnate}, ${of}, ${road}`);
// scroll as a finger would: a swipe up over the sheet
const sheet = await p.locator('#modal .sheet').boundingBox();
await p.mouse.move(sheet.x + sheet.width / 2, Math.min(sheet.y + sheet.height / 2, 300)); // (the visible part of the sheet)
for (let i = 0; i < 6; i++) await p.mouse.wheel(0, 400);
await p.waitForTimeout(300);
const box = await begin.boundingBox();
assert.ok(box && box.y + box.height <= 600 && box.y >= 0, `Begin can be scrolled into view (${JSON.stringify(box)}, sheet ${JSON.stringify(sheet)})`);
await p.screenshot({ path: 'shots/title-phone.png' });
await begin.tap();
await ready(p);
assert.deepEqual(errors, []);
await b.close();
console.log('title on a phone ok');
