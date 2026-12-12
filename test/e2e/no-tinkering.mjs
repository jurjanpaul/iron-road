// The game as players get it (no ?test in its address): nothing of it is open to the browser's console, so the
// game can't be changed from there (cash, say). The tests open it with ?test, which does open it to them.
import assert from 'node:assert/strict';
import { PAGE, launch, collectErrors } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
const plain = PAGE.replace(/\?.*$/, '');
assert.notEqual(plain, PAGE, 'the tests open the game with ?test');
await page.goto(plain);
await page.waitForSelector('.intro', { timeout: 90000 });
assert.equal(await page.evaluate(() => typeof window.__boot), 'undefined', 'no way to start a game of one\'s own making');
await page.click('text=Begin');
await page.waitForFunction(() => document.getElementById('loading').hidden && document.getElementById('focus-name').textContent, null, { timeout: 180000 });
assert.equal(await page.evaluate(() => typeof window.__game), 'undefined', 'the game itself out of reach');
assert.equal(await page.evaluate(() => typeof window.__boot), 'undefined');
assert.deepEqual(errors, []);
await browser.close();
console.log('no-tinkering ok');
