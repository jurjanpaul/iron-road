// The Buy Train dialog: a route of up to nine stops, in calling order (the original allowed four); a station may come
// more than once, but not twice in a row, nor last when it is first (the train goes back there by itself).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
// ten stations on one network: each town joined to the nearest one already served
const n = await p.evaluate(() => {
  const { game, api } = window.__game;
  game.cash = 1e8;
  const towns = game.world.cities, served = [towns[0]];
  api.placeStation(game, towns[0].x, towns[0].y);
  while (game.stations.length < 10) {
    let best = null;
    for (const a of served) for (const c of towns) if (!served.includes(c)) { const d = Math.hypot(c.x - a.x, c.y - a.y); if (d > 5 && (!best || d < best.d)) best = { a, c, d }; }
    served.push(best.c);
    const path = api.findBuildPath(game.world, best.a, best.c);
    if (path && api.layTrack(game, path).ok) api.placeStation(game, best.c.x, best.c.y);
  }
  window.__game.scene.redrawTrack(); window.__game.scene.redrawStations();
  return game.stations.length;
});
assert.equal(n, 10);
await closeModals(p);
await p.keyboard.press('b');
await p.waitForSelector('.buy');
assert.match(await p.textContent('#modal .buy'), /2–9 stops/);
const stops = p.locator('#modal .buy .stop[data-stop]');
assert.equal(await stops.count(), 10, 'ten stations to choose from');
for (let k = 0; k < 9; k++) await p.locator('#modal .buy .stop[data-stop]').nth(k).click();
assert.ok(await p.locator('#modal .buy .stop[data-stop]').nth(9).isDisabled(), 'no tenth stop');
const numbers = await p.locator('#modal .buy .stop.on i').allTextContents();
assert.deepEqual(numbers.map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'nine stops, numbered');
await p.screenshot({ path: 'shots/route-nine.png' });
await p.click('[data-buy]');
await p.waitForTimeout(300);
assert.equal(await p.evaluate(() => window.__game.game.trains.at(-1)?.route.length), 9, 'a train with nine stops');

// a station more than once: A, B, C, B (and back to A)
await p.keyboard.press('b');
await p.waitForSelector('#modal .buy');
const ids = await p.evaluate(() => window.__game.game.stations.map(s => s.id));
const station = id => p.locator(`#modal .buy .stop[data-stop="${id}"]`);
const route = () => p.locator('#modal .route-list li').evaluateAll(lis => lis.map(li => li.dataset.station).map(Number));
const [A, B, C] = ids;
for (const id of [A, B, C, B]) await station(id).click();
assert.deepEqual(await route(), [A, B, C, B], 'the route in calling order, B twice');
assert.equal((await station(B).locator('i').textContent()).trim(), '2 · 4', "B's button shows both its places");
assert.ok(await station(B).isDisabled(), 'not B again straight after B');
assert.match(await p.textContent('#modal .route-back'), /then back to/);
await p.screenshot({ path: 'shots/route-repeat.png' });
// remove C: B and B side by side merge
await p.locator('#modal .route-list li').nth(2).locator('[data-unstop]').click();
assert.deepEqual(await route(), [A, B], 'C gone, the two Bs merged');
// ending at A, where it starts: a note, and no buying
await station(A).click();
assert.deepEqual(await route(), [A, B, A]);
assert.match(await p.textContent('#modal .route-note'), /No need to end at/);
assert.ok(await p.locator('#modal [data-buy]').isDisabled(), 'not with a route ending where it starts');
// on to C: fine
await station(C).click();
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
