// Laying track by touch: the first tap only previews, and each further tap on another square steers the route
// through it (a waypoint); tapping the last square again builds the whole route. Tapping a waypoint cuts the route
// back to it: the later waypoints and the last square are dropped. So does a tap on any square of the route shown,
// which keeps the route up to there exactly as it was. With a mouse, every click still builds at once.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await closeModals(p);

// a station in open, flat-enough country, the camera on it: land around it to steer through
const home = await p.evaluate(() => {
  const { game, api, scene } = window.__game;
  game.cash = 1e7;
  const { world } = game, land = (x, y) => x > 1 && y > 1 && x < world.w - 2 && y < world.h - 2 && world.terrain[y * world.w + x] === 2;
  const ok = c => [...Array(13).keys()].every(k => land(c.x + k, c.y)) && land(c.x + 6, c.y - 5) && land(c.x + 3, c.y + 4) && land(c.x + 8, c.y + 5);
  const c = world.cities.find(ok);
  api.placeStation(game, c.x, c.y);
  scene.redrawStations();
  scene.centerOn((c.x + 6.5) * 32, (c.y + 0.5) * 32, 0.8);
  return { x: c.x, y: c.y };
});
const screen = (x, y) => p.evaluate(([x, y]) => { const { scene } = window.__game; const v = scene.viewport(); return { x: ((x + 0.5) * 32 - v.x) * scene.view.z, y: ((y + 0.5) * 32 - v.y) * scene.view.z }; }, [x, y]);
const tap = async (x, y) => { const pt = await screen(x, y); await p.touchscreen.tap(pt.x, pt.y); await p.waitForTimeout(150); };
const track = (x, y) => p.evaluate(([x, y]) => window.__game.game.world.track[y * window.__game.game.world.w + x], [x, y]);
const onRoute = (route, x, y) => route?.some(([a, b]) => a === x && b === y);
const preview = () => p.evaluate(() => window.__game.scene.preview()?.path.tiles ?? null);

await p.tap('.tool[data-tool="track"]');
await tap(home.x, home.y); // the railhead
const w = { x: home.x + 6, y: home.y - 5 }, to = { x: home.x + 12, y: home.y };
// the direct route east does not pass the waypoint
const direct = await p.evaluate(([a, b]) => window.__game.api.findBuildPath(window.__game.game.world, a, b, 0, { reuse: true }).tiles, [home, to]);
assert.ok(!onRoute(direct, w.x, w.y), 'the direct route does not pass the waypoint');

await tap(w.x, w.y); // first tap: a preview to it
assert.ok(onRoute(await preview(), w.x, w.y));
await tap(to.x, to.y); // another square: steered through the first
const steered = await preview();
assert.ok(onRoute(steered, w.x, w.y) && onRoute(steered, to.x, to.y), 'the route goes through the waypoint to the last square');
assert.equal(await track(w.x, w.y), 0, 'nothing built yet');
await p.screenshot({ path: 'shots/waypoints-1-preview.png' });
await tap(to.x, to.y); // the last square again: built
assert.ok(await track(w.x, w.y), 'built through the waypoint');
assert.ok(await track(to.x, to.y), 'to the last square');
await p.screenshot({ path: 'shots/waypoints-2-built.png' });

// from there (the new railhead): two waypoints and a last square; the first waypoint tapped again drops the second.
// (squares on screen, on land, where the route through both is buildable and the one through the first alone
// does not pass the second)
const [a, m, c] = await p.evaluate(([from, home]) => {
  const { game, api } = window.__game, w = game.world, land = (x, y) => w.terrain[y * w.w + x] === 2;
  const on = (r, t) => r?.tiles.some(([x, y]) => x === t.x && y === t.y);
  const a = { x: home.x + 3, y: home.y + 4 };
  for (let dy = 6; dy <= 9; dy++) for (let dx = 4; dx <= 9; dx++) for (let ey = 2; ey <= 8; ey++) for (let ex = 9; ex <= 12; ex++) {
    const m = { x: home.x + dx, y: home.y + dy }, c = { x: home.x + ex, y: home.y + ey };
    if (!land(m.x, m.y) || !land(c.x, c.y) || Math.max(Math.abs(m.x - c.x), Math.abs(m.y - c.y)) < 3) continue;
    const both = api.routeVia(w, from, [a, m], c, 0, { reuse: true }), one = api.routeVia(w, from, [a], c, 0, { reuse: true });
    if (both && one && !on(one, m)) return [a, m, c];
  }
}, [to, home]);
assert.ok(m, 'a second waypoint and a last square to try');
await tap(a.x, a.y);
await tap(m.x, m.y);
await tap(c.x, c.y);
const both = await preview();
assert.ok(onRoute(both, a.x, a.y) && onRoute(both, m.x, m.y) && onRoute(both, c.x, c.y));
const rings = () => p.evaluate(() => window.__game.scene.preview()?.via.map(v => [v.x, v.y]));
assert.deepEqual(await rings(), [[a.x, a.y], [m.x, m.y]]);
// any square on the yellow route cuts it back to there: the waypoints before it kept, those after it and the end dropped
const along = (route, t) => route.findIndex(([x, y]) => x === t.x && y === t.y);
for (const [from, upto, kept] of [[m, c, [[a.x, a.y], [m.x, m.y]]], [a, m, [[a.x, a.y]]]]) {
  const route = await preview(), i = Math.floor((along(route, from) + along(route, upto)) / 2), [x, y] = route[i];
  await tap(x, y);
  assert.deepEqual(await preview(), route.slice(0, i + 1), `cut at ${x},${y}: the route up to there, unchanged`);
  assert.deepEqual(await rings(), kept);
}
await p.screenshot({ path: 'shots/waypoints-3-cut-on-route.png' });
const settled = await preview();
await tap(c.x, c.y); // steering on from there: the route up to the cut stays as it was
const onward = await preview();
assert.ok(onRoute(onward, c.x, c.y));
assert.deepEqual(onward.slice(0, settled.length), settled, 'the route up to the cut as it was');
await tap(a.x, a.y); // the first waypoint: the route cut back to it
const cut = await preview();
assert.ok(onRoute(cut, a.x, a.y) && !onRoute(cut, m.x, m.y) && !onRoute(cut, c.x, c.y), 'ends at the first waypoint now');
assert.deepEqual(await rings(), []);
assert.equal(await track(a.x, a.y), 0, 'nothing built yet');
await p.screenshot({ path: 'shots/waypoints-3-cut.png' });
await tap(a.x, a.y); // again: built to it
assert.ok(await track(a.x, a.y), 'built to it');
assert.equal(await track(m.x, m.y), 0, 'not on to the dropped waypoint');
assert.equal(await track(c.x, c.y), 0, 'nor the dropped last square');

// lifting the railhead forgets the waypoints
await tap(home.x + 1, home.y + 7);
await p.evaluate(() => document.querySelector('[data-cancel]')?.click());
assert.equal(await preview(), null, 'no route left');

assert.deepEqual(errors, []);
await b.close();
console.log('waypoints ok');
