// The route-and-wagons control in the train dialog: one row per stop (grip, number, station box), each with the
// wagons the train leaves it with (a new stop: those of the stop before it), a wagon picker with pictures, × under each wagon, the speed
// with those wagons; stops added through a station box with a search field, removed from the top of it (with Undo),
// and moved by dragging their grip, by mouse or by touch. Buy train with your station in focus starts there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, clickTile, addStop, addWagon, takeOff, planOnPage, buildStations, setRoute } from '../browser.mjs';

const browser = await launch();
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, hasTouch: true });
const page = await ctx.newPage();
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
// four stations on one network
const ids = await buildStations(page, 4);
const [stationA, stationB, stationC, stationD] = ids;
await closeModals(page);

// Buy train with station C in focus: C is the first stop, with the usual wagons
const at = await page.evaluate(id => { const station = window.__game.game.stations[id]; window.__game.scene.centerOn((station.x + 0.5) * 32, (station.y + 0.5) * 32, 1.5); return { x: station.x, y: station.y }; }, stationC);
await page.waitForTimeout(200);
await clickTile(page, at);
await closeModals(page);
await page.keyboard.press('b');
await page.waitForSelector('#modal .plan-stop');
let plan = await planOnPage(page);
assert.equal(plan.length, 1);
assert.equal(plan[0].station, stationC, 'the station in focus first');
assert.ok(plan[0].wagons.length > 0, 'with wagons');
assert.match(await page.getAttribute('#modal .plan-stop .train .engine', 'data-speed'), /^\d+ mph$/, 'and its speed (on its engine)');

// the station box: a search field; a station already on the route says which stop; not the same one side by side
await page.click('#modal [data-add-stop]');
await page.waitForSelector('#modal .pick-pop input[name="find-station"]');
assert.equal(await page.locator('#modal .pick-pop .no-station').count(), 0, 'a new stop: no "— no station —"');
assert.match(await page.locator(`#modal [data-station-choice="${stationC}"]`).textContent(), /stop 1/);
assert.equal(await page.locator(`#modal [data-station-choice="${stationC}"]`).isDisabled(), false, 'C straight after C may be chosen (simplified when saved)');
const nameOf = id => page.evaluate(id => window.__game.game.stations[id].name, id);
await page.fill('#modal .pick-pop input[name="find-station"]', (await nameOf(stationA)).slice(0, 4));
const shown = await page.locator('#modal .pick-pop [data-station-choice]:visible').evaluateAll(bs => bs.map(button => +button.dataset.stationChoice));
assert.ok(shown.includes(stationA) && shown.length < 4, `the search narrows the list (${shown})`);
// accents don't count: "ko" finds Königsberg, "kö" too, and "ZÜR" Zürich
await page.evaluate(([idB, idD]) => { const game = window.__game.game; game.stations[idB].name = 'Königsberg'; game.stations[idD].name = 'Zürich'; }, [stationB, stationD]);
await page.click('#modal [data-pick-close]'); await page.click('#modal [data-add-stop]');
const find = async query => { await page.fill('#modal .pick-pop input[name="find-station"]', query); return page.locator('#modal .pick-pop [data-station-choice]:visible').evaluateAll(bs => bs.map(button => +button.dataset.stationChoice)); };
assert.deepEqual(await find('ko'), [stationB], 'ko: Königsberg');
assert.deepEqual(await find('kö'), [stationB], 'kö: Königsberg');
assert.deepEqual(await find('ZUR'), [stationD], 'ZUR: Zürich');
assert.deepEqual(await find('zür'), [stationD], 'zür: Zürich');
await find((await nameOf(stationA)).slice(0, 4));
await page.click(`#modal [data-station-choice="${stationA}"]`);
await addStop(page, stationB);
plan = await planOnPage(page);
assert.deepEqual(plan.map(stop => stop.station), [stationC, stationA, stationB]);
assert.deepEqual([plan[1].wagons, plan[2].wagons], [plan[0].wagons, plan[0].wagons], 'a new stop: the wagons of the stop before it');
assert.equal(await page.locator('#modal .same-label, #modal [data-change], #modal .plan-wagons.same').count(), 0, 'no "Same wagons" anywhere');
assert.match(await page.textContent('#modal .route-back'), /back to/);

// wagons: the picker (with pictures), a wagon's × (tapped); each stop's its own
await page.click('#modal [data-pick-wagon="1"]');
assert.equal(await page.locator('#modal .pick-pop [data-same], #modal .pick-pop .same-choice').count(), 0, 'no "Same wagons as it came"');
await page.waitForSelector('#modal .pick-pop [data-wagon-choice]');
assert.ok(await page.locator('#modal .pick-pop [data-wagon-choice] svg').count() > 0, 'with pictures');
await page.screenshot({ path: 'shots/route-plan-wagons.png' });
await page.click('#modal [data-wagon-choice="coal"]');
plan = await planOnPage(page);
assert.equal(plan[1].wagons.at(-1), 'coal', 'added at the back');
assert.notEqual(plan[2].wagons.at(-1), 'coal', 'to that stop only');
const before = plan[1].wagons;
await takeOff(page, 1); // (the leftmost: the last added)
plan = await planOnPage(page);
assert.deepEqual(plan[1].wagons, before.slice(0, -1), 'the coal taken off again');
await addWagon(page, 1, 'mail');
plan = await planOnPage(page);
assert.equal(plan[1].wagons.length, before.length);
await page.screenshot({ path: 'shots/route-plan.png' });
// with a mouse: a wagon's name shows while the pointer is over it
{
  const wagonBox = await page.locator('#modal .plan-stop').first().locator('.train .w').first().boundingBox();
  await page.mouse.move(wagonBox.x + wagonBox.width / 2, wagonBox.y + wagonBox.height / 2);
  await page.waitForTimeout(100);
  assert.match(await page.locator('#modal .wagon-name').textContent(), /^[A-Z][a-z]+$/, 'hovered: its name');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#modal .wagon-name').count(), 0, 'and gone when the pointer leaves');
}

// remove a stop from the top of its station box; Undo brings it back
await page.locator('#modal .plan-stop').nth(1).locator('[data-pick-station]').click();
await page.click('#modal .pick-pop .no-station');
assert.deepEqual((await planOnPage(page)).map(stop => stop.station), [stationC, stationB]);
assert.match(await page.textContent('#modal .undo-toast'), /removed/);
await page.click('#modal .undo-toast [data-undo]');
assert.deepEqual((await planOnPage(page)).map(stop => stop.station), [stationC, stationA, stationB], 'undone');

// drag the last stop to the top by its dot (mouse): it becomes the first, and so names wagons
const grip = index => page.locator('#modal .plan-stop').nth(index).locator('.handle');
const box = async index => (await page.locator('#modal .plan-stop').nth(index).boundingBox());
let handle = await grip(2).boundingBox(), top = await box(0);
await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2);
await page.mouse.down();
for (let step = 1; step <= 10; step++) await page.mouse.move(handle.x + handle.width / 2, handle.y + handle.height / 2 + ((top.y + 5 - (handle.y + handle.height / 2)) * step) / 10);
assert.equal(await page.locator('#modal .plan-ghost').count(), 1, 'a slot shows where it lands');
await page.mouse.up();
plan = await planOnPage(page);
assert.deepEqual(plan.map(stop => stop.station), [stationB, stationC, stationA], 'B first');
assert.ok(Array.isArray(plan[0].wagons), 'the first stop names wagons');

// and by touch: the first back to the end
const cdp = await ctx.newCDPSession(page);
handle = await grip(0).boundingBox();
const end = await box(2), x = handle.x + handle.width / 2, y0 = handle.y + handle.height / 2, y1 = end.y + end.height - 5;
await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: y0, id: 1 }] });
for (let step = 1; step <= 10; step++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y0 + ((y1 - y0) * step) / 10, id: 1 }] });
await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await page.waitForTimeout(100);
assert.deepEqual((await planOnPage(page)).map(stop => stop.station), [stationC, stationA, stationB], 'dragged by touch');

// bought as planned
await addStop(page, stationD);
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
const route = await page.evaluate(() => window.__game.game.trains.at(-1).route);
assert.deepEqual(route.map(stop => stop.station), [stationC, stationA, stationB, stationD]);
assert.ok(route.every(stop => Array.isArray(stop.wagons)), 'every stop names its wagons');
assert.deepEqual(route[3].wagons, route[2].wagons, 'D, added last: those of the stop before it');

// any station may follow any (the same one too): no station in the list is barred; a route with repeats is saved
// simplified (each run of one station one call; the end matching the start: the start)
{
  await closeModals(page);
  await page.keyboard.press('b');
  await page.waitForSelector('#modal .plan');
  await setRoute(page, [ids[0], ids[1], ids[1], ids[0]]);
  await page.click('#modal [data-add-stop]');
  assert.equal(await page.locator('#modal .pick-pop [data-station-choice]:disabled').count(), 0, 'none barred');
  await page.click('#modal [data-pick-close]');
  assert.equal(await page.locator('#modal [data-buy]:disabled').count(), 0, 'such a route may be bought');
  assert.doesNotMatch(await page.textContent('#modal .plan'), /twice in a row|No need to end/);
  const before = await page.evaluate(() => window.__game.game.trains.length);
  await page.click('#modal [data-buy]');
  const route = await page.evaluate(index => window.__game.game.trains[index].route.map(stop => stop.station), before);
  assert.deepEqual(route, [ids[0], ids[1]], 'saved simplified');
}

assert.deepEqual(errors, []);
await browser.close();
console.log('route-plan ok');
