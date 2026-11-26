// The Buy Train dialog: a route of up to nine stops; a tenth click does nothing (the original allowed four).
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
assert.match(await p.textContent('#modal .buy'), /pick 2–9 stops in order/);
const stops = p.locator('#modal .buy .stop[data-stop]');
assert.equal(await stops.count(), 10, 'ten stations to choose from');
for (let k = 0; k < 10; k++) await p.locator('#modal .buy .stop[data-stop]').nth(k).click();
const numbers = await p.locator('#modal .buy .stop.on i').allTextContents();
assert.deepEqual(numbers.map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9], 'nine stops, numbered');
await p.screenshot({ path: 'shots/route-nine.png' });
await p.click('[data-buy]');
await p.waitForTimeout(300);
assert.equal(await p.evaluate(() => window.__game.game.trains.at(-1)?.stops.length), 9, 'a train with nine stops');
assert.deepEqual(errors, []);
await b.close();
console.log('route ok');
