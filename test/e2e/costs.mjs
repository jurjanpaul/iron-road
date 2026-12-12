// Running costs in the UI: cars priced in the Buy dialog, a train's earnings against its maintenance,
// a new engine for an old train, the economic climate, and the annual report's expense lines.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain, setRoute, PRESS } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page, { console: true });
await page.goto(PAGE);
await startGame(page);
const line = await buildLine(page, { zoom: 1.3 });
const cash = () => page.evaluate(() => window.__game.game.cash);

// 1. the Buy dialog prices the cars too
await page.keyboard.press('b');
await page.waitForSelector('.buy');
await setRoute(page, [0, 1]);
// only engines that can be had now are shown (in 1830: the Grasshopper alone)
await page.click('.buy [data-pick-engine]');
const offered = await page.evaluate(() => [...document.querySelectorAll('.engines-pop [data-loco]')].map(button => button.dataset.loco));
await page.click('#modal [data-pick-close]');
const available = await page.evaluate(() => window.__game.api.availableLocos(window.__game.game).map(loco => loco.id));
assert.deepEqual(offered, available, 'engines on offer');
assert.doesNotMatch(await page.textContent('.buy'), /from 18\d\d/, 'no engines of the future');
const footer = await page.textContent('.buy footer');
assert.match(footer, /engine \$[\d,]+ \+ 3 cars at \$5,000/, footer);
await page.screenshot({ path: 'shots/costs-1-buy.png' });
await page.click('#modal [data-close]');

// 2. the train panel: what it earned this year against its maintenance, and its age
await page.evaluate(id => { const { game, advance } = window.__game; game.trains[id].wear = 3000; advance(game, 40); }, line.train);
await closeModals(page);
// from the Trains pop-up: picking a train closes it and brings the train into focus
await pickTrain(page, line.train);
assert.ok(await page.locator('#modal').isHidden(), 'the pop-up closes');
await page.waitForSelector('#context .stats');
const panel = await page.textContent('#context');
assert.match(panel, /Maintenance a year\s*−\$[\d,]+/, 'maintenance shown');
assert.match(panel, /Last year, after maintenance\s*—/, 'no last year yet');
assert.match(panel, /Engine age\s*0 yrs/);
await page.screenshot({ path: 'shots/costs-2-panel.png' });

// 3. a new engine for it: paid for, and the wear is gone
await page.click(`[data-edit="${line.train}"]`);
await page.waitForSelector('.buy');
assert.match(await page.textContent('.buy .engine-pick'), /Grasshopper/, 'its own engine');
await page.click('.buy [data-pick-engine]');
assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.engines-pop [data-loco]')].map(button => button.dataset.loco)),
  await page.evaluate(() => window.__game.api.availableLocos(window.__game.game).map(loco => loco.id)), 'a new one: what can be had now');
await page.click('.engines-pop [data-loco="grasshopper"]');
assert.match(await page.textContent('.buy footer'), /a new [A-Z][a-z]+: \$[\d,]+/);
const before = await cash();
await page.click('.buy [data-buy]');
const seen = await page.evaluate(id => { const train = window.__game.game.trains[id]; return { wear: train.wear, price: train.loco.price }; }, line.train);
assert.equal(seen.wear, 0, 'a new engine has no wear');
assert.equal(before - await cash(), seen.price, 'the engine was paid for');

// 4. the climate: in Finances, and a change of climate is front-page news
await page.click('#finance-btn');
assert.match(await page.textContent('#modal'), /Economic climate\s*Normal/);
await page.click('#modal [data-close]');
await page.evaluate(() => { const { game, api } = window.__game; game.economy.state = 'boom'; api.announce(game, 'Boom times!', 'The country is booming.', 'economy'); });
await page.waitForSelector('#modal .paper h2.headline');
assert.match(await page.textContent('#modal h2.headline'), /Boom times!/);
await page.screenshot({ path: 'shots/costs-3-boom.png' });
await closeModals(page);

// 5. the annual report lists the running costs
await page.evaluate(() => { const { game, advance } = window.__game; game.economy.state = 'normal'; advance(game, 360 - (game.day % 360) + 1); });
// (other news of the year may come first)
for (let i = 0; i < 30 && !(await page.locator('#modal:not([hidden]) table.report').count()); i++) {
  if (await page.locator(PRESS).count()) await page.click(PRESS, { noWaitAfter: true }); // (urgent news over it: later)
  else if (await page.locator('#modal:not([hidden]) [data-close]').count()) await page.click('#modal [data-close]', { noWaitAfter: true });
  await page.waitForTimeout(200);
}
const report = await page.textContent('#modal');
for (const line of ['Train maintenance', 'Track maintenance', 'Station maintenance', 'Bond interest']) assert.ok(report.includes(line), `${line} in the report`);
assert.doesNotMatch(report, /NaN/);
await page.screenshot({ path: 'shots/costs-4-report.png' });

// 6. retiring a train: asked first, then it is gone, from the list and the map
await closeModals(page);
await pickTrain(page, line.train);
await page.click(`[data-edit="${line.train}"]`); // (retiring is in the edit dialog)
await page.click(`#modal [data-retire="${line.train}"]`);
await page.waitForSelector('[data-confirm-retire]');
await page.screenshot({ path: 'shots/costs-5-retire.png' });
await page.click('[data-confirm-retire]');
await page.waitForTimeout(400);
assert.equal(await page.evaluate(() => window.__game.game.trains.length), 0, 'retired');
await pickTrain(page);
assert.equal(await page.locator('#modal .train-list [data-train]').count(), 0, 'gone from the list');
await page.click('#modal .close-x');
assert.equal(await page.evaluate(id => window.__game.scene._view(id), line.train), undefined, 'and from the map');
assert.deepEqual(errors, []);
await browser.close();
console.log('costs ok');
