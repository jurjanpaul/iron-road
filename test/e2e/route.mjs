// The Buy Train dialog: a route of up to nine stops, in calling order (the original allowed four); a station may come
// more than once, but not twice in a row, nor last when it is first (the train goes back there by itself): the
// station box offers neither, and a stop removed that leaves the same station side by side gets a note.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, setRoute, addStop, planOnPage, buildStations } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
// ten stations on one network: each town joined to the nearest one already served
const count = (await buildStations(page, 10)).length;
assert.equal(count, 10);
await closeModals(page);
await page.keyboard.press('b');
await page.waitForSelector('.buy');
assert.match(await page.textContent('#modal .buy'), /2–9 stops/);
await page.click('#modal [data-add-stop]');
assert.equal(await page.locator('#modal .pick-pop [data-station-choice]').count(), 10, 'ten stations to choose from');
await page.click('#modal [data-pick-close]');
const ids = await page.evaluate(() => window.__game.game.stations.map(station => station.id));
await setRoute(page, ids.slice(0, 9));
assert.equal(await page.locator('#modal [data-add-stop]').count(), 0, 'no tenth stop');
assert.deepEqual(await page.locator('#modal .plan-stop .num').allTextContents(), ['1', '2', '3', '4', '5', '6', '7', '8', '9'], 'nine stops, numbered');
await page.screenshot({ path: 'shots/route-nine.png' });
await page.click('[data-buy]');
await page.waitForTimeout(300);
assert.equal(await page.evaluate(() => window.__game.game.trains.at(-1)?.route.length), 9, 'a train with nine stops');

// a station more than once: A, B, C, B (and back to A)
await page.keyboard.press('b');
await page.waitForSelector('#modal .buy');
const route = async () => (await planOnPage(page)).map(station => station.station);
const [stationA, stationB, stationC] = ids;
await setRoute(page, [stationA, stationB, stationC, stationB]);
assert.deepEqual(await route(), [stationA, stationB, stationC, stationB], 'the route in calling order, B twice');
await page.click('#modal [data-add-stop]');
assert.match(await page.locator(`#modal [data-station-choice="${stationB}"]`).textContent(), /stop 2, 4/, "B's choice shows both its places");
assert.equal(await page.locator(`#modal [data-station-choice="${stationB}"]`).isDisabled(), false, 'B again straight after B may be chosen');
await page.click('#modal [data-pick-close]');
assert.match(await page.textContent('#modal .route-back'), /back to/);
await page.screenshot({ path: 'shots/route-repeat.png' });
// remove C: B and B side by side, which is fine while the route is built (saved as one call), and so is ending at A,
// where the route starts (the train goes back there by itself)
await page.click('#modal [data-pick-station="2"]');
await page.click('#modal .pick-pop .no-station');
assert.deepEqual(await route(), [stationA, stationB, stationB]);
assert.equal(await page.locator('#modal .route-note').count(), 0, 'no complaint');
assert.ok(await page.locator('#modal [data-buy]').isEnabled());
await page.click('#modal [data-pick-station="2"]');
assert.equal(await page.locator(`#modal [data-station-choice="${stationA}"]`).isDisabled(), false, 'A may end it');
await page.click('#modal [data-pick-close]');
// on to C, and the second B becomes A: fine
await addStop(page, stationC);
await page.click('#modal [data-pick-station="2"]');
await page.click(`#modal [data-station-choice="${stationA}"]`);
assert.deepEqual(await route(), [stationA, stationB, stationA, stationC]);
assert.ok(await page.locator('#modal [data-buy]').isEnabled());
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
assert.deepEqual(await page.evaluate(() => window.__game.game.trains.at(-1).route.map(station => station.station)), [stationA, stationB, stationA, stationC], 'a train calling at A twice');
// the train's panel: Change route & cars near the top, where a station's Upgrade button is
await closeModals(page);
await page.evaluate(() => { const train = window.__game.game.trains.at(-1); document.querySelector('#trains-btn').click(); return train.id; });
await page.locator(`#modal [data-train="${await page.evaluate(() => window.__game.game.trains.at(-1).id)}"]`).first().click();
const order = await page.evaluate(() => [...document.querySelectorAll('#context > *')].map(element => element.matches('[data-edit]') || element.querySelector?.('[data-edit]') ? 'EDIT' : element.className || element.tagName));
assert.equal(order[order.indexOf('sub') + 1], 'EDIT', `right after the engine line: ${order.join(', ')}`);
assert.ok(await page.locator('#context [data-edit]').evaluate(button => button.classList.contains('small') && !button.classList.contains('ghost')), 'styled like Upgrade');

assert.deepEqual(errors, []);
await browser.close();
console.log('route ok');
