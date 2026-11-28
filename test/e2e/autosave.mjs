// The automatic save: every few minutes while a game is played, and whenever the page goes out of sight, the game
// is saved in one slot of its own; after a crash (or a reload), the title screen offers to continue where it left off.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
await ctx.addInitScript(() => { window.__ironHorseAutosaveSeconds = 2; }); // (minutes, in a real game)
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { pause: false });
await closeModals(p);
await p.evaluate(() => { window.__game.game.company = 'Autosave Test Railway'; });
await buildLine(p);
const auto = () => p.evaluate(() => JSON.parse(localStorage.getItem('ironhorse:saves') ?? '[]').find(s => s.auto));
await p.waitForFunction(() => JSON.parse(localStorage.getItem('ironhorse:saves') ?? '[]').some(s => s.auto), null, { timeout: 15000 });
const first = await auto();
assert.equal(first.company, 'Autosave Test Railway', 'saved by itself while playing');
// out of sight (another app, the phone locked): saved at once
await p.evaluate(() => { document.querySelector('#speed [data-speed="0"]').click(); const { game } = window.__game; window.__game.advance(game, 45); });
const day = await p.evaluate(() => window.__game.game.day);
await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
await p.waitForFunction(at => JSON.parse(localStorage.getItem('ironhorse:saves')).find(s => s.auto).savedAt > at, first.savedAt, { timeout: 15000 });
assert.equal(JSON.parse(await p.evaluate(() => localStorage.getItem('ironhorse:saves'))).filter(s => s.auto).length, 1, 'one automatic save');

// a fresh page (as after a crash): the title screen offers to continue
await p.reload();
await p.waitForSelector('.intro');
const row = p.locator('.intro .save-row.auto');
assert.match(await row.textContent(), /Continue where you left off[\s\S]*Autosave Test Railway[\s\S]*saved automatically/i);
assert.equal(await p.locator('.intro .save-row').first().getAttribute('class'), 'save-row auto', 'first in the list');
await row.scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
await p.screenshot({ path: 'shots/autosave-title.png' });
await row.locator('[data-load]').click();
await p.waitForFunction(() => window.__game?.game?.company === 'Autosave Test Railway', null, { timeout: 60000 });
assert.equal(await p.evaluate(() => window.__game.game.day), day, 'where it left off');
assert.deepEqual(errors, []);
await b.close();
console.log('autosave ok');
