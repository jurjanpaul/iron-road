// A train sent to the square it is on (turning back at its station after a rate war tore up its line, say) has a
// path of that one square, and arrives at once. If a frame draws it first, it is drawn standing there: no error, and
// the game runs on. (Such a frame once threw, which stopped the game for good.)
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, closeModals, buildStations, collectErrors } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
const ids = await buildStations(p, 2);
await closeModals(p);
await p.evaluate(ids => {
  const { game, api, advance } = window.__game;
  const t = api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], ids).train;
  for (let d = 0; d < 200 && !(t.state === 'moving' && t.seg > 2); d += 0.05) advance(game, 0.05);
}, ids);
await p.waitForTimeout(500); // (drawn on its way: a trail behind it)
// the game paused, so a frame draws it before it arrives
await p.evaluate(() => {
  const { game } = window.__game, t = game.trains[0], s = game.stations[t.route[1].station];
  t.path = [[s.x, s.y], [s.x, s.y]]; t.lengths = [0]; t.seg = 0; t.segPos = 0; t.nextIdx = 1; t.state = 'moving';
});
await p.waitForTimeout(800);
assert.deepEqual(errors, [], 'drawn without an error');
const day = await p.evaluate(() => window.__game.game.day);
await p.evaluate(() => document.querySelector('#speed [data-speed="1"]').click());
await p.waitForTimeout(1500);
assert.ok(await p.evaluate(() => window.__game.game.day) > day, 'the game runs on');
assert.equal(await p.evaluate(() => window.__game.game.trains[0].state === 'moving' && window.__game.game.trains[0].path.length === 2 && window.__game.game.trains[0].lengths[0] === 0), false, 'and it has arrived');
assert.deepEqual(errors, []);
await b.close();
console.log('arrives-at-once ok');
