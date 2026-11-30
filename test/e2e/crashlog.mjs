// The crash log: while a game is played its numbers and memory are noted every 15 seconds; a page that is killed
// (as a phone's browser does when memory runs out) leaves its log unclosed, and the next start shows it, to copy
// and send. A page closed normally leaves nothing to show.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
let p = await ctx.newPage();
await p.goto(PAGE);
await startGame(p, { pause: false });
await closeModals(p);
await buildLine(p);
const log = () => p.evaluate(() => JSON.parse(localStorage.getItem('ironhorse:diag') ?? 'null'));
let l = await log();
assert.ok(l && l.entries.length >= 1 && !l.clean, 'a log from the start');
const e = l.entries.at(-1);
for (const k of ['map', 'date', 'track', 'townSquares', 'stations', 'trains', 'objects']) assert.ok(k in e, `noted: ${k}`);
assert.ok(e.gpuMB.textures > 10, `what the graphics card holds is counted (${e.gpuMB.textures} MB of textures)`);
assert.ok(l.events.some(v => v.kind === 'game'), 'the game’s start is an event');

// a normal reload: nothing to show
await p.reload();
await p.waitForSelector('.intro');
assert.equal(await p.locator('.crash-note').count(), 0, 'closed normally: no crash log shown');

// a game, then the page killed
await startGame(p, { pause: false });
await closeModals(p);
await p.evaluate(() => { window.__game.game.company = 'Crash Test Railway'; });
await p.waitForTimeout(500);
await p.evaluate(() => window.dispatchEvent(new ErrorEvent('error', { message: 'something broke', filename: 'x.js', lineno: 7 })));
const cdp = await ctx.newCDPSession(p);
await Promise.race([cdp.send('Page.crash').catch(() => {}), new Promise(r => setTimeout(r, 3000))]); // (it never answers: the page is gone)
p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await p.waitForSelector('.intro .crash-note');
assert.match(await p.textContent('.crash-note'), /ended unexpectedly/);
await p.click('.crash-note [data-crash-show]');
const text = await p.inputValue('.crash-note textarea');
assert.match(text, /Magnate of the Iron Road crash log/);
assert.match(text, /error: something broke \(x\.js:7\)/, 'errors noted');
assert.match(text, /GPU buffers [\d.]+ MB, textures [\d.]+ MB/);
await p.screenshot({ path: 'shots/crashlog.png' });
// dismissed: gone, also after another start
await p.click('.crash-note [data-crash-dismiss]');
assert.equal(await p.locator('.crash-note').count(), 0);
await p.reload();
await p.waitForSelector('.intro');
assert.equal(await p.locator('.crash-note').count(), 0, 'and stays gone');
assert.deepEqual(errors, []);
await b.close();
console.log('crashlog ok');
