// In the red, a refit that costs nothing (a new route, wagons taken off) is still allowed; adding wagons is not.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await closeModals(p);
await p.evaluate(() => { const { game } = window.__game; game.speed = 0; game.cash = -50000; });

await p.click('#trains-btn');
await p.click(`#modal .train-list [data-edit="${line.train}"]`);
await p.waitForSelector('#modal [data-buy]');
// a new route: the other way round (free)
const stops = await p.evaluate(id => window.__game.game.trains.find(t => t.id === id).route.map(s => s.station), line.train);
const carsBefore = await p.evaluate(id => window.__game.game.trains.find(t => t.id === id).wagons.map(w => w.type), line.train);
assert.equal(carsBefore.at(-1), 'passengers');
await p.click('#modal [data-unstop="0"]');
await p.click(`#modal .stops [data-stop="${stops[0]}"]`);
assert.ok(await p.isEnabled('#modal [data-buy]'), 'a free refit can be applied in the red');
await p.click('#modal [data-add="mail"]');
assert.ok(!(await p.isEnabled('#modal [data-buy]')), 'a new wagon costs money: not in the red');
await p.click('#modal [data-less="mail"]');
await p.click('#modal [data-less="passengers"]'); // (free too: a wagon taken off)
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
const cars = await p.evaluate(id => window.__game.game.trains.find(t => t.id === id).wagons.map(w => w.type), line.train);
assert.deepEqual(cars, carsBefore.slice(0, -1), 'refitted: a passenger coach fewer');
assert.equal(await p.locator('#modal [data-buy]').count(), 0, 'the dialog closed');
assert.equal(await p.evaluate(() => window.__game.game.cash), -50000, 'for nothing');

assert.deepEqual(errors, []);
await b.close();
console.log('refit-in-red ok');
