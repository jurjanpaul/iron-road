// A rate war lost: the loser's track round the station is cleared on the map too. A rival's lines meeting at
// Edinburgh (with triangles to the west, a loop and a dead-end branch near the station) lose it to your line from
// Berwick: the loop, the branch and its lines into the station disappear from the map; its ways between Glasgow,
// Perth and Dumfries stay. Screenshots before and after: shots/war-cleanup-before.png, -after.png.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { map: 'gb' });
await closeModals(page);
const setUp = await page.evaluate(() => {
  const { game, api } = window.__game, world = game.world;
  const city = name => world.cities.find(city => city.name === name);
  const st = (town, owner) => { for (let radius = 0; radius < 4; radius++) for (let dy = -radius; dy <= radius; dy++) for (let dx = -radius; dx <= radius; dx++) { const placed = api.placeStation(game, town.x + dx, town.y + dy, owner); if (placed.ok) return placed.station; } throw new Error(`no site near ${town.name}`); };
  const rival = api.addRival(game, { cash: 1e8 });
  const lay = (from, to, opts = {}) => { const path = api.findBuildPath(world, from, to, rival.id, { reuse: true, ...opts }); if (!path || !api.layTrack(game, path, rival.id).ok) throw new Error('no way'); };
  const edinburgh = st(city('Edinburgh'), rival.id);
  lay(edinburgh, city('Glasgow')); const glasgow = st(city('Glasgow'), rival.id);
  lay(edinburgh, city('Perth')); const perth = st(city('Perth'), rival.id);
  lay(edinburgh, city('Dumfries')); const dumfries = st(city('Dumfries'), rival.id);
  lay(glasgow, perth); lay(glasgow, dumfries);
  lay(edinburgh, { x: 34, y: 57 }, { reuse: false });
  const spur = [{ x: 40, y: 48 }, { x: 40, y: 49 }, { x: 41, y: 50 }, { x: 39, y: 47 }].find(square => api.findBuildPath(world, edinburgh, square, rival.id, { reuse: true }));
  lay(edinburgh, spur);
  game.cash = 1e8;
  const berwick = st(city('Berwick'), 0);
  const war = api.layTrack(game, api.findBuildPath(world, berwick, edinburgh, 0), 0);
  rival.cash = 0;
  const TILE = 32; window.__game.scene.centerOn((edinburgh.x - 3) * TILE, (edinburgh.y + 3) * TILE, 1.5);
  const owned = () => world.trackOwner.reduce((count, owner) => count + (owner === rival.id), 0);
  return { rateWar: !!war.rateWar, edinburghId: edinburgh.id, rivalId: rival.id, spur: spur.y * world.w + spur.x, before: owned() };
});
assert.ok(setUp.rateWar, 'a rate war over Edinburgh');
await closeModals(page);
await page.waitForTimeout(800);
await page.screenshot({ path: 'shots/war-cleanup-before.png' });

// a year in, and you have done far better: the war ends at the month's end
await page.evaluate(() => { const { game, advance } = window.__game; const war = game.rateWars[0]; war.score = [1e6, 0]; war.months = 11; for (let k = 0; k < 3 && game.rateWars.length; k++) advance(game, 31); });
await closeModals(page);
await page.waitForTimeout(800);
const after = await page.evaluate(({ edinburghId, rivalId, spur }) => {
  const { game } = window.__game, world = game.world;
  return { owner: game.stations[edinburghId].owner, spur: world.trackOwner[spur], left: world.trackOwner.reduce((count, owner) => count + (owner === rivalId), 0) };
}, setUp);
assert.equal(after.owner, 0, 'Edinburgh is yours');
assert.equal(after.spur, 255, 'the dead-end branch is gone');
assert.ok(after.left < setUp.before, `less of its track (${after.left} of ${setUp.before} squares)`);
await page.screenshot({ path: 'shots/war-cleanup-after.png' });
assert.deepEqual(errors, []);
await browser.close();
console.log('ok');
