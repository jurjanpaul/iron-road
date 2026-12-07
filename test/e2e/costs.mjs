// Running costs in the UI: cars priced in the Buy dialog, a train's earnings against its maintenance,
// a new engine for an old train, the economic climate, and the annual report's expense lines.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain, setRoute, PRESS } from '../browser.mjs';

const browser = await launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p, { console: true });
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p, { zoom: 1.3 });
const cash = () => p.evaluate(() => window.__game.game.cash);

// 1. the Buy dialog prices the cars too
await p.keyboard.press('b');
await p.waitForSelector('.buy');
await setRoute(p, [0, 1]);
// only engines that can be had now are shown (in 1830: the Grasshopper alone)
await p.click('.buy [data-pick-engine]');
const offered = await p.evaluate(() => [...document.querySelectorAll('.engines-pop [data-loco]')].map(c => c.dataset.loco));
await p.click('#modal [data-pick-close]');
const available = await p.evaluate(() => window.__game.api.availableLocos(window.__game.game).map(l => l.id));
assert.deepEqual(offered, available, 'engines on offer');
assert.doesNotMatch(await p.textContent('.buy'), /from 18\d\d/, 'no engines of the future');
const footer = await p.textContent('.buy footer');
assert.match(footer, /engine \$[\d,]+ \+ 3 cars at \$5,000/, footer);
await p.screenshot({ path: 'shots/costs-1-buy.png' });
await p.click('#modal [data-close]');

// 2. the train panel: what it earned this year against its maintenance, and its age
await p.evaluate(id => { const { game, advance } = window.__game; game.trains[id].wear = 3000; advance(game, 40); }, line.train);
await closeModals(p);
// from the Trains pop-up: picking a train closes it and brings the train into focus
await pickTrain(p, line.train);
assert.ok(await p.locator('#modal').isHidden(), 'the pop-up closes');
await p.waitForSelector('#context .stats');
const panel = await p.textContent('#context');
assert.match(panel, /Maintenance a year\s*−\$[\d,]+/, 'maintenance shown');
assert.match(panel, /Last year, after maintenance\s*—/, 'no last year yet');
assert.match(panel, /Engine age\s*0 yrs/);
await p.screenshot({ path: 'shots/costs-2-panel.png' });

// 3. a new engine for it: paid for, and the wear is gone
await p.click(`[data-edit="${line.train}"]`);
await p.waitForSelector('.buy');
assert.match(await p.textContent('.buy .engine-pick'), /Grasshopper/, 'its own engine');
await p.click('.buy [data-pick-engine]');
assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.engines-pop [data-loco]')].map(c => c.dataset.loco)),
  await p.evaluate(() => window.__game.api.availableLocos(window.__game.game).map(l => l.id)), 'a new one: what can be had now');
await p.click('.engines-pop [data-loco="grasshopper"]');
assert.match(await p.textContent('.buy footer'), /a new [A-Z][a-z]+: \$[\d,]+/);
const before = await cash();
await p.click('.buy [data-buy]');
const t = await p.evaluate(id => { const t = window.__game.game.trains[id]; return { wear: t.wear, price: t.loco.price }; }, line.train);
assert.equal(t.wear, 0, 'a new engine has no wear');
assert.equal(before - await cash(), t.price, 'the engine was paid for');

// 4. the climate: in Finances, and a change of climate is front-page news
await p.click('#finance-btn');
assert.match(await p.textContent('#modal'), /Economic climate\s*Normal/);
await p.click('#modal [data-close]');
await p.evaluate(() => { const { game, api } = window.__game; game.economy.state = 'boom'; api.announce(game, 'Boom times!', 'The country is booming.', 'economy'); });
await p.waitForSelector('#modal .paper h2.headline');
assert.match(await p.textContent('#modal h2.headline'), /Boom times!/);
await p.screenshot({ path: 'shots/costs-3-boom.png' });
await closeModals(p);

// 5. the annual report lists the running costs
await p.evaluate(() => { const { game, advance } = window.__game; game.economy.state = 'normal'; advance(game, 360 - (game.day % 360) + 1); });
// (other news of the year may come first)
for (let i = 0; i < 30 && !(await p.locator('#modal:not([hidden]) table.report').count()); i++) {
  if (await p.locator(PRESS).count()) await p.click(PRESS, { noWaitAfter: true }); // (urgent news over it: later)
  else if (await p.locator('#modal:not([hidden]) [data-close]').count()) await p.click('#modal [data-close]', { noWaitAfter: true });
  await p.waitForTimeout(200);
}
const report = await p.textContent('#modal');
for (const line of ['Train maintenance', 'Track maintenance', 'Station maintenance', 'Bond interest']) assert.ok(report.includes(line), `${line} in the report`);
assert.doesNotMatch(report, /NaN/);
await p.screenshot({ path: 'shots/costs-4-report.png' });

// 6. retiring a train: asked first, then it is gone, from the list and the map
await closeModals(p);
await pickTrain(p, line.train);
await p.click(`[data-edit="${line.train}"]`); // (retiring is in the edit dialog)
await p.click(`#modal [data-retire="${line.train}"]`);
await p.waitForSelector('[data-confirm-retire]');
await p.screenshot({ path: 'shots/costs-5-retire.png' });
await p.click('[data-confirm-retire]');
await p.waitForTimeout(400);
assert.equal(await p.evaluate(() => window.__game.game.trains.length), 0, 'retired');
await pickTrain(p);
assert.equal(await p.locator('#modal .train-list [data-train]').count(), 0, 'gone from the list');
await p.click('#modal .close-x');
assert.equal(await p.evaluate(id => window.__game.scene._view(id), line.train), undefined, 'and from the map');
assert.deepEqual(errors, []);
await browser.close();
console.log('costs ok');
