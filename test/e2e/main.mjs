// End-to-end: drive the built page through real clicks and key presses, take screenshots.
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors, clickTile as clickOn, tileOnScreen, setRoute, addWagon, closeModals, clickPast } from '../browser.mjs';

const browser = await launch(['--ignore-gpu-blocklist']);
const width = +(process.env.W ?? 1440), height = +(process.env.H ?? 900);
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
const errors = collectErrors(page, { console: true });
await page.goto(PAGE);
await page.waitForSelector('.intro', { timeout: 60000 });
await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/01-intro.png' });
// one map variation, every run (on some, there is no room for the branch or the site beside an industry tried below)
const VARY = process.env.VARY ?? 'main01';
await page.evaluate(vary => { window.__vary = vary; }, VARY);
await page.click('text=Begin');
await ready(page);
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/02-map.png' });

// finances: issue a bond, then repay it
await page.click('#finance-btn');
await page.click('[data-issue]');
assert.equal(await page.evaluate(() => window.__game.game.bonds), 1000000, 'bond issued');
await page.screenshot({ path: 'shots/09-finances.png' });
await page.click('[data-repay]');
assert.equal(await page.evaluate(() => window.__game.game.bonds), 500000, 'bond repaid');
await page.click('#modal [data-close]');

// choose two neighbouring towns and frame them
const pair = await page.evaluate(() => {
  const { game, scene } = window.__game;
  const cs = game.world.cities;
  let best = null;
  for (const city of cs) for (const other of cs) {
    if (city === other || city.size < 2) continue;
    const distance = Math.hypot(city.x - other.x, city.y - other.y);
    if (distance > 10 && distance < 18 && (!best || distance < best.distance)) best = { from: { x: city.x, y: city.y, name: city.name }, to: { x: other.x, y: other.y, name: other.name }, distance };
  }
  scene.centerOn(((best.from.x + best.to.x) / 2) * 32, ((best.from.y + best.to.y) / 2) * 32, 0.85);
  return best;
});
const toScreen = tile => tileOnScreen(page, tile);
const clickTile = tile => clickOn(page, tile);

await page.keyboard.press('s');
await clickTile(pair.from);
let st = await page.evaluate(() => ({ count: window.__game.game.stations.length, tool: document.body.dataset.tool }));
assert.equal(st.count, 1, 'first station built by click');
assert.equal(st.tool, 'track', 'switches to track laying');

await clickTile(pair.to);
await page.screenshot({ path: 'shots/03-track.png' });
const cash = await page.evaluate(() => window.__game.game.cash);
assert.ok(cash < 1000000 - 50000, 'track cost charged');

await page.keyboard.press('s');
await clickTile(pair.to);
st = await page.evaluate(() => window.__game.game.stations.map(station => station.name));
assert.equal(st.length, 2, `second station on the line: ${st}`);
assert.equal(await page.evaluate(() => document.body.dataset.tool), 'inspect', 'after a later station: back to Survey');
assert.deepEqual(await page.evaluate(() => [document.getElementById('focus-kind').textContent, document.getElementById('focus-name').textContent]), ['Depot', st[1]], 'with the new station in focus');

// back to the first station: the route follows the line already there, so nothing is built
const segs = () => page.evaluate(() => window.__game.game.world.track.reduce((count, bits) => count + bits.toString(2).split('1').length - 1, 0));
const before = await segs();
await page.keyboard.press('t');
await clickTile(pair.to);
await clickTile(pair.from);
assert.equal(await segs(), before, 'already connected: no new track');

// a branch to a point beside the far end of the line follows the line, then forks off it
const branch = await page.evaluate(([from, to]) => {
  const { game, api } = window.__game, world = game.world;
  // along the line's true direction (a unit vector), whichever way it runs: back 3 from b, then off to a side
  const len = Math.hypot(to.x - from.x, to.y - from.y), dx = (to.x - from.x) / len, dy = (to.y - from.y) / len;
  for (const k of [5, 6, 7, 4, 8]) for (const [ox, oy] of [[-dy, dx], [dy, -dx]]) {
    const target = { x: Math.round(to.x - dx * 3 + ox * k), y: Math.round(to.y - dy * 3 + oy * k) };
    if (target.x < 1 || target.y < 1 || target.x >= world.w - 1 || target.y >= world.h - 1) continue;
    if (Math.hypot(target.x - from.x, target.y - from.y) < len * 0.6) continue; // beside the far end, not back near the start
    const reuse = api.findBuildPath(world, from, target, 0, { reuse: true }), fresh = api.findBuildPath(world, from, target, 0);
    if (reuse && fresh && reuse.cost > 0 && reuse.cost < fresh.cost * 0.75 && reuse.cost <= game.cash) return { target, fresh: fresh.dirs.length };
  }
}, [pair.from, pair.to]);
assert.ok(branch, 'found a place for a branch');
await page.evaluate(([from, target]) => window.__game.scene.centerOn(((from.x + target.x) / 2 + 0.5) * 32, ((from.y + target.y) / 2 + 0.5) * 32, 0.9), [pair.from, branch.target]);
await page.waitForTimeout(200);
{ const point = await toScreen(branch.target); await page.mouse.move(point.x, point.y, { steps: 3 }); }
await page.waitForTimeout(300);
await page.screenshot({ path: 'shots/15-branch-preview.png' });
await clickTile(branch.target);
const added = (await segs()) - before;
assert.ok(added > 0 && added < branch.fresh * 2 * 0.75, `the branch adds ${added / 2} segments, not ${branch.fresh}`);
await page.screenshot({ path: 'shots/15-branch.png' });

await page.keyboard.press('b');
await page.waitForSelector('.buy');
await setRoute(page, [0, 1]);
await addWagon(page, 0, 'passengers');
await page.screenshot({ path: 'shots/04-buy.png' });
await page.click('[data-buy]');
assert.equal(await page.evaluate(() => window.__game.game.trains.length), 1, 'train bought');

// a closer look at the line while the train runs (news may come over the speed buttons: answered first)
await clickPast(page, '#speed [data-speed="2"]');
await page.evaluate(() => { const { scene, game } = window.__game; const station = game.stations[0]; scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 2.2); });
await page.waitForTimeout(1500);
await page.screenshot({ path: 'shots/05-close.png' });

// (urgent news meanwhile, a priority shipment say, waits to be read with the game paused: closed)
for (let attempt = 0; attempt < 120 && !(await page.evaluate(() => window.__game.game.revenueTotal > 0)); attempt++) {
  if (await page.locator('#modal:not([hidden]) [data-show-me]').count()) await page.click('#modal [data-close]', { noWaitAfter: true });
  await page.waitForTimeout(500);
}
assert.ok(await page.evaluate(() => window.__game.game.revenueTotal > 0), 'the first train earns');
await page.waitForSelector('.paper', { timeout: 20000 });
await page.screenshot({ path: 'shots/06-gazette.png' });
await page.click('[data-close]');
await page.evaluate(() => { const { scene, game } = window.__game; scene.centerOn(((game.stations[0].x + game.stations[1].x) / 2) * 32, ((game.stations[0].y + game.stations[1].y) / 2) * 32, 1.2); });
await page.waitForTimeout(1200);
await page.screenshot({ path: 'shots/07-running.png' });
const dismissFn = () => closeModals(page, { wait: 100 }); // (and a Stop press slip: Later)
const dismiss = dismissFn;
const safeClick = async sel => { for (let i = 0; i < 10; i++) { await dismiss(); try { await page.click(sel, { timeout: 8000, noWaitAfter: true }); return; } catch {} } await page.screenshot({ path: "shots/fail.png" }); throw new Error(`could not click ${sel}`); };
await safeClick('#speed [data-speed="1"]');
// a focused train is always followed: no Follow button, the map keeps it in the middle
assert.equal(await page.textContent('#focus-kind'), 'Train', 'the new train in focus');
assert.equal(await page.locator('[data-follow]').count(), 0, 'no Follow button');
await page.evaluate(() => window.__game.scene.centerOn(0, 0, 2.2));
await page.waitForTimeout(1500);
const off = await page.evaluate(() => { const { scene, game } = window.__game; const head = scene.trainHead(game.trains[0].id), view = scene.viewport(); return Math.hypot(head.x - (view.x + view.w / 2), head.y - (view.y + view.h / 2)) / 32; });
assert.ok(off < 1.5, `the map follows the train (${off.toFixed(1)} squares off)`);
await dismiss();
await page.screenshot({ path: 'shots/08-follow.png' });
// the train panel shows how full the wagons are, per type
const loadText = await page.textContent('#context');
// (of the wagons it runs with now: four out of the first stop, three out of the second, which keeps the first set)
const running = await page.evaluate(() => window.__game.game.trains[0].wagons.length);
assert.match(loadText, new RegExp(`Load\\s+\\d+ of ${running} wagons full · \\d+%`), `total load (${loadText.replace(/\s+/g, ' ').slice(0, 300)})`);
for (const type of ['Mail', 'Passengers']) assert.match(loadText, new RegExp(`${type}\\s*\\d+/\\d+ · \\d+%`), `${type} load`);
// station improvements through the panel
await dismiss();
await safeClick('#speed [data-speed="0"]');
await page.keyboard.press('i');
await page.mouse.click(300, 600); // any click on the map stops following the train
await page.evaluate(({ x, y }) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 2), pair.from);
await clickTile(pair.from);
await safeClick('[data-imp="postoffice"]');
await safeClick('[data-imp="yard"]');
await safeClick('[data-imp="hotel"]');
const imps = await page.evaluate(() => window.__game.game.stations[0].improvements);
assert.deepEqual(imps, ['engineshop', 'postoffice', 'yard', 'hotel'], 'improvements bought (after the free engine shop)');
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/13-improvements.png' });
// and upgrade it, through the same panel
await safeClick('[data-upgrade]');
assert.equal(await page.evaluate(() => window.__game.game.stations[0].type), 'station', 'upgraded');

// a depot right beside an industry: clicking each square shows exactly what is on it (no snapping)
const spot = await page.evaluate(() => {
  const { game, scene, api } = window.__game;
  const world = game.world, from = game.stations[1];
  game.cash = Math.max(game.cash, 5e6); // (this is about what a click shows, not what it costs: on some maps the cash ran short)
  const inds = [...world.industries].sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  for (const ind of inds) for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1]]) {
    const x = ind.x + dx, y = ind.y + dy, i = y * world.w + x;
    if (world.terrain[i] < 2 || world.cityAt[i] >= 0 || world.industryAt[i] >= 0) continue;
    const path = api.findBuildPath(world, from, { x, y });
    if (!path || !api.layTrack(game, path).ok) continue;
    if (!api.placeStation(game, x, y).ok) continue;
    scene.redrawTrack(); scene.redrawStations();
    scene.centerOn((ind.x + 0.5) * 32, (ind.y + 0.5) * 32, 1.6);
    return { ind: { x: ind.x, y: ind.y, name: ind.name }, st: { x, y, name: game.stations.at(-1).name } };
  }
  return { none: true, vary: world.vary, cash: game.cash };
});
assert.ok(!spot.none, `found a site beside an industry (${JSON.stringify(spot)})`);
await page.waitForTimeout(300);
await clickTile(spot.ind);
assert.equal(await page.textContent('#focus-name'), spot.ind.name, 'industry square shows the industry');
assert.equal(await page.textContent('#focus-name'), spot.ind.name, 'focus label names the industry');
assert.equal(await page.textContent('#focus-kind'), 'Industry');
await clickTile(spot.st);
assert.equal(await page.textContent('#focus-name'), spot.st.name, 'the depot square shows the depot');
assert.equal(await page.textContent('#focus-name'), spot.st.name, 'focus label names the depot');
assert.equal(await page.textContent('#focus-kind'), 'Depot');
await page.screenshot({ path: 'shots/16-industry.png' });

// a well-served town grows on the map
const grown = await page.evaluate(({ x, y }) => {
  const city = window.__game.game.world.cities.find(city => city.x === x && city.y === y);
  return { id: city.id, before: city.tiles.length };
}, pair.from);
for (let k = 0; k < 3; k++) {
  // pretend a year of heavy traffic, then run to the year end
  await page.evaluate(id => {
    const { game, advance } = window.__game;
    game.world.cities[id].served = 100;
    advance(game, 360 - (game.day % 360) + 1);
  }, grown.id);
  await page.waitForTimeout(300);
  await dismiss();
}
const after = await page.evaluate(id => window.__game.game.world.cities[id].tiles.length, grown.id);
assert.ok(after > grown.before, `town grew ${grown.before} → ${after}`);
// the year's news ran along the ticker, and it clears itself after five seconds
assert.ok(await page.locator('#ticker .tick').count() > 0, 'news shown');
await page.waitForTimeout(6000);
assert.equal(await page.locator('#ticker .tick').count(), 0, 'messages are gone after 5 seconds');
await page.evaluate(({ x, y }) => window.__game.scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.3), pair.from);
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/14-grown.png' });

const summary = await page.evaluate(() => ({ revenue: window.__game.game.revenueTotal, date: document.getElementById('date').textContent }));
console.log('ok', pair.from.name, '→', pair.to.name, summary);
assert.deepEqual(errors, [], 'no console errors');
await browser.close();
