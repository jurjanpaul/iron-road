// In the red, a refit that costs nothing (a new route, wagons taken off) is still allowed; adding wagons is not.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, addStop, addWagon, takeOff } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page);
await closeModals(page);
await page.evaluate(() => { const { game } = window.__game; game.speed = 0; game.cash = -50000; });

await page.click('#trains-btn');
await page.click(`#modal .train-list [data-edit="${line.train}"]`);
await page.waitForSelector('#modal [data-buy]');
// a new route: the other way round (free)
const stops = await page.evaluate(id => window.__game.game.trains.find(train => train.id === id).route.map(stop => stop.station), line.train);
const carsBefore = await page.evaluate(id => window.__game.game.trains.find(train => train.id === id).wagons.map(wagon => wagon.type), line.train);
assert.equal(carsBefore.at(-1), 'passengers');
await page.click('#modal .plan-stop [data-pick-station="0"]');
await page.click('#modal .pick-pop .no-station');
await addStop(page, stops[0]);
assert.ok(await page.isEnabled('#modal [data-buy]'), 'a free refit can be applied in the red');
await addWagon(page, 0, 'mail');
assert.ok(!(await page.isEnabled('#modal [data-buy]')), 'a new wagon costs money: not in the red');
const count = carsBefore.length;
await takeOff(page, 0, count); // (the mail)
await takeOff(page, 0, count - 1); // (free too: a wagon taken off)
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
const route = await page.evaluate(id => window.__game.game.trains.find(train => train.id === id).route, line.train);
assert.deepEqual(route.map(stop => stop.station), [stops[1], stops[0]], 'the other way round');
assert.deepEqual(route[0].wagons, carsBefore.slice(0, -1), 'refitted: a passenger coach fewer, from its first stop');
assert.equal(await page.locator('#modal [data-buy]').count(), 0, 'the dialog closed');
assert.equal(await page.evaluate(() => window.__game.game.cash), -50000, 'for nothing');

assert.deepEqual(errors, []);
await browser.close();
console.log('refit-in-red ok');
