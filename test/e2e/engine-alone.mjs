// A locomotive may run on its own: bought with no wagons, it runs, and shows in its panel and the Trains pop-up.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain, setRoute, takeOff } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
await buildLine(p);
await closeModals(p);
const before = await p.evaluate(() => window.__game.game.trains.length);

await p.click('#tools [data-tool="train"]');
await p.waitForSelector('#modal .buy');
await setRoute(p, [0, 1]);
for (const k of [0, 1]) while (await p.locator(`#modal .plan-stop[data-k="${k}"] .w`).count()) await takeOff(p, k);
assert.equal(await p.locator('#modal .plan-stop:first-child .w').count(), 0, 'no wagons');
assert.match(await p.textContent('#modal section:last-child'), /engine runs on its own/);
assert.ok(await p.isEnabled('#modal [data-buy]'), 'Buy train is offered');
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
const t = await p.evaluate(() => { const { game } = window.__game; return game.trains.at(-1); });
assert.equal(await p.evaluate(() => window.__game.game.trains.length), before + 1, 'bought');
assert.deepEqual(t.wagons, []);

await p.evaluate(() => { window.__game.game.speed = 3; });
await p.waitForTimeout(3000);
await pickTrain(p, t.id);
await p.waitForTimeout(300);
assert.match(await p.textContent('#focus-name'), new RegExp(t.name));
await p.click('#trains-btn');
await p.waitForTimeout(300);
assert.equal(await p.locator(`#modal .train-list [data-edit="${t.id}"]`).count(), 1, 'in the Trains pop-up');

assert.deepEqual(errors, []);
await b.close();
console.log('engine-alone ok');
