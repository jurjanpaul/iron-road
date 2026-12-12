// A train sent to the square it is on (turning back at its station after a rate war tore up its line, say) has a
// path of that one square, and arrives at once. If a frame draws it first, it is drawn standing there: no error, and
// the game runs on. (Such a frame once threw, which stopped the game for good.)
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, buildStations, collectErrors } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
const ids = await buildStations(page, 2);
await closeModals(page);
await page.evaluate(ids => {
  const { game, api, advance } = window.__game;
  const train = api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], ids).train;
  for (let day = 0; day < 200 && !(train.state === 'moving' && train.seg > 2); day += 0.05) advance(game, 0.05);
}, ids);
await page.waitForTimeout(500); // (drawn on its way: a trail behind it)
// the game paused, so a frame draws it before it arrives
await page.evaluate(() => {
  const { game } = window.__game, train = game.trains[0], station = game.stations[train.route[1].station];
  train.path = [[station.x, station.y], [station.x, station.y]]; train.lengths = [0]; train.seg = 0; train.segPos = 0; train.nextIdx = 1; train.state = 'moving';
});
await page.waitForTimeout(800);
assert.deepEqual(errors, [], 'drawn without an error');
const day = await page.evaluate(() => window.__game.game.day);
await page.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
await page.waitForTimeout(1500);
assert.ok(await page.evaluate(() => window.__game.game.day) > day, 'the game runs on');
assert.equal(await page.evaluate(() => window.__game.game.trains[0].state === 'moving' && window.__game.game.trains[0].path.length === 2 && window.__game.game.trains[0].lengths[0] === 0), false, 'and it has arrived');
assert.deepEqual(errors, []);
await browser.close();
console.log('arrives-at-once ok');
