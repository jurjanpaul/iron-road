// Saving and loading through the UI, with real localStorage.
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch(['--allow-file-access-from-files']);
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
const errors = collectErrors(page);
const url = PAGE;
const dismiss = () => closeModals(page, { wait: 100, selector: '#modal:not([hidden]) .paper:not(.game-menu) [data-close]' }); // (and a Stop press slip: Later)
await page.goto(url);
await page.waitForSelector('.intro', { timeout: 60000 });
await page.evaluate(() => localStorage.clear());

// 1. the United States; name the company, begin, build a working line
await page.click('[data-map="us"]');
await page.fill('#company', 'Hudson & Ohio Railroad');
await page.click('text=Begin');
await ready(page);
await buildLine(page, { zoom: 1.3 });
await page.click('#speed [data-speed="2"]');
await page.waitForTimeout(3000);
// pause, and make sure it took (a newspaper may pop up at any moment)
for (let i = 0; i < 10 && !(await page.locator('#speed [data-speed="0"].on').count()); i++) {
  await dismiss();
  await page.click('#speed [data-speed="0"]', { noWaitAfter: true, timeout: 3000 }).catch(() => {});
}
await dismiss();
assert.equal(await page.locator('#speed [data-speed="0"].on').count(), 1, 'paused');
const snap = () => page.evaluate(() => {
  const { game, scene } = window.__game;
  return { company: game.company, cash: game.cash, day: game.day, stations: game.stations.map(station => station.name), trains: game.trains.map(train => `${train.name}:${train.state}:${train.seg}`), track: game.world.track.reduce((sum, bits) => sum + bits, 0), z: Math.round(scene.view.z * 100) };
});
const before = await snap();
assert.equal(before.company, 'Hudson & Ohio Railroad');

// 2. save through the Game menu
await page.click('#game-btn');
await page.click('[data-save]');
await page.waitForSelector('.save-row');
const row = await page.textContent('.save-row');
assert.match(row, /Hudson & Ohio Railroad/);
assert.match(row, /Eastern United States · [A-Z][a-z]+ 18\d\d/);
assert.match(row, /Saved \w/);
await page.screenshot({ path: 'shots/save-01-menu.png' });

// 3. start a new game: the title screen offers the save
await page.click('[data-new]');
await page.waitForSelector('.intro', { timeout: 60000 });
await page.waitForSelector('.intro .save-row');
await page.screenshot({ path: 'shots/save-02-title.png' });
assert.equal(await page.evaluate(() => !!window.__game), false, 'no game until Begin or Continue');

// 4. continue the saved game
await page.click('.intro [data-load]');
await page.waitForTimeout(300);
await ready(page);
await page.waitForFunction(() => window.__game.game.stations.length === 2);
const after = await snap();
assert.deepEqual(after, before, 'everything restored, including the view');
await page.waitForTimeout(500);
await page.screenshot({ path: 'shots/save-03-restored.png' });

// 5. a second save, delete the older one, and it all survives a reload
await page.click('#game-btn');
await page.click('[data-save]');
await page.waitForFunction(() => document.querySelectorAll('.game-menu .save-row').length === 2);
await page.click('.game-menu .save-row:nth-child(2) [data-del]');
await page.click('.game-menu .save-row:nth-child(2) [data-del]');
await page.waitForFunction(() => document.querySelectorAll('.game-menu .save-row').length === 1);
await page.reload();
await page.waitForSelector('.intro', { timeout: 60000 });
assert.equal(await page.locator('.intro .save-row').count(), 1, 'saves persist across reloads');
assert.match(await page.textContent('.intro .save-row'), /v\d+\.\d+\.\d+/, 'the game version is shown');
// saves from a future version of the game, and from one too old, are listed but can't be continued; nor exported
// (a file of a game that won't load is of no use), only deleted
await page.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('ironhorse:saves'));
  list.push({ ...list[0], id: 'future', company: 'Future Lines', format: 99, version: '7.0.0', savedAt: Date.now() + 1000 },
    { ...list[0], id: 'past', company: 'Bygone Lines', format: 14, version: '0.20.0', savedAt: Date.now() - 1000 });
  localStorage.setItem('ironhorse:saves', JSON.stringify(list));
  for (const id of ['future', 'past']) localStorage.setItem(`ironhorse:save:${id}`, localStorage.getItem(`ironhorse:save:${list[0].id}`)); // (its data too: the list shows only games that are there)
});
await page.reload();
await page.waitForSelector('.intro', { timeout: 60000 });
const future = page.locator('.intro .save-row', { hasText: 'Future Lines' });
assert.match(await future.textContent(), /newer version \(7\.0\.0\)/);
assert.ok(await future.locator('[data-load]').isDisabled(), 'continue is disabled');
assert.equal(await future.locator('[data-export]').count(), 0, 'no Export');
assert.equal(await future.locator('[data-del]').count(), 1, 'Delete still');
const past = page.locator('.intro .save-row', { hasText: 'Bygone Lines' });
assert.match(await past.textContent(), /too old/);
assert.ok(await past.locator('[data-load]').isDisabled(), 'continue is disabled');
assert.equal(await past.locator('[data-export]').count(), 0, 'no Export');
const fine = page.locator('.intro .save-row:not(.blocked)');
assert.equal(await fine.locator('[data-export]').count(), await fine.count(), 'a save that loads: Export');
await page.screenshot({ path: 'shots/save-04-versions.png' });
console.log('save ok', JSON.stringify(await page.evaluate(() => JSON.parse(localStorage.getItem('ironhorse:saves')).map(save => [save.company, save.map, save.date, save.size]))));
assert.deepEqual(errors, []);
await browser.close();
