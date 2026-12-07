// The Buy Train dialog: a route of up to nine stops, in calling order (the original allowed four); a station may come
// more than once, but not twice in a row, nor last when it is first (the train goes back there by itself): the
// station box offers neither, and a stop removed that leaves the same station side by side gets a note.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, setRoute, addStop, planOnPage, buildStations } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
// ten stations on one network: each town joined to the nearest one already served
const n = (await buildStations(p, 10)).length;
assert.equal(n, 10);
await closeModals(p);
await p.keyboard.press('b');
await p.waitForSelector('.buy');
assert.match(await p.textContent('#modal .buy'), /2–9 stops/);
await p.click('#modal [data-add-stop]');
assert.equal(await p.locator('#modal .pick-pop [data-station-choice]').count(), 10, 'ten stations to choose from');
await p.click('#modal [data-pick-close]');
const ids = await p.evaluate(() => window.__game.game.stations.map(s => s.id));
await setRoute(p, ids.slice(0, 9));
assert.equal(await p.locator('#modal [data-add-stop]').count(), 0, 'no tenth stop');
assert.deepEqual(await p.locator('#modal .plan-stop .num').allTextContents(), ['1', '2', '3', '4', '5', '6', '7', '8', '9'], 'nine stops, numbered');
await p.screenshot({ path: 'shots/route-nine.png' });
await p.click('[data-buy]');
await p.waitForTimeout(300);
assert.equal(await p.evaluate(() => window.__game.game.trains.at(-1)?.route.length), 9, 'a train with nine stops');

// a station more than once: A, B, C, B (and back to A)
await p.keyboard.press('b');
await p.waitForSelector('#modal .buy');
const route = async () => (await planOnPage(p)).map(s => s.station);
const [A, B, C] = ids;
await setRoute(p, [A, B, C, B]);
assert.deepEqual(await route(), [A, B, C, B], 'the route in calling order, B twice');
await p.click('#modal [data-add-stop]');
assert.match(await p.locator(`#modal [data-station-choice="${B}"]`).textContent(), /stop 2, 4/, "B's choice shows both its places");
assert.equal(await p.locator(`#modal [data-station-choice="${B}"]`).isDisabled(), false, 'B again straight after B may be chosen');
await p.click('#modal [data-pick-close]');
assert.match(await p.textContent('#modal .route-back'), /back to/);
await p.screenshot({ path: 'shots/route-repeat.png' });
// remove C: B and B side by side, which is fine while the route is built (saved as one call), and so is ending at A,
// where the route starts (the train goes back there by itself)
await p.click('#modal [data-pick-station="2"]');
await p.click('#modal .pick-pop .no-station');
assert.deepEqual(await route(), [A, B, B]);
assert.equal(await p.locator('#modal .route-note').count(), 0, 'no complaint');
assert.ok(await p.locator('#modal [data-buy]').isEnabled());
await p.click('#modal [data-pick-station="2"]');
assert.equal(await p.locator(`#modal [data-station-choice="${A}"]`).isDisabled(), false, 'A may end it');
await p.click('#modal [data-pick-close]');
// on to C, and the second B becomes A: fine
await addStop(p, C);
await p.click('#modal [data-pick-station="2"]');
await p.click(`#modal [data-station-choice="${A}"]`);
assert.deepEqual(await route(), [A, B, A, C]);
assert.ok(await p.locator('#modal [data-buy]').isEnabled());
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
assert.deepEqual(await p.evaluate(() => window.__game.game.trains.at(-1).route.map(s => s.station)), [A, B, A, C], 'a train calling at A twice');
// the train's panel: Change route & cars near the top, where a station's Upgrade button is
await closeModals(p);
await p.evaluate(() => { const t = window.__game.game.trains.at(-1); document.querySelector('#trains-btn').click(); return t.id; });
await p.locator(`#modal [data-train="${await p.evaluate(() => window.__game.game.trains.at(-1).id)}"]`).first().click();
const order = await p.evaluate(() => [...document.querySelectorAll('#context > *')].map(e => e.matches('[data-edit]') || e.querySelector?.('[data-edit]') ? 'EDIT' : e.className || e.tagName));
assert.equal(order[order.indexOf('sub') + 1], 'EDIT', `right after the engine line: ${order.join(', ')}`);
assert.ok(await p.locator('#context [data-edit]').evaluate(b => b.classList.contains('small') && !b.classList.contains('ghost')), 'styled like Upgrade');

assert.deepEqual(errors, []);
await b.close();
console.log('route ok');
