// A town's council offering to buy new shares when your first station there is built: accepted, and declined.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, clickTile } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 860 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);
// the two biggest towns: the first station in one, then track to the other
const [biggest, next] = await page.evaluate(() => {
  const { game, scene } = window.__game;
  window.__townOfferRoll = 0; // (every town offers, if it can afford to)
  game.reports.push({}, {}); // (and the railroad has had its two annual reports)
  game.cash = 1e7;
  const [biggest, next] = game.world.cities.slice().sort((p, q) => q.size - p.size || q.tiles.length - p.tiles.length);
  scene.centerOn((biggest.x + 0.5) * 32, (biggest.y + 0.5) * 32, 1.3);
  return [biggest, next].map(town => ({ x: town.x, y: town.y, name: town.name }));
});
await page.keyboard.press('s');
await clickTile(page, biggest);
await page.waitForSelector('#modal:not([hidden]) .town-offer');
const text = await page.textContent('#modal .sheet-body');
assert.match(text, new RegExp(`The council of ${biggest.name}`));
assert.match(text, /offers to buy 10,000 new shares .* at today’s price of \$5\.00: \$50,000/);
assert.match(text, /no broker’s fee\.\s*Accept/, '(nothing more)');
await page.screenshot({ path: 'shots/town-offer.png' });
const cash = await page.evaluate(() => window.__game.game.cash);
await page.click('[data-accept-offer]');
assert.ok(await page.locator('#modal').isHidden(), 'closed');
assert.equal(await page.evaluate(() => window.__game.game.stock.shares), 110000);
assert.equal(await page.evaluate(() => window.__game.game.cash) - cash, 50000);

// the next town: declined
await page.evaluate(([biggest, next]) => {
  const { game, api, scene } = window.__game;
  api.layTrack(game, api.findBuildPath(game.world, biggest, next));
  scene.redrawTrack();
  scene.centerOn((next.x + 0.5) * 32, (next.y + 0.5) * 32, 1.3);
}, [biggest, next]);
await page.keyboard.press('s');
await clickTile(page, next);
await page.waitForSelector('#modal:not([hidden]) .town-offer');
assert.match(await page.textContent('#modal .sheet-body'), new RegExp(`The council of ${next.name}`));
await page.click('#modal .fin-actions [data-close]');
assert.equal(await page.evaluate(() => window.__game.game.stock.shares), 110000, 'declined: no new shares');
assert.deepEqual(errors, []);
await browser.close();
console.log('town-offer ok');
