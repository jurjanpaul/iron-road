// A refit of a train on its way (the dialog): a rename leaves it where it is; new cars wait for its next stop, shown in
// its panel meanwhile, and go on there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await closeModals(p);
const train = () => p.evaluate(id => { const t = window.__game.game.trains.find(t => t.id === id); return { state: t.state, seg: t.seg, segPos: t.segPos, cars: t.wagons.map(w => w.type), newCars: t.newCars ?? null, stopIdx: t.stopIdx }; }, line.train);
// on its way
await p.evaluate(id => {
  const { game, advance } = window.__game, t = game.trains.find(t => t.id === id);
  game.speed = 0;
  for (let d = 0; d < 300 && !(t.state === 'moving' && t.seg >= 3); d += 0.05) advance(game, 0.05);
}, line.train);
const before = await train();
assert.equal(before.state, 'moving');

await pickTrain(p, line.train);
await p.click(`#side [data-edit="${line.train}"]`);
await p.waitForSelector('#modal [data-buy]');
await p.locator('#modal input[name="train-name"]').fill('The Flyer');
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
const renamed = await train();
assert.deepEqual({ ...renamed }, { ...before }, 'renamed only: still on its way, where it was');

await p.click(`#side [data-edit="${line.train}"]`);
await p.waitForSelector('#modal [data-buy]');
await p.click('#modal [data-add="mail"]');
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
const refitted = await train();
assert.equal(refitted.state, 'moving'); assert.equal(refitted.seg, before.seg);
assert.deepEqual(refitted.cars, before.cars, 'the old cars still on');
assert.deepEqual(refitted.newCars, [...before.cars, 'mail'], 'the new ones waiting');
await p.waitForFunction(() => /New cars, to go on at its next stop/.test(document.querySelector('#side')?.textContent), null, { timeout: 3000 });
await p.screenshot({ path: 'shots/refit-running.png' });

await p.evaluate(id => {
  const { game, advance } = window.__game, t = game.trains.find(t => t.id === id);
  for (let d = 0; d < 300 && t.state === 'moving'; d += 0.05) advance(game, 0.05);
}, line.train);
const arrived = await train();
assert.deepEqual(arrived.cars, [...before.cars, 'mail'], 'on at the next stop');
assert.equal(arrived.newCars, null);
await p.waitForFunction(() => !/New cars, to go on/.test(document.querySelector('#side')?.textContent), null, { timeout: 3000 });
assert.deepEqual(errors, []);
await b.close();
console.log('ok');
