// A priority shipment on screen: the newspaper announces it; on the map a P beside the name of each station where it
// waits and a D beside its destination's; the station's view says it waits there (or is wanted there), with the fee;
// the train carrying it says so; the trains list shows the fee; delivered: news, and the annual report's other income.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, clickTile, pickTrain } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE); await startGame(p);
const line = await buildLine(p, { zoom: 1.2 });
await closeModals(p);
const ids = await p.evaluate(a => { const { game } = window.__game; return game.stations.filter(s => s.owner === 0).map(s => s.id); });
const [from, to] = ids;
await p.evaluate(([from, to]) => { const { game, api } = window.__game; api.offerPriority(game, { cargo: 'mail', from, to }); }, [from, to]);

// the newspaper
await p.waitForSelector('#modal .headline');
assert.match(await p.textContent('#modal .headline'), /Priority shipment: Mail for/);
await p.screenshot({ path: 'shots/priority-1-news.png' });
await closeModals(p);

// the marks on the map
const marks = () => p.evaluate(() => window.__game.scene.priorityMarks());
assert.deepEqual(await marks(), { [from]: 'P', [to]: 'D' });

// the station's view
await clickTile(p, line.a);
assert.match(await p.textContent('#context .priority-note'), /Priority shipment waiting/);
assert.match(await p.textContent('#context .priority-note'), /Mail/);
// the trains list: the fee
await p.click('#trains-btn');
await p.waitForSelector('#modal .priority-note');
assert.match(await p.textContent('#modal .priority-note'), /Mail .* if delivered now/);
await p.screenshot({ path: 'shots/priority-2-trains.png' });
await closeModals(p);

// the train (it has a mail car) picks it up, says so, and delivers it
await p.evaluate(() => { const { game, api } = window.__game; for (let d = 0; d < 400 && !game.trains[0].priority && game.priority; d++) api.advance(game, 1); });
await closeModals(p);
assert.equal(await p.evaluate(() => window.__game.game.trains[0].priority), true, 'picked up');
await pickTrain(p, line.train);
assert.match(await p.textContent('#context .priority-note'), /Carrying the priority shipment/);
await p.screenshot({ path: 'shots/priority-3-train.png' });
await p.evaluate(() => { const { game, api } = window.__game; for (let d = 0; d < 600 && game.priority; d++) api.advance(game, 1); });
assert.ok(await p.evaluate(() => window.__game.game.news.some(n => /delivered/i.test(n.headline))), 'delivered: in the news');
let delivered = false;
for (let i = 0; i < 8 && !delivered; i++) { // (an annual report may come first)
  await p.waitForTimeout(200);
  if (/delivered/i.test(await p.evaluate(() => document.querySelector('#modal .headline')?.textContent ?? ''))) delivered = true;
  await closeModals(p, { max: 1, wait: 150 });
}
assert.ok(delivered, 'the delivery in the newspaper');
assert.deepEqual(await marks(), {}, 'no marks left');
// the annual report: other income (this year's, at the year end)
if (await p.evaluate(() => window.__game.game.ledger.other > 0)) {
  await p.evaluate(() => { const { game, api } = window.__game; api.advance(game, 360 - (game.day % 360) + 1); });
  let shown = false;
  for (let i = 0; i < 8 && !shown; i++) { // (other news may come first)
    await p.waitForTimeout(300);
    shown = /Priority shipments/.test(await p.evaluate(() => document.querySelector('#modal')?.textContent ?? ''));
    if (!shown) await closeModals(p, { max: 1, wait: 150 });
  }
  assert.ok(shown, 'in the annual report');
} else assert.ok(await p.evaluate(() => window.__game.game.reports.at(-1).other > 0), 'in last year\'s report');
assert.deepEqual(errors, []);
await b.close();
console.log('priority ok');
