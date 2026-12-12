// A locomotive may run on its own: bought with no wagons, it runs, and shows in its panel and the Trains pop-up.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain, setRoute, takeOff } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
await buildLine(page);
await closeModals(page);
const before = await page.evaluate(() => window.__game.game.trains.length);

await page.click('#tools [data-tool="train"]');
await page.waitForSelector('#modal .buy');
await setRoute(page, [0, 1]);
for (const k of [0, 1]) while (await page.locator(`#modal .plan-stop[data-k="${k}"] .w`).count()) await takeOff(page, k);
assert.equal(await page.locator('#modal .plan-stop:first-child .w').count(), 0, 'no wagons');
assert.match(await page.textContent('#modal section:last-child'), /engine runs on its own/);
assert.ok(await page.isEnabled('#modal [data-buy]'), 'Buy train is offered');
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
const train = await page.evaluate(() => { const { game } = window.__game; return game.trains.at(-1); });
assert.equal(await page.evaluate(() => window.__game.game.trains.length), before + 1, 'bought');
assert.deepEqual(train.wagons, []);

await page.evaluate(() => { window.__game.game.speed = 3; });
await page.waitForTimeout(3000);
await pickTrain(page, train.id);
await page.waitForTimeout(300);
assert.match(await page.textContent('#focus-name'), new RegExp(train.name));
await page.click('#trains-btn');
await page.waitForTimeout(300);
assert.equal(await page.locator(`#modal .train-list [data-edit="${train.id}"]`).count(), 1, 'in the Trains pop-up');

assert.deepEqual(errors, []);
await browser.close();
console.log('engine-alone ok');
