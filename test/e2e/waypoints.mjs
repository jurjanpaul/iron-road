// Laying track by touch: the first tap only previews, and each further tap on another square steers the route
// through it (a waypoint); tapping the last square again builds the whole route. Tapping a waypoint cuts the route
// back to it: the later waypoints and the last square are dropped. So does a tap on any square of the route shown,
// which keeps the route up to there exactly as it was. With a mouse, every click still builds at once.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, tapTile } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await closeModals(page);

// a station in open, flat-enough country, the camera on it: land around it to steer through
const home = await page.evaluate(() => {
  const { game, api, scene } = window.__game;
  game.cash = 1e7;
  const { world } = game, land = (x, y) => x > 1 && y > 1 && x < world.w - 2 && y < world.h - 2 && world.terrain[y * world.w + x] === 2;
  const ok = city => [...Array(13).keys()].every(k => land(city.x + k, city.y)) && land(city.x + 6, city.y - 5) && land(city.x + 3, city.y + 4) && land(city.x + 8, city.y + 5);
  const city = world.cities.find(ok);
  api.placeStation(game, city.x, city.y);
  scene.redrawStations();
  scene.centerOn((city.x + 6.5) * 32, (city.y + 0.5) * 32, 0.8);
  return { x: city.x, y: city.y };
});
const tap = (x, y) => tapTile(page, { x, y });
const track = (x, y) => page.evaluate(([x, y]) => window.__game.game.world.track[y * window.__game.game.world.w + x], [x, y]);
const onRoute = (route, x, y) => route?.some(([atX, atY]) => atX === x && atY === y);
const preview = () => page.evaluate(() => window.__game.scene.preview()?.path.tiles ?? null);

await page.tap('.tool[data-tool="track"]');
await tap(home.x, home.y); // the railhead
const waypoint = { x: home.x + 6, y: home.y - 5 }, to = { x: home.x + 12, y: home.y };
// the direct route east does not pass the waypoint
const direct = await page.evaluate(([from, to]) => window.__game.api.findBuildPath(window.__game.game.world, from, to, 0, { reuse: true }).tiles, [home, to]);
assert.ok(!onRoute(direct, waypoint.x, waypoint.y), 'the direct route does not pass the waypoint');

await tap(waypoint.x, waypoint.y); // first tap: a preview to it
assert.ok(onRoute(await preview(), waypoint.x, waypoint.y));
await tap(to.x, to.y); // another square: steered through the first
const steered = await preview();
assert.ok(onRoute(steered, waypoint.x, waypoint.y) && onRoute(steered, to.x, to.y), 'the route goes through the waypoint to the last square');
assert.equal(await track(waypoint.x, waypoint.y), 0, 'nothing built yet');
await page.screenshot({ path: 'shots/waypoints-1-preview.png' });
await tap(to.x, to.y); // the last square again: built
assert.ok(await track(waypoint.x, waypoint.y), 'built through the waypoint');
assert.ok(await track(to.x, to.y), 'to the last square');
await page.screenshot({ path: 'shots/waypoints-2-built.png' });

// from there (the new railhead): two waypoints and a last square; the first waypoint tapped again drops the second.
// (squares on screen, on land, where the route through both is buildable and the one through the first alone
// does not pass the second)
const [first, second, last] = await page.evaluate(([from, home]) => {
  const { game, api } = window.__game, world = game.world, land = (x, y) => world.terrain[y * world.w + x] === 2;
  const on = (route, tile) => route?.tiles.some(([x, y]) => x === tile.x && y === tile.y);
  const first = { x: home.x + 3, y: home.y + 4 };
  for (let dy = 6; dy <= 9; dy++) for (let dx = 4; dx <= 9; dx++) for (let ey = 2; ey <= 8; ey++) for (let ex = 9; ex <= 12; ex++) {
    const second = { x: home.x + dx, y: home.y + dy }, last = { x: home.x + ex, y: home.y + ey };
    if (!land(second.x, second.y) || !land(last.x, last.y) || Math.max(Math.abs(second.x - last.x), Math.abs(second.y - last.y)) < 3) continue;
    const both = api.routeVia(world, from, [first, second], last, 0, { reuse: true }), one = api.routeVia(world, from, [first], last, 0, { reuse: true });
    if (both && one && !on(one, second)) return [first, second, last];
  }
}, [to, home]);
assert.ok(second, 'a second waypoint and a last square to try');
await tap(first.x, first.y);
await tap(second.x, second.y);
await tap(last.x, last.y);
const both = await preview();
assert.ok(onRoute(both, first.x, first.y) && onRoute(both, second.x, second.y) && onRoute(both, last.x, last.y));
const rings = () => page.evaluate(() => window.__game.scene.preview()?.via.map(point => [point.x, point.y]));
assert.deepEqual(await rings(), [[first.x, first.y], [second.x, second.y]]);
// any square on the yellow route cuts it back to there: the waypoints before it kept, those after it and the end dropped
const along = (route, tile) => route.findIndex(([x, y]) => x === tile.x && y === tile.y);
for (const [from, upto, kept] of [[second, last, [[first.x, first.y], [second.x, second.y]]], [first, second, [[first.x, first.y]]]]) {
  const route = await preview(), i = Math.floor((along(route, from) + along(route, upto)) / 2), [x, y] = route[i];
  await tap(x, y);
  assert.deepEqual(await preview(), route.slice(0, i + 1), `cut at ${x},${y}: the route up to there, unchanged`);
  assert.deepEqual(await rings(), kept);
}
await page.screenshot({ path: 'shots/waypoints-3-cut-on-route.png' });
const settled = await preview();
await tap(last.x, last.y); // steering on from there: the route up to the cut stays as it was
const onward = await preview();
assert.ok(onRoute(onward, last.x, last.y));
assert.deepEqual(onward.slice(0, settled.length), settled, 'the route up to the cut as it was');
await tap(first.x, first.y); // the first waypoint: the route cut back to it
const cut = await preview();
assert.ok(onRoute(cut, first.x, first.y) && !onRoute(cut, second.x, second.y) && !onRoute(cut, last.x, last.y), 'ends at the first waypoint now');
assert.deepEqual(await rings(), []);
assert.equal(await track(first.x, first.y), 0, 'nothing built yet');
await page.screenshot({ path: 'shots/waypoints-3-cut.png' });
await tap(first.x, first.y); // again: built to it
assert.ok(await track(first.x, first.y), 'built to it');
assert.equal(await track(second.x, second.y), 0, 'not on to the dropped waypoint');
assert.equal(await track(last.x, last.y), 0, 'nor the dropped last square');

// lifting the railhead forgets the waypoints
await tap(home.x + 1, home.y + 7);
await page.evaluate(() => document.querySelector('[data-cancel]')?.click());
assert.equal(await preview(), null, 'no route left');

assert.deepEqual(errors, []);
await browser.close();
console.log('waypoints ok');
