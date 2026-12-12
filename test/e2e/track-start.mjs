// Where track starts, by touch. The white outline follows every tap on the map, whatever the tool. With Lay Track
// chosen, a first tap that is not on your track starts the route from the outlined square, if that is on your track
// (so: tap your station with Survey, choose Lay Track, tap a town). Choosing Lay Track again forgets the starting
// point, but not the outline. With a mouse, nothing changes: the first click must be on your track.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, tapTile, clickTile } from '../browser.mjs';

// a station in open country, the camera on it
const setUp = (page, phone = false) => page.evaluate(phone => {
  const { game, api, scene } = window.__game;
  game.cash = 1e7;
  const { world } = game, land = (x, y) => x > 1 && y > 1 && x < world.w - 2 && y < world.h - 2 && world.terrain[y * world.w + x] >= 2 && world.industryAt[y * world.w + x] < 0;
  const city = world.cities.find(candidate => [...Array(10).keys()].every(k => land(candidate.x + k, candidate.y) && land(candidate.x + k, candidate.y + 3)));
  api.placeStation(game, city.x, city.y);
  scene.redrawStations();
  // (on a phone the station near the top: the panel, opened by a Survey tap, covers the lower half)
  scene.centerOn((city.x + 5.5) * 32, (city.y + (phone ? 9 : 1.5)) * 32, 0.8);
  return { x: city.x, y: city.y };
}, phone);
const state = page => page.evaluate(() => { const { scene } = window.__game; return { hover: scene.hover(), railhead: scene.railhead(), preview: !!scene.preview() }; });
const toastText = page => page.evaluate(() => document.getElementById('toast').textContent);
const at = tile => tile && { x: tile.x, y: tile.y };

const browser = await launch();
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page); await closeModals(page);
  const home = await setUp(page, true);
  const tap = tile => tapTile(page, tile);

  // 1. the outline follows taps with any tool: Survey, on the station
  await tap(home);
  assert.deepEqual(at((await state(page)).hover), home, 'Survey: the outline on the tapped square');
  await page.waitForTimeout(500); // (the panel opening)

  // 2. Lay Track, then a tap elsewhere: the route starts from the outlined station
  await page.tap('.tool[data-tool="track"]');
  const to = { x: home.x + 8, y: home.y };
  await tap(to);
  let seen = await state(page);
  assert.deepEqual(at(seen.railhead), home, 'started from the outlined station');
  assert.ok(seen.preview, 'the route shown');
  assert.deepEqual(at(seen.hover), to, 'the outline on the square tapped');
  assert.match(await toastText(page), /Tap again to build/);
  await tap(to);
  assert.ok(await page.evaluate(tile => window.__game.game.world.track[tile.y * window.__game.game.world.w + tile.x] > 0, to), 'built on the second tap');

  // 3. choosing Lay Track again forgets the starting point, not the outline
  await page.tap('.tool[data-tool="track"]');
  seen = await state(page);
  assert.equal(seen.railhead, null, 'no starting point');
  assert.equal(seen.preview, false, 'no route');
  assert.deepEqual(at(seen.hover), to, 'the outline stays');

  // 4. with the outline off your track, a tap off it says where to start
  const empty = { x: home.x + 4, y: home.y + 3 }, other = { x: home.x + 7, y: home.y + 3 };
  await page.tap('.tool[data-tool="inspect"]');
  await tap(empty);
  await page.tap('.tool[data-tool="track"]');
  await tap(other);
  assert.equal((await state(page)).railhead, null, 'no starting point');
  assert.match(await toastText(page), /Start from/);
  assert.deepEqual(at((await state(page)).hover), other, 'the outline follows that tap too');

  // 5. and with the Station tool
  await page.tap('.tool[data-tool="depot"]');
  await tap(empty);
  assert.deepEqual(at((await state(page)).hover), empty, 'Station tool: the outline on the tapped square');
  await page.screenshot({ path: 'shots/track-start-phone.png' });
  assert.deepEqual(errors, []);
  await ctx.close();
}

// 6. with a mouse, as before: the first click must be on your track
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), errors = collectErrors(page);
  await page.goto(PAGE); await startGame(page); await closeModals(page);
  const home = await setUp(page);
  await clickTile(page, home);
  await page.click('.tool[data-tool="track"]');
  await clickTile(page, { x: home.x + 8, y: home.y });
  assert.equal((await state(page)).railhead, null, 'mouse: no starting point from an earlier click');
  assert.match(await toastText(page), /Start from/);
  assert.deepEqual(errors, []);
}
await browser.close();
console.log('track-start ok');
