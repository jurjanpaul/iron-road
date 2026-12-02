// Saving and loading through the UI, with real localStorage.
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors, buildLine } from '../browser.mjs';

const b = await launch(['--allow-file-access-from-files']);
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
const errors = collectErrors(p);
const url = PAGE;
const dismiss = async () => { while (await p.locator('#modal:not([hidden]) .paper:not(.game-menu) [data-close]').count()) { await p.click('#modal [data-close]', { noWaitAfter: true }); await p.waitForTimeout(100); } };
await p.goto(url);
await p.waitForSelector('.intro', { timeout: 60000 });
await p.evaluate(() => localStorage.clear());

// 1. the United States; name the company, begin, build a working line
await p.click('[data-map="us"]');
await p.fill('#company', 'Hudson & Ohio Railroad');
await p.click('text=Begin');
await ready(p);
await buildLine(p, { zoom: 1.3 });
await p.click('#speed [data-speed="2"]');
await p.waitForTimeout(3000);
// pause, and make sure it took (a newspaper may pop up at any moment)
for (let i = 0; i < 10 && !(await p.locator('#speed [data-speed="0"].on').count()); i++) {
  await dismiss();
  await p.click('#speed [data-speed="0"]', { noWaitAfter: true, timeout: 3000 }).catch(() => {});
}
await dismiss();
assert.equal(await p.locator('#speed [data-speed="0"].on').count(), 1, 'paused');
const snap = () => p.evaluate(() => {
  const { game, scene } = window.__game;
  return { company: game.company, cash: game.cash, day: game.day, stations: game.stations.map(s => s.name), trains: game.trains.map(t => `${t.name}:${t.state}:${t.seg}`), track: game.world.track.reduce((n, v) => n + v, 0), z: Math.round(scene.view.z * 100) };
});
const before = await snap();
assert.equal(before.company, 'Hudson & Ohio Railroad');

// 2. save through the Game menu
await p.click('#game-btn');
await p.click('[data-save]');
await p.waitForSelector('.save-row');
const row = await p.textContent('.save-row');
assert.match(row, /Hudson & Ohio Railroad/);
assert.match(row, /Eastern United States · [A-Z][a-z]+ 18\d\d/);
assert.match(row, /Saved \w/);
await p.screenshot({ path: 'shots/save-01-menu.png' });

// 3. start a new game: the title screen offers the save
await p.click('[data-new]');
await p.waitForSelector('.intro', { timeout: 60000 });
await p.waitForSelector('.intro .save-row');
await p.screenshot({ path: 'shots/save-02-title.png' });
assert.equal(await p.evaluate(() => !!window.__game), false, 'no game until Begin or Continue');

// 4. continue the saved game
await p.click('.intro [data-load]');
await p.waitForTimeout(300);
await ready(p);
await p.waitForFunction(() => window.__game.game.stations.length === 2);
const after = await snap();
assert.deepEqual(after, before, 'everything restored, including the view');
await p.waitForTimeout(500);
await p.screenshot({ path: 'shots/save-03-restored.png' });

// 5. a second save, delete the older one, and it all survives a reload
await p.click('#game-btn');
await p.click('[data-save]');
await p.waitForFunction(() => document.querySelectorAll('.game-menu .save-row').length === 2);
await p.click('.game-menu .save-row:nth-child(2) [data-del]');
await p.click('.game-menu .save-row:nth-child(2) [data-del]');
await p.waitForFunction(() => document.querySelectorAll('.game-menu .save-row').length === 1);
await p.reload();
await p.waitForSelector('.intro', { timeout: 60000 });
assert.equal(await p.locator('.intro .save-row').count(), 1, 'saves persist across reloads');
assert.match(await p.textContent('.intro .save-row'), /v\d+\.\d+\.\d+/, 'the game version is shown');
// a save from a future version of the game is listed but can't be continued
await p.evaluate(() => {
  const list = JSON.parse(localStorage.getItem('ironhorse:saves'));
  list.push({ ...list[0], id: 'future', company: 'Future Lines', format: 99, version: '7.0.0', savedAt: Date.now() + 1000 });
  localStorage.setItem('ironhorse:saves', JSON.stringify(list));
  localStorage.setItem('ironhorse:save:future', localStorage.getItem(`ironhorse:save:${list[0].id}`)); // (its data too: the list shows only games that are there)
});
await p.reload();
await p.waitForSelector('.intro', { timeout: 60000 });
const future = p.locator('.intro .save-row', { hasText: 'Future Lines' });
assert.match(await future.textContent(), /newer version \(7\.0\.0\)/);
assert.ok(await future.locator('[data-load]').isDisabled(), 'continue is disabled');
await p.screenshot({ path: 'shots/save-04-versions.png' });
console.log('save ok', JSON.stringify(await p.evaluate(() => JSON.parse(localStorage.getItem('ironhorse:saves')).map(s => [s.company, s.map, s.date, s.size]))));
assert.deepEqual(errors, []);
await b.close();
