// A priority shipment on screen: the newspaper announces it; on the map a P beside the name of each station where it
// waits and a D beside its destination's; the station's view says it waits there (or is wanted there), with the fee;
// the train carrying it says so; the trains list shows the fee; delivered: news, and the annual report's other income.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, clickTile, pickTrain } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE); await startGame(page);
const line = await buildLine(page, { zoom: 1.2 });
await closeModals(page);
const ids = await page.evaluate(() => { const { game } = window.__game; return game.stations.filter(station => station.owner === 0).map(station => station.id); });
const [from, to] = ids;
await page.evaluate(([from, to]) => { const { game, api } = window.__game; api.offerPriority(game, { cargo: 'mail', from, to }); }, [from, to]);

// the newspaper
await page.waitForSelector('#modal .headline');
assert.match(await page.textContent('#modal .headline'), /Priority shipment: Mail for/);
await page.screenshot({ path: 'shots/priority-1-news.png' });
await closeModals(page);

// the marks on the map
const marks = () => page.evaluate(() => window.__game.scene.priorityMarks());
assert.deepEqual(await marks(), { [from]: 'P', [to]: 'D' });

// the station's view
await clickTile(page, line.from);
assert.match(await page.textContent('#context .priority-note'), /Priority shipment waiting/);
assert.match(await page.textContent('#context .priority-note'), /Mail/);
// the trains list: the fee
await page.click('#trains-btn');
await page.waitForSelector('#modal .priority-note');
assert.match(await page.textContent('#modal .priority-note'), /Mail .* if delivered now/);
await page.screenshot({ path: 'shots/priority-2-trains.png' });
await closeModals(page);

// the train (it has a mail car) picks it up, says so, and delivers it
await page.evaluate(() => { const { game, api } = window.__game; for (let day = 0; day < 400 && !game.trains[0].priority && game.priority; day++) api.advance(game, 1); });
await closeModals(page);
assert.equal(await page.evaluate(() => window.__game.game.trains[0].priority), true, 'picked up');
await pickTrain(page, line.train);
assert.match(await page.textContent('#context .priority-note'), /Carrying the priority shipment/);
await page.screenshot({ path: 'shots/priority-3-train.png' });
await page.evaluate(() => { const { game, api } = window.__game; for (let day = 0; day < 600 && game.priority; day++) api.advance(game, 1); });
assert.ok(await page.evaluate(() => window.__game.game.news.some(item => /delivered/i.test(item.headline))), 'delivered: in the news');
let delivered = false;
for (let i = 0; i < 8 && !delivered; i++) { // (an annual report may come first)
  await page.waitForTimeout(200);
  if (/delivered/i.test(await page.evaluate(() => document.querySelector('#modal .headline')?.textContent ?? ''))) delivered = true;
  await closeModals(page, { max: 1, wait: 150 });
}
assert.ok(delivered, 'the delivery in the newspaper');
assert.deepEqual(await marks(), {}, 'no marks left');
// the annual report: other income (this year's, at the year end)
if (await page.evaluate(() => window.__game.game.ledger.other > 0)) {
  await page.evaluate(() => { const { game, api } = window.__game; api.advance(game, 360 - (game.day % 360) + 1); });
  let shown = false;
  for (let i = 0; i < 8 && !shown; i++) { // (other news may come first)
    await page.waitForTimeout(300);
    shown = /Priority shipments/.test(await page.evaluate(() => document.querySelector('#modal')?.textContent ?? ''));
    if (!shown) await closeModals(page, { max: 1, wait: 150 });
  }
  assert.ok(shown, 'in the annual report');
} else assert.ok(await page.evaluate(() => window.__game.game.reports.at(-1).other > 0), 'in last year\'s report');
assert.deepEqual(errors, []);
await browser.close();
console.log('priority ok');
