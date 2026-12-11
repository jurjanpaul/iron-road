// Export a saved game to a .sav file, then import that file back as a new game.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
await ctx.addInitScript(() => { window.__ironHorseAutosaveSeconds = 2; });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { pause: false });
await closeModals(p);
await p.evaluate(() => { window.__game.game.company = 'Export Test Railway'; });
await buildLine(p);
// a game to export: wait for the automatic save to land
await p.waitForFunction(() => JSON.parse(localStorage.getItem('ironhorse:saves') ?? '[]').some(s => s.auto), null, { timeout: 15000 });

// back to the title screen, where the saved game is listed with its Export button
await p.reload();
await p.waitForSelector('.intro .save-row');

// export is a real file download
const [download] = await Promise.all([
  p.waitForEvent('download'),
  p.locator('.intro .save-row [data-export]').first().click(),
]);
const name = download.suggestedFilename();
assert.match(name, /^magnate-.*\.sav$/, `a .sav filename (got ${name})`);
const bytes = await readFile(await download.path());
assert.ok(bytes.length > 0, 'the file has contents');
assert.deepEqual([...bytes.subarray(0, 4)], [0x4d, 0x49, 0x52, 0x31], 'begins with the MIR1 magic');

const before = await p.evaluate(() => document.querySelectorAll('.intro .save-row').length);

// import the very bytes back through the hidden file input
await p.setInputFiles('.intro .saves-io input[type=file]', { name, mimeType: 'application/octet-stream', buffer: bytes });
await p.waitForFunction(n => document.querySelectorAll('.intro .save-row').length > n, before, { timeout: 15000 });
const rows = await p.locator('.intro .save-row').allTextContents();
assert.ok(rows.filter(t => /Export Test Railway/.test(t)).length >= 2, 'the imported game joins the list');

// the imported game loads and plays
await p.locator('.intro .save-row:not(.auto) [data-load]').first().click();
await p.waitForFunction(() => window.__game?.game?.company === 'Export Test Railway', null, { timeout: 60000 });

assert.deepEqual(errors, []);
await b.close();
console.log('save-file ok');
