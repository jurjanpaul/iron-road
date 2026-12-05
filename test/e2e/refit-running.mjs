// A refit of a train on its way (the dialog): a rename leaves it where it is; new wagons for the stop it heads for go
// on there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain, addWagon } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p);
await closeModals(p);
const train = () => p.evaluate(id => { const t = window.__game.game.trains.find(t => t.id === id); return { state: t.state, seg: t.seg, segPos: t.segPos, cars: t.wagons.map(w => w.type), stopIdx: t.stopIdx, nextIdx: t.nextIdx }; }, line.train);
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
// the stop it heads for: its own wagons, one more
const next = before.nextIdx;
await p.click(`#modal [data-change="${next}"]`);
await addWagon(p, next, 'mail');
await p.click('#modal [data-buy]');
await p.waitForTimeout(300);
const refitted = await train();
assert.equal(refitted.state, 'moving'); assert.equal(refitted.seg, before.seg);
assert.deepEqual(refitted.cars, before.cars, 'the old cars still on');
await p.screenshot({ path: 'shots/refit-running.png' });

await p.evaluate(id => {
  const { game, advance } = window.__game, t = game.trains.find(t => t.id === id);
  for (let d = 0; d < 300 && t.state === 'moving'; d += 0.05) advance(game, 0.05);
}, line.train);
const arrived = await train();
assert.deepEqual(arrived.cars, [...before.cars, 'mail'], 'on at the stop it was heading for');
assert.deepEqual(errors, []);
await b.close();
console.log('ok');
