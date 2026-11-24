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
// the year sits centred under the title, its text too (not just its box)
const centre = q => p.evaluate(sel => { const el = document.querySelector(sel), r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return b.left + b.width / 2; }, q);
const [title, year] = [await centre('.intro h1'), await centre('.intro .year')];
assert.ok(Math.abs(title - year) < 6, `— 1830 — centred under the title: ${year} vs ${title}`);
// scroll as a finger would: a swipe up over the sheet
const sheet = await p.locator('#modal .sheet').boundingBox();
await p.mouse.move(sheet.x + sheet.width / 2, sheet.y + sheet.height / 2);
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
