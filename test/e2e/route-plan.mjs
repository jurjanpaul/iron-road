// The route-and-wagons control in the train dialog: one row per stop (grip, number, station box), each with the
// wagons the train leaves it with (a new stop: those of the stop before it), a wagon picker with pictures, × under each wagon, the speed
// with those wagons; stops added through a station box with a search field, removed from the top of it (with Undo),
// and moved by dragging their grip, by mouse or by touch. Buy train with your station in focus starts there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, clickTile, addStop, addWagon, takeOff, planOnPage, buildStations, setRoute } from '../browser.mjs';

const b = await launch();
const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true });
const p = await ctx.newPage();
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
// four stations on one network
const ids = await buildStations(p, 4);
const [A, B, C, D] = ids;
await closeModals(p);

// Buy train with station C in focus: C is the first stop, with the usual wagons
const at = await p.evaluate(id => { const s = window.__game.game.stations[id]; window.__game.scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 1.5); return { x: s.x, y: s.y }; }, C);
await p.waitForTimeout(200);
await clickTile(p, at);
await closeModals(p);
await p.keyboard.press('b');
await p.waitForSelector('#modal .plan-stop');
let plan = await planOnPage(p);
assert.equal(plan.length, 1);
assert.equal(plan[0].station, C, 'the station in focus first');
assert.ok(plan[0].wagons.length > 0, 'with wagons');
assert.match(await p.getAttribute('#modal .plan-stop .train .engine', 'data-speed'), /^\d+ mph$/, 'and its speed (on its engine)');

// the station box: a search field; a station already on the route says which stop; not the same one side by side
await p.click('#modal [data-add-stop]');
await p.waitForSelector('#modal .pick-pop input[name="find-station"]');
assert.equal(await p.locator('#modal .pick-pop .no-station').count(), 0, 'a new stop: no "— no station —"');
assert.match(await p.locator(`#modal [data-station-choice="${C}"]`).textContent(), /stop 1/);
assert.equal(await p.locator(`#modal [data-station-choice="${C}"]`).isDisabled(), false, 'C straight after C may be chosen (simplified when saved)');
const nameOf = id => p.evaluate(i => window.__game.game.stations[i].name, id);
await p.fill('#modal .pick-pop input[name="find-station"]', (await nameOf(A)).slice(0, 4));
const shown = await p.locator('#modal .pick-pop [data-station-choice]:visible').evaluateAll(bs => bs.map(b => +b.dataset.stationChoice));
assert.ok(shown.includes(A) && shown.length < 4, `the search narrows the list (${shown})`);
// accents don't count: "ko" finds Königsberg, "kö" too, and "ZÜR" Zürich
await p.evaluate(([b, d]) => { const g = window.__game.game; g.stations[b].name = 'Königsberg'; g.stations[d].name = 'Zürich'; }, [B, D]);
await p.click('#modal [data-pick-close]'); await p.click('#modal [data-add-stop]');
const find = async q => { await p.fill('#modal .pick-pop input[name="find-station"]', q); return p.locator('#modal .pick-pop [data-station-choice]:visible').evaluateAll(bs => bs.map(b => +b.dataset.stationChoice)); };
assert.deepEqual(await find('ko'), [B], 'ko: Königsberg');
assert.deepEqual(await find('kö'), [B], 'kö: Königsberg');
assert.deepEqual(await find('ZUR'), [D], 'ZUR: Zürich');
assert.deepEqual(await find('zür'), [D], 'zür: Zürich');
await find((await nameOf(A)).slice(0, 4));
await p.click(`#modal [data-station-choice="${A}"]`);
await addStop(p, B);
plan = await planOnPage(p);
assert.deepEqual(plan.map(s => s.station), [C, A, B]);
assert.deepEqual([plan[1].wagons, plan[2].wagons], [plan[0].wagons, plan[0].wagons], 'a new stop: the wagons of the stop before it');
assert.equal(await p.locator('#modal .same-label, #modal [data-change], #modal .plan-wagons.same').count(), 0, 'no "Same wagons" anywhere');
assert.match(await p.textContent('#modal .route-back'), /back to/);

// wagons: the picker (with pictures), a wagon's × (tapped); each stop's its own
await p.click('#modal [data-pick-wagon="1"]');
assert.equal(await p.locator('#modal .pick-pop [data-same], #modal .pick-pop .same-choice').count(), 0, 'no "Same wagons as it came"');
await p.waitForSelector('#modal .pick-pop [data-wagon-choice]');
assert.ok(await p.locator('#modal .pick-pop [data-wagon-choice] svg').count() > 0, 'with pictures');
await p.screenshot({ path: 'shots/route-plan-wagons.png' });
await p.click('#modal [data-wagon-choice="coal"]');
plan = await planOnPage(p);
assert.equal(plan[1].wagons.at(-1), 'coal', 'added at the back');
assert.notEqual(plan[2].wagons.at(-1), 'coal', 'to that stop only');
const before = plan[1].wagons;
await takeOff(p, 1); // (the leftmost: the last added)
plan = await planOnPage(p);
assert.deepEqual(plan[1].wagons, before.slice(0, -1), 'the coal taken off again');
await addWagon(p, 1, 'mail');
plan = await planOnPage(p);
assert.equal(plan[1].wagons.length, before.length);
await p.screenshot({ path: 'shots/route-plan.png' });
// with a mouse: a wagon's name shows while the pointer is over it
{
  const w = await p.locator('#modal .plan-stop').first().locator('.train .w').first().boundingBox();
  await p.mouse.move(w.x + w.width / 2, w.y + w.height / 2);
  await p.waitForTimeout(100);
  assert.match(await p.locator('#modal .wagon-name').textContent(), /^[A-Z][a-z]+$/, 'hovered: its name');
  await p.mouse.move(5, 5);
  await p.waitForTimeout(100);
  assert.equal(await p.locator('#modal .wagon-name').count(), 0, 'and gone when the pointer leaves');
}

// remove a stop from the top of its station box; Undo brings it back
await p.locator('#modal .plan-stop').nth(1).locator('[data-pick-station]').click();
await p.click('#modal .pick-pop .no-station');
assert.deepEqual((await planOnPage(p)).map(s => s.station), [C, B]);
assert.match(await p.textContent('#modal .undo-toast'), /removed/);
await p.click('#modal .undo-toast [data-undo]');
assert.deepEqual((await planOnPage(p)).map(s => s.station), [C, A, B], 'undone');

// drag the last stop to the top by its dot (mouse): it becomes the first, and so names wagons
const grip = k => p.locator('#modal .plan-stop').nth(k).locator('.handle');
const box = async k => (await p.locator('#modal .plan-stop').nth(k).boundingBox());
let g = await grip(2).boundingBox(), top = await box(0);
await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
await p.mouse.down();
for (let s = 1; s <= 10; s++) await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + ((top.y + 5 - (g.y + g.height / 2)) * s) / 10);
assert.equal(await p.locator('#modal .plan-ghost').count(), 1, 'a slot shows where it lands');
await p.mouse.up();
plan = await planOnPage(p);
assert.deepEqual(plan.map(s => s.station), [B, C, A], 'B first');
assert.ok(Array.isArray(plan[0].wagons), 'the first stop names wagons');

// and by touch: the first back to the end
const cdp = await ctx.newCDPSession(p);
g = await grip(0).boundingBox();
const end = await box(2), x = g.x + g.width / 2, y0 = g.y + g.height / 2, y1 = end.y + end.height - 5;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0, id: 1 }] });
for (let s = 1; s <= 10; s++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * s) / 10, id: 1 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await p.waitForTimeout(100);
assert.deepEqual((await planOnPage(p)).map(s => s.station), [C, A, B], 'dragged by touch');

// bought as planned
await addStop(p, D);
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
const t = await p.evaluate(() => window.__game.game.trains.at(-1).route);
assert.deepEqual(t.map(s => s.station), [C, A, B, D]);
assert.ok(t.every(s => Array.isArray(s.wagons)), 'every stop names its wagons');
assert.deepEqual(t[3].wagons, t[2].wagons, 'D, added last: those of the stop before it');

// any station may follow any (the same one too): no station in the list is barred; a route with repeats is saved
// simplified (each run of one station one call; the end matching the start: the start)
{
  await closeModals(p);
  await p.keyboard.press('b');
  await p.waitForSelector('#modal .plan');
  await setRoute(p, [ids[0], ids[1], ids[1], ids[0]]);
  await p.click('#modal [data-add-stop]');
  assert.equal(await p.locator('#modal .pick-pop [data-station-choice]:disabled').count(), 0, 'none barred');
  await p.click('#modal [data-pick-close]');
  assert.equal(await p.locator('#modal [data-buy]:disabled').count(), 0, 'such a route may be bought');
  assert.doesNotMatch(await p.textContent('#modal .plan'), /twice in a row|No need to end/);
  const before = await p.evaluate(() => window.__game.game.trains.length);
  await p.click('#modal [data-buy]');
  const route = await p.evaluate(n => window.__game.game.trains[n].route.map(s => s.station), before);
  assert.deepEqual(route, [ids[0], ids[1]], 'saved simplified');
}

assert.deepEqual(errors, []);
await b.close();
console.log('route-plan ok');
