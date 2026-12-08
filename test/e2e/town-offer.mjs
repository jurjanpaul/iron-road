// A town's council offering to buy new shares when your first station there is built: accepted, and declined.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, clickTile } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 860 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);
// the two biggest towns: the first station in one, then track to the other
const [a, c] = await p.evaluate(() => {
  const { game, scene } = window.__game;
  window.__townOfferRoll = 0; // (every town offers, if it can afford to)
  game.reports.push({}, {}); // (and the railroad has had its two annual reports)
  game.cash = 1e7;
  const [a, c] = game.world.cities.slice().sort((p, q) => q.size - p.size || q.tiles.length - p.tiles.length);
  scene.centerOn((a.x + 0.5) * 32, (a.y + 0.5) * 32, 1.3);
  return [a, c].map(t => ({ x: t.x, y: t.y, name: t.name }));
});
await p.keyboard.press('s');
await clickTile(p, a);
await p.waitForSelector('#modal:not([hidden]) .town-offer');
const text = await p.textContent('#modal .sheet-body');
assert.match(text, new RegExp(`The council of ${a.name}`));
assert.match(text, /offers to buy 10,000 new shares .* at today’s price of \$5\.00: \$50,000/);
assert.match(text, /The new shares would go to the public\.\s*Accept/, "(nothing more)");
await p.screenshot({ path: 'shots/town-offer.png' });
const cash = await p.evaluate(() => window.__game.game.cash);
await p.click('[data-accept-offer]');
assert.ok(await p.locator('#modal').isHidden(), 'closed');
assert.equal(await p.evaluate(() => window.__game.game.stock.shares), 110000);
assert.equal(await p.evaluate(() => window.__game.game.cash) - cash, 50000);

// the next town: declined
await p.evaluate(([a, c]) => {
  const { game, api, scene } = window.__game;
  api.layTrack(game, api.findBuildPath(game.world, a, c));
  scene.redrawTrack();
  scene.centerOn((c.x + 0.5) * 32, (c.y + 0.5) * 32, 1.3);
}, [a, c]);
await p.keyboard.press('s');
await clickTile(p, c);
await p.waitForSelector('#modal:not([hidden]) .town-offer');
assert.match(await p.textContent('#modal .sheet-body'), new RegExp(`The council of ${c.name}`));
await p.click('#modal .fin-actions [data-close]');
assert.equal(await p.evaluate(() => window.__game.game.stock.shares), 110000, 'declined: no new shares');
assert.deepEqual(errors, []);
await b.close();
console.log('town-offer ok');
