// Your first station can go anywhere, also when a rival has built stations before you (it used to be refused once
// any railroad had a station: "Stations must be built on your track").
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, tileOnScreen } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { map: 'gb' });
await closeModals(page);
// a year goes by without a station of ours, and a rival arrives
const town = await page.evaluate(() => {
  const { game, advance, scene } = window.__game;
  advance(game, 400);
  game.speed = 0;
  scene.redrawStations();
  const ok = city => !game.stations.some(station => Math.max(Math.abs(station.x - city.x), Math.abs(station.y - city.y)) < 6) && city.size >= 2;
  const city = game.world.cities.find(ok);
  return { x: city.x, y: city.y, name: city.name, rivals: game.stations.filter(station => station.owner !== 0).length };
});
await closeModals(page, { max: 200, wait: 10 });
assert.ok(town.rivals >= 1, 'a rival has a station');
// the panel says the first station can go anywhere
await page.click('#tools [data-tool="depot"]');
await page.waitForTimeout(200);
await page.evaluate(([x, y]) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.2), [town.x, town.y]);
const pt = await tileOnScreen(page, town);
await page.waitForTimeout(300);
await page.mouse.move(pt.x, pt.y);
await page.mouse.move(pt.x + 1, pt.y);
await page.waitForFunction(() => document.querySelector('#focus-name')?.textContent.includes('New Station'), null, { timeout: 5000 });
const panel = await page.textContent('#context');
assert.match(panel, /Your first one can go anywhere/);
assert.doesNotMatch(panel, /must be built on your track/i);
await page.mouse.click(pt.x, pt.y);
await page.waitForTimeout(400);
const mine = await page.evaluate(() => window.__game.game.stations.filter(station => station.owner === 0).map(station => station.name));
assert.equal(mine.length, 1, `our first station built in ${town.name}`);
assert.deepEqual(errors, []);
console.log('first-station ok');
await browser.close();
