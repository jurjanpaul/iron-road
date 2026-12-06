// Removing stops and arranging wagons in the route-and-wagons control: a small × right of each stop's station box;
// "— no station —" first in a stop's station list; a stop dragged out over any side of the list is removed (Undo brings
// it back); a wagon dragged along its train moves there, onto another stop's train moves there, beyond the edge of the
// whole list is taken off. By mouse or touch, at once, in any direction.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, setRoute, addWagon, planOnPage } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const ids = await p.evaluate(() => {
  const { game, api } = window.__game;
  game.cash = 1e8; game.speed = 0;
  const towns = game.world.cities, served = [towns[0]];
  api.placeStation(game, towns[0].x, towns[0].y);
  while (game.stations.length < 5) {
    let best = null;
    for (const a of served) for (const c of towns) if (!served.includes(c)) { const d = Math.hypot(c.x - a.x, c.y - a.y); if (d > 5 && (!best || d < best.d)) best = { a, c, d }; }
    served.push(best.c);
    const path = api.findBuildPath(game.world, best.a, best.c);
    if (path && api.layTrack(game, path).ok) api.placeStation(game, best.c.x, best.c.y);
  }
  return game.stations.map(s => s.id);
});
const [A, B, C, D] = ids;
await closeModals(p);
await p.keyboard.press('b');
await p.waitForSelector('#modal .buy');
await setRoute(p, [A, B, C, D]);
const stations = async () => (await planOnPage(p)).map(s => s.station);
const card = k => p.locator('#modal .plan-stop').nth(k);
const centre = async loc => { const r = await loc.boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
const list = async () => p.locator('#modal .plan-list').boundingBox();

// a small × right of each stop's station box removes that stop (Undo brings it back); no Remove last stop; Add stop
// the full width
const xs = await p.evaluate(() => [...document.querySelectorAll('#modal .plan-stop')].map(c => {
  const x = c.querySelector('.unstop'), box = c.querySelector('.station-pick');
  if (!x) return null;
  const r = x.getBoundingClientRect(), b = box.getBoundingClientRect();
  return { right: r.left >= b.right - 1, row: Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2) < 3, plain: !x.matches('.btn') && x.textContent.trim() === '×' };
}));
assert.deepEqual(xs, Array(4).fill({ right: true, row: true, plain: true }), 'a plain × right of every station box');
assert.equal(await p.locator('#modal [data-remove-last]').count(), 0, 'no Remove last stop');
const wide = await p.evaluate(() => { const a = document.querySelector('#modal [data-add-stop]').getBoundingClientRect(), l = document.querySelector('#modal .plan-list').getBoundingClientRect(); return Math.abs(a.width - l.width) < 2; });
assert.ok(wide, 'Add stop: the full width');
await card(1).locator('.unstop').click();
assert.deepEqual(await stations(), [A, C, D], 'stop 2 removed');
await p.click('#modal .undo-toast [data-undo]');
assert.deepEqual(await stations(), [A, B, C, D], 'undone');

// "— no station —" in stop 2's list removes stop 2
await p.click('#modal [data-pick-station="1"]');
await p.click('#modal .pick-pop .no-station');
assert.deepEqual(await stations(), [A, C, D]);
assert.match(await p.textContent('#modal .undo-toast'), /removed/);
await p.click('#modal .undo-toast [data-undo]');
assert.deepEqual(await stations(), [A, B, C, D]);

// a stop dragged out over each side of the list (mouse): red while outside, "Release to remove"; removed
async function dragOut(k, to) {
  const g = await centre(card(k).locator('.grip')), l = await list();
  const end = { left: { x: l.x - 40, y: g.y }, right: { x: l.x + l.width + 40, y: g.y }, top: { x: g.x, y: l.y - 50 }, bottom: { x: g.x, y: l.y + l.height + 50 } }[to];
  await p.mouse.move(g.x, g.y);
  await p.mouse.down();
  for (let s = 1; s <= 12; s++) await p.mouse.move(g.x + ((end.x - g.x) * s) / 12, g.y + ((end.y - g.y) * s) / 12);
  const shown = await p.evaluate(() => { const c = document.querySelector('#modal .plan-stop.dragging'); return { out: c?.classList.contains('drop-out'), text: c?.textContent.includes('Release to remove') }; });
  await p.mouse.up();
  await p.waitForTimeout(150);
  return shown;
}
for (const side of ['left', 'right', 'top', 'bottom']) {
  const before = await stations(), k = 1, gone = before[k];
  const shown = await dragOut(k, side);
  assert.deepEqual(shown, { out: true, text: true }, `${side}: red, Release to remove`);
  assert.deepEqual(await stations(), before.filter((_, j) => j !== k), `dragged out over the ${side}: removed`);
  await p.click('#modal .undo-toast [data-undo]');
  assert.deepEqual(await stations(), before, 'undone');
  void gone;
}
// dragged a little way and back: not removed
{
  const g = await centre(card(1).locator('.grip'));
  await p.mouse.move(g.x, g.y); await p.mouse.down();
  await p.mouse.move(g.x + 30, g.y + 10, { steps: 4 }); await p.mouse.move(g.x, g.y, { steps: 4 });
  await p.mouse.up();
  assert.deepEqual(await stations(), [A, B, C, D], 'not out: nothing removed');
}

// wagons: stop 1 with mail, passengers, coal (in that order; drawn heading right, so the coal leftmost)
while ((await planOnPage(p))[0].wagons.length) await p.click('#modal .plan-stop:first-child .wagon-x');
for (const w of ['mail', 'passengers', 'coal']) await addWagon(p, 0, w);
const wagons = async () => (await planOnPage(p))[0].wagons;
assert.deepEqual(await wagons(), ['mail', 'passengers', 'coal']);
const wagon = i => card(0).locator('.train .w').nth(i); // (i: from the left)
// the leftmost (coal) dragged to the right, beside the engine: now first in the list (next to the engine)
{
  const from = await centre(wagon(0)), to = await centre(wagon(2));
  await p.mouse.move(from.x, from.y); await p.mouse.down();
  for (let s = 1; s <= 10; s++) await p.mouse.move(from.x + ((to.x + 20 - from.x) * s) / 10, from.y);
  assert.equal(await p.locator('#modal .plan-stop:first-child .wagon-slot').count(), 1, 'a mark where it will go');
  await p.mouse.up();
  assert.deepEqual(await wagons(), ['coal', 'mail', 'passengers'], 'moved beside the engine');
}
// dragged onto stop 2 (its own wagons, copied from stop 1 when it was added): moved there, the mail added where the
// mark showed
const plan = async () => planOnPage(p);
const dragTo = async (fromLoc, to, steps = 12) => {
  const from = await centre(fromLoc);
  await p.mouse.move(from.x, from.y); await p.mouse.down();
  for (let s = 1; s <= steps; s++) await p.mouse.move(from.x + ((to.x - from.x) * s) / steps, from.y + ((to.y - from.y) * s) / steps);
};
{
  const was = (await plan())[1].wagons;
  const t = await card(1).locator('.train .w').first().boundingBox(); // (stop 2's leftmost wagon)
  await dragTo(wagon(1), { x: t.x + 4, y: t.y + t.height / 2 });
  const shown = await p.evaluate(() => ({ target: !!document.querySelector('#modal .plan-stop[data-k="1"].wagon-target'), slot: !!document.querySelector('#modal .plan-stop[data-k="1"] .wagon-slot') }));
  assert.deepEqual(shown, { target: true, slot: true }, 'stop 2 marked, a mark in its train');
  await p.mouse.up();
  const now = await plan();
  assert.deepEqual(now[0].wagons, ['coal', 'passengers'], 'gone from stop 1');
  assert.deepEqual(now[1].wagons, [...was, 'mail'], 'stop 2: the mail at its back');
}
// out of its card but still over the list (between stops 2 and 3): not taken off; beyond the list's edge: taken off,
// red, "Release to take off"
{
  const l = await list();
  await dragTo(wagon(0), { x: l.x + l.width + 40, y: l.y + 40 });
  const shown = await p.evaluate(() => ({ out: !!document.querySelector('#modal .plan-stop.wagon-out'), text: !!document.querySelector('.wagon-drag')?.textContent.includes('Release to take off') }));
  assert.deepEqual(shown, { out: true, text: true }, 'beyond the list: red, Release to take off');
  await p.mouse.up();
  assert.deepEqual(await wagons(), ['coal'], 'the passengers taken off');
  // back to two for what follows
  await addWagon(p, 0, 'passengers');
}
assert.deepEqual(await wagons(), ['coal', 'passengers']);

// touch: a drag on a wagon moves the wagon at once, whichever way (not the dialog)
const cdp = await ctx.newCDPSession(p);
const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
{
  const from = await centre(wagon(0)), to = await centre(wagon(1));
  await touch('touchStart', from.x, from.y);
  for (let s = 1; s <= 10; s++) await touch('touchMove', from.x + ((to.x + 30 - from.x) * s) / 10, from.y);
  await touch('touchEnd');
  await p.waitForTimeout(150);
  assert.deepEqual(await wagons(), ['passengers', 'coal'], 'dragged sideways by touch, at once: moved');
}
{
  const from = await centre(wagon(0)), l = await list();
  await touch('touchStart', from.x, from.y);
  for (let s = 1; s <= 10; s++) await touch('touchMove', from.x, from.y + ((l.y + l.height + 40 - from.y) * s) / 10);
  await touch('touchEnd');
  await p.waitForTimeout(150);
  assert.deepEqual(await wagons(), ['passengers'], 'dragged down past the list by touch, at once: taken off');
}
// a stop dragged out by touch (its grip needs no holding)
{
  const g = await centre(card(3).locator('.grip')), l = await list();
  await touch('touchStart', g.x, g.y);
  for (let s = 1; s <= 10; s++) await touch('touchMove', g.x + ((l.x + l.width + 40 - g.x) * s) / 10, g.y);
  await touch('touchEnd');
  await p.waitForTimeout(150);
  assert.deepEqual(await stations(), [A, B, C], 'by touch: removed');
}
await p.screenshot({ path: 'shots/route-plan-drag.png' });

assert.deepEqual(errors, []);
await b.close();
console.log('route-plan-drag ok');
