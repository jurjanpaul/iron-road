// A refit of a train on its way (the dialog): a rename leaves it where it is; new wagons for the stop it heads for go
// on there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, pickTrain, addWagon } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page);
await closeModals(page);
const train = () => page.evaluate(id => { const train = window.__game.game.trains.find(candidate => candidate.id === id); return { state: train.state, seg: train.seg, segPos: train.segPos, cars: train.wagons.map(wagon => wagon.type), stopIdx: train.stopIdx, nextIdx: train.nextIdx }; }, line.train);
// on its way
await page.evaluate(id => {
  const { game, advance } = window.__game, train = game.trains.find(candidate => candidate.id === id);
  game.speed = 0;
  for (let day = 0; day < 300 && !(train.state === 'moving' && train.seg >= 3); day += 0.05) advance(game, 0.05);
}, line.train);
const before = await train();
assert.equal(before.state, 'moving');

await pickTrain(page, line.train);
await page.click(`#side [data-edit="${line.train}"]`);
await page.waitForSelector('#modal [data-buy]');
await page.locator('#modal input[name="train-name"]').fill('The Flyer');
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
const renamed = await train();
assert.deepEqual({ ...renamed }, { ...before }, 'renamed only: still on its way, where it was');

await page.click(`#side [data-edit="${line.train}"]`);
await page.waitForSelector('#modal [data-buy]');
// the stop it heads for: its own wagons, one more
const next = before.nextIdx;
await addWagon(page, next, 'mail');
await page.click('#modal [data-buy]');
await page.waitForTimeout(300);
const refitted = await train();
assert.equal(refitted.state, 'moving'); assert.equal(refitted.seg, before.seg);
assert.deepEqual(refitted.cars, before.cars, 'the old cars still on');
await page.screenshot({ path: 'shots/refit-running.png' });

await page.evaluate(id => {
  const { game, advance } = window.__game, train = game.trains.find(candidate => candidate.id === id);
  for (let day = 0; day < 300 && train.state === 'moving'; day += 0.05) advance(game, 0.05);
}, line.train);
const arrived = await train();
assert.deepEqual(arrived.cars, [...before.cars, 'mail'], 'on at the stop it was heading for');
assert.deepEqual(errors, []);
await browser.close();
console.log('ok');
