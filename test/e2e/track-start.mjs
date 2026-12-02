// Where track starts, by touch. The white outline follows every tap on the map, whatever the tool. With Lay Track
// chosen, a first tap that is not on your track starts the route from the outlined square, if that is on your track
// (so: tap your station with Survey, choose Lay Track, tap a town). Choosing Lay Track again forgets the starting
// point, but not the outline. With a mouse, nothing changes: the first click must be on your track.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, tapTile, clickTile } from '../browser.mjs';

// a station in open country, the camera on it
const setUp = (p, phone = false) => p.evaluate(phone => {
  const { game, api, scene } = window.__game;
  game.cash = 1e7;
  const { world } = game, land = (x, y) => x > 1 && y > 1 && x < world.w - 2 && y < world.h - 2 && world.terrain[y * world.w + x] >= 2 && world.industryAt[y * world.w + x] < 0;
  const c = world.cities.find(c => [...Array(10).keys()].every(k => land(c.x + k, c.y) && land(c.x + k, c.y + 3)));
  api.placeStation(game, c.x, c.y);
  scene.redrawStations();
  // (on a phone the station near the top: the panel, opened by a Survey tap, covers the lower half)
  scene.centerOn((c.x + 5.5) * 32, (c.y + (phone ? 9 : 1.5)) * 32, 0.8);
  return { x: c.x, y: c.y };
}, phone);
const state = p => p.evaluate(() => { const { scene } = window.__game; return { hover: scene.hover(), railhead: scene.railhead(), preview: !!scene.preview() }; });
const toastText = p => p.evaluate(() => document.getElementById('toast').textContent);
const at = t => t && { x: t.x, y: t.y };

const b = await launch();
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage(), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p); await closeModals(p);
  const home = await setUp(p, true);
  const tap = t => tapTile(p, t);

  // 1. the outline follows taps with any tool: Survey, on the station
  await tap(home);
  assert.deepEqual(at((await state(p)).hover), home, 'Survey: the outline on the tapped square');
  await p.waitForTimeout(500); // (the panel opening)

  // 2. Lay Track, then a tap elsewhere: the route starts from the outlined station
  await p.tap('.tool[data-tool="track"]');
  const to = { x: home.x + 8, y: home.y };
  await tap(to);
  let s = await state(p);
  assert.deepEqual(at(s.railhead), home, 'started from the outlined station');
  assert.ok(s.preview, 'the route shown');
  assert.deepEqual(at(s.hover), to, 'the outline on the square tapped');
  assert.match(await toastText(p), /Tap again to build/);
  await tap(to);
  assert.ok(await p.evaluate(t => window.__game.game.world.track[t.y * window.__game.game.world.w + t.x] > 0, to), 'built on the second tap');

  // 3. choosing Lay Track again forgets the starting point, not the outline
  await p.tap('.tool[data-tool="track"]');
  s = await state(p);
  assert.equal(s.railhead, null, 'no starting point');
  assert.equal(s.preview, false, 'no route');
  assert.deepEqual(at(s.hover), to, 'the outline stays');

  // 4. with the outline off your track, a tap off it says where to start
  const empty = { x: home.x + 4, y: home.y + 3 }, other = { x: home.x + 7, y: home.y + 3 };
  await p.tap('.tool[data-tool="inspect"]');
  await tap(empty);
  await p.tap('.tool[data-tool="track"]');
  await tap(other);
  assert.equal((await state(p)).railhead, null, 'no starting point');
  assert.match(await toastText(p), /Start from/);
  assert.deepEqual(at((await state(p)).hover), other, 'the outline follows that tap too');

  // 5. and with the Station tool
  await p.tap('.tool[data-tool="depot"]');
  await tap(empty);
  assert.deepEqual(at((await state(p)).hover), empty, 'Station tool: the outline on the tapped square');
  await p.screenshot({ path: 'shots/track-start-phone.png' });
  assert.deepEqual(errors, []);
  await ctx.close();
}

// 6. with a mouse, as before: the first click must be on your track
{
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errors = collectErrors(p);
  await p.goto(PAGE); await startGame(p); await closeModals(p);
  const home = await setUp(p);
  await clickTile(p, home);
  await p.click('.tool[data-tool="track"]');
  await clickTile(p, { x: home.x + 8, y: home.y });
  assert.equal((await state(p)).railhead, null, 'mouse: no starting point from an earlier click');
  assert.match(await toastText(p), /Start from/);
  assert.deepEqual(errors, []);
}
await b.close();
console.log('track-start ok');
