// Each map's own cargo (December 2026): a mill's panel says what it takes and makes; Buy a Train offers the map's
// wagons; oil struck in Pennsylvania in 1859 comes onto the map then, with the news, its badge shown and the
// landscape painted again there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'gb' });
await closeModals(p);

// a textile mill: click it
const mill = await p.evaluate(() => { const { game, scene } = window.__game; const i = game.world.industries.find(i => i.type === 'textilemill'); scene.centerOn((i.x + .5) * 32, (i.y + .5) * 32, 1.6); return { x: i.x, y: i.y, name: i.name }; });
await p.waitForTimeout(400);
const pt = await p.evaluate(([x, y]) => { const { scene } = window.__game, v = scene.viewport(); return { x: ((x + .5) * 32 - v.x) * scene.view.z, y: ((y + .5) * 32 - v.y) * scene.view.z }; }, [mill.x, mill.y]);
await p.mouse.click(pt.x, pt.y);
await p.waitForTimeout(400);
const panel = await p.textContent('#context');
assert.match(panel, new RegExp(mill.name), 'the mill in focus');
assert.match(panel, /Turns cotton and wool into textiles, which towns and cities buy/);
assert.match(panel, /Deliver 12 loads of cotton or wool/);

// Buy a Train offers Britain's wagons, not others'
await buildLine(p);
await closeModals(p);
await p.evaluate(() => { window.__game.game.speed = 0; });
await p.click('#tools [data-tool="train"]');
await p.waitForSelector('#modal .buy');
const chips = await p.$$eval('#modal .add-car', bs => bs.map(b => b.dataset.add));
assert.deepEqual(chips, ['passengers', 'mail', 'livestock', 'coal', 'steel', 'goods', 'wool', 'cotton', 'textiles', 'hops', 'beer', 'salt', 'chemicals', 'nitrate', 'fertiliser']);
await p.click('#modal [data-add="beer"]');
assert.equal(await p.locator('#modal .consist .car').count() >= 1, true);
await p.screenshot({ path: 'shots/chains-buy-gb.png' });
await p.click('#modal [data-close]');

// America, 1858: oil is struck when 1859 begins
await p.goto(PAGE);
await startGame(p, { map: 'us' });
await closeModals(p);
const before = await p.evaluate(() => {
  const { game, scene } = window.__game, w = game.world, well = w.industries.find(i => i.type === 'oilwell');
  scene.centerOn((well.x + .5) * 32, (well.y + .5) * 32, 1.6);
  game.date.year = 1858; game.date.month = 11;
  return { open: w.industryAt[well.y * w.w + well.x] === well.id, id: well.id };
});
assert.equal(before.open, false, 'no well in 1858');
await p.waitForTimeout(600);
const shot0 = await p.screenshot({ clip: { x: 300, y: 250, width: 360, height: 300 } });
await p.evaluate(() => window.__game.advance(window.__game.game, 40));
await p.waitForTimeout(1200);
const after = await p.evaluate(id => { const { game } = window.__game, w = game.world, well = w.industries[id]; return { open: w.industryAt[well.y * w.w + well.x] === well.id, year: game.date.year, news: game.news.map(n => n.headline) }; }, before.id);
assert.equal(after.year, 1859);
assert.ok(after.open, 'the well is open in 1859');
assert.ok(after.news.some(h => /Oil struck/.test(h)), 'with the news');
await closeModals(p);
await p.evaluate(id => { const { game, scene } = window.__game, well = game.world.industries[id]; scene.centerOn((well.x + .5) * 32, (well.y + .5) * 32, 1.6); }, before.id);
await p.waitForTimeout(600);
const shot1 = await p.screenshot({ clip: { x: 300, y: 250, width: 360, height: 300 } });
assert.notDeepEqual(shot1, shot0, 'the well drawn on the map');
await p.screenshot({ path: 'shots/chains-oil.png' });

assert.deepEqual(errors, []);
console.log('chains ok');
await b.close();
