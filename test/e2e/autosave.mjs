// The automatic save: every few minutes while a game is played, and whenever the page goes out of sight, the game
// is saved in one slot of its own; after a crash (or a reload), the title screen offers to continue where it left off.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { window.__ironHorseAutosaveSeconds = 2; }); // (minutes, in a real game)
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { pause: false });
await closeModals(page);
await page.evaluate(() => { window.__game.game.company = 'Autosave Test Railway'; });
await buildLine(page);
const auto = () => page.evaluate(() => JSON.parse(localStorage.getItem('ironhorse:saves') ?? '[]').find(save => save.auto));
await page.waitForFunction(() => JSON.parse(localStorage.getItem('ironhorse:saves') ?? '[]').some(save => save.auto), null, { timeout: 15000 });
const first = await auto();
assert.equal(first.company, 'Autosave Test Railway', 'saved by itself while playing');
// out of sight (another app, the phone locked): saved at once
await page.evaluate(() => { document.querySelector('#speed [data-speed="0"]').click(); const { game } = window.__game; window.__game.advance(game, 45); });
const day = await page.evaluate(() => window.__game.game.day);
await page.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForFunction(at => JSON.parse(localStorage.getItem('ironhorse:saves')).find(save => save.auto).savedAt > at, first.savedAt, { timeout: 15000 });
assert.equal(JSON.parse(await page.evaluate(() => localStorage.getItem('ironhorse:saves'))).filter(save => save.auto).length, 1, 'one automatic save');

// a fresh page (as after a crash): the title screen offers to continue
await page.reload();
await page.waitForSelector('.intro');
const row = page.locator('.intro .save-row.auto');
assert.match(await row.textContent(), /Continue where you left off[\s\S]*Autosave Test Railway[\s\S]*saved automatically/i);
assert.equal(await page.locator('.intro .save-row').first().getAttribute('class'), 'save-row auto', 'first in the list');
await row.scrollIntoViewIfNeeded(); await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/autosave-title.png' });
await row.locator('[data-load]').click();
await page.waitForFunction(() => window.__game?.game?.company === 'Autosave Test Railway', null, { timeout: 60000 });
assert.equal(await page.evaluate(() => window.__game.game.day), day, 'where it left off');
assert.deepEqual(errors, []);
await browser.close();
console.log('autosave ok');
