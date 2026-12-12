// Export a saved game to a .sav file, then import that file back as a new game.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
await ctx.addInitScript(() => { window.__ironHorseAutosaveSeconds = 2; });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { pause: false });
await closeModals(page);
await page.evaluate(() => { window.__game.game.company = 'Export Test Railway'; });
await buildLine(page);
// a game to export: wait for the automatic save to land
await page.waitForFunction(() => JSON.parse(localStorage.getItem('ironhorse:saves') ?? '[]').some(save => save.auto), null, { timeout: 15000 });

// back to the title screen, where the saved game is listed with its Export button
await page.reload();
await page.waitForSelector('.intro .save-row');

// export is a real file download
const [download] = await Promise.all([
  page.waitForEvent('download'),
  page.locator('.intro .save-row [data-export]').first().click(),
]);
const name = download.suggestedFilename();
assert.match(name, /^magnate-.*\.sav$/, `a .sav filename (got ${name})`);
const bytes = await readFile(await download.path());
assert.ok(bytes.length > 0, 'the file has contents');
assert.deepEqual([...bytes.subarray(0, 4)], [0x4d, 0x49, 0x52, 0x32], 'begins with the MIR2 magic');

const before = await page.evaluate(() => document.querySelectorAll('.intro .save-row').length);

// an altered file (a byte of it changed: the cash, say) is refused, and says why; nothing is added
const { inflateRawSync, deflateRawSync } = await import('node:zlib');
const inner = new Uint8Array(inflateRawSync(bytes.subarray(4)));
inner[inner.length - 1] ^= 1;
const altered = Buffer.concat([bytes.subarray(0, 4), deflateRawSync(inner)]);
await page.setInputFiles('.intro .saves-io input[type=file]', { name: 'altered.sav', mimeType: 'application/octet-stream', buffer: altered });
await page.waitForFunction(() => /altered/.test(document.getElementById('toast').textContent), null, { timeout: 15000 });
assert.match(await page.textContent('#toast'), /Could not import that file: This saved game has been altered/);
assert.equal(await page.evaluate(() => document.querySelectorAll('.intro .save-row').length), before, 'nothing added');

// import the very bytes back through the hidden file input
await page.setInputFiles('.intro .saves-io input[type=file]', { name, mimeType: 'application/octet-stream', buffer: bytes });
await page.waitForFunction(count => document.querySelectorAll('.intro .save-row').length > count, before, { timeout: 15000 });
const rows = await page.locator('.intro .save-row').allTextContents();
assert.ok(rows.filter(text => /Export Test Railway/.test(text)).length >= 2, 'the imported game joins the list');

// the imported game loads and plays
await page.locator('.intro .save-row:not(.auto) [data-load]').first().click();
await page.waitForFunction(() => window.__game?.game?.company === 'Export Test Railway', null, { timeout: 60000 });

assert.deepEqual(errors, []);
await browser.close();
console.log('save-file ok');
