// Each map's own cargo (December 2026): a mill's panel says what it takes and makes; Buy a Train offers the map's
// wagons; oil struck in Pennsylvania in 1859 comes onto the map then, with the news, its badge shown and the
// landscape painted again there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, tileOnScreen } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'gb' });
await closeModals(p);

// a textile mill: click it
const mill = await p.evaluate(() => { const { game, scene } = window.__game; const i = game.world.industries.find(i => i.type === 'textilemill'); scene.centerOn((i.x + .5) * 32, (i.y + .5) * 32, 1.6); return { x: i.x, y: i.y, name: i.name }; });
await p.waitForTimeout(400);
const pt = await tileOnScreen(p, mill);
await p.mouse.click(pt.x, pt.y);
await p.waitForTimeout(400);
const panel = await p.textContent('#context');
assert.match(await p.textContent('#focus-name'), new RegExp(mill.name), 'the mill in focus');
assert.match(panel, /Turns cotton and wool into textiles, which towns and cities buy/);
assert.match(panel, /Deliver 12 loads of cotton or wool/);

// Buy a Train offers Britain's wagons, not others'
await buildLine(p);
await closeModals(p);
await p.evaluate(() => { window.__game.game.speed = 0; });
await p.click('#tools [data-tool="train"]');
await p.waitForSelector('#modal .buy');
// no route yet: nothing marked; then a route of the line's two stations
assert.equal(await p.locator('#modal .wagon-types li.fits').count(), 0, 'no route, no suggestions');
for (const id of await p.$$eval('#modal .stops [data-stop]', bs => bs.map(b => b.dataset.stop))) await p.click(`#modal .stops [data-stop="${id}"]`);
// every kind of wagon Britain has, A to Z, each with − and +; those that suit the route marked, with where they go
const kinds = await p.$$eval('#modal .wagon-types li', lis => lis.map(li => ({ add: li.querySelector('[data-add]').dataset.add, name: li.querySelector('.what b').textContent, fits: li.classList.contains('fits'), why: li.querySelector('.what small')?.textContent ?? '' })));
assert.deepEqual(kinds.map(k => k.add).sort(), ['beer', 'chemicals', 'coal', 'cotton', 'fertiliser', 'goods', 'hops', 'livestock', 'mail', 'nitrate', 'passengers', 'salt', 'steel', 'textiles', 'wool']);
assert.deepEqual(kinds.map(k => k.name), kinds.map(k => k.name).slice().sort((a, b) => a.localeCompare(b)), 'A to Z');
for (const k of ['mail', 'passengers']) assert.deepEqual(kinds.find(x => x.add === k), { ...kinds.find(x => x.add === k), fits: true, why: 'every stop' }, k);
assert.ok(kinds.filter(k => !k.fits).every(k => /route/.test(k.why)), 'the others say why not');
const count = k => p.locator(`#modal .wagon-types [data-add="${k}"]`).locator('xpath=..').locator('b').textContent();
const wagons = () => p.locator('#modal .consist-pic .wagon').count();
const had = await wagons();
await p.click('#modal [data-add="beer"]');
await p.click('#modal [data-add="beer"]');
assert.equal(await count('beer'), '2');
assert.equal(await wagons(), had + 2, 'drawn in the train');
await p.click('#modal [data-less="beer"]');
assert.equal(await count('beer'), '1', '− takes one off');
// one × per kind, over its last-added wagon (the leftmost of its kind); the train on one line, however many wagons
const kindsIn = await p.$$eval('#modal .consist-pic .wagon', ws => ws.map(w => w.dataset.kind));
assert.deepEqual(await p.$$eval('#modal .consist-pic .wagon-x', xs => xs.map(x => x.dataset.less)), [...new Set(kindsIn)], 'one × per kind');
await p.click('#modal .consist-pic .wagon:first-child .wagon-x'); // (beer, the last added: on the left)
assert.equal(await count('beer'), '0', '× takes one of its kind off');
assert.equal(await wagons(), had);
while (await wagons() < 8) await p.click('#modal [data-add="passengers"]');
const tops = await p.$$eval('#modal .consist-pic > *', es => es.map(e => Math.round(e.getBoundingClientRect().bottom)));
assert.equal(new Set(tops).size, 1, `eight wagons and the engine on one line (${tops})`);
const sizes = await p.$$eval('#modal .consist-pic .wagon-x', xs => xs.map(x => Math.round(x.getBoundingClientRect().width)));
assert.ok(sizes.every(s => s >= 22), `× not shrunk (${sizes})`);
while (await wagons() > had) await p.click('#modal [data-less="passengers"]');
await p.click('#modal [data-add="beer"]');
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
