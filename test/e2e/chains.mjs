// Each map's own cargo (December 2026): a mill's panel says what it takes and makes; Buy a Train offers the map's
// wagons; oil struck in Pennsylvania in 1859 comes onto the map then, with the news, its badge shown and the
// landscape painted again there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, tileOnScreen, setRoute, addWagon, planOnPage } from '../browser.mjs';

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
// a route of the line's two stations; the wagon picker of its first stop
await setRoute(p, [0, 1]);
await p.click('#modal [data-pick-wagon="0"]');
// every kind of wagon Britain has, in one list, A to Z; those that suit this stop's wagons marked, saying where they go
// (here mail and passengers, both ways: the second stop keeps the same wagons); the others plain
const kinds = await p.$$eval('#modal .wagons-pop [data-wagon-choice]', bs => bs.map(b => ({ add: b.dataset.wagonChoice, name: b.querySelector('.name').textContent.trim(), fits: b.closest('li').classList.contains('fits'), why: b.querySelector('small')?.textContent ?? '' })));
assert.deepEqual(kinds.map(k => k.add).sort(), ['beer', 'chemicals', 'coal', 'cotton', 'fertiliser', 'goods', 'hops', 'livestock', 'mail', 'nitrate', 'passengers', 'salt', 'steel', 'textiles', 'wool']);
assert.deepEqual(kinds.map(k => k.name), kinds.map(k => k.name).slice().sort((a, b) => a.localeCompare(b)), 'one list, A to Z');
assert.equal(await p.locator('#modal .wagons-pop .group').count(), 0, 'no groups');
const names = await p.evaluate(() => window.__game.game.stations.slice(0, 2).map(s => s.name));
for (const k of ['mail', 'passengers']) assert.deepEqual(kinds.find(x => x.add === k), { ...kinds.find(x => x.add === k), fits: true, why: `${names[0]} → ${names[1]}, ${names[1]} → ${names[0]}` }, k);
assert.ok(kinds.filter(k => !k.fits).every(k => k.why === ''), 'the others plain');
await p.click('#modal [data-pick-close]'); // (closed)
const wagons = () => p.locator('#modal .plan-stop:first-child .w').count();
const set = async () => (await planOnPage(p))[0].wagons;
const had = await wagons();
await addWagon(p, 0, 'beer');
await addWagon(p, 0, 'beer');
assert.equal((await set()).filter(c => c === 'beer').length, 2);
assert.equal(await wagons(), had + 2, 'drawn in the train');
// a × under each wagon; the leftmost is the last added
assert.equal(await p.locator('#modal .plan-stop:first-child .wagon-x').count(), had + 2, 'a × under each wagon');
await p.click('#modal .plan-stop:first-child .w:first-child .wagon-x');
assert.equal((await set()).filter(c => c === 'beer').length, 1, '× takes that wagon off');
await p.click('#modal .plan-stop:first-child .w:first-child .wagon-x');
assert.equal(await wagons(), had);
// the train on one line, however many wagons; the × not shrunk
while (await wagons() < 8) await addWagon(p, 0, 'passengers');
const tops = await p.$$eval('#modal .plan-stop:first-child .train > *', es => es.map(e => Math.round(e.getBoundingClientRect().bottom)));
assert.equal(new Set(tops).size, 1, `eight wagons and the engine on one line (${tops})`);
const sizes = await p.$$eval('#modal .plan-stop:first-child .wagon-x', xs => xs.map(x => Math.round(x.getBoundingClientRect().width)));
assert.ok(sizes.every(s => s >= 22), `× not shrunk (${sizes})`);
await p.click('#modal [data-pick-wagon="0"]');
assert.ok(await p.locator('#modal [data-wagon-choice="beer"]').isDisabled(), 'no ninth wagon');
await p.click('#modal [data-pick-close]');
while (await wagons() > had) await p.click('#modal .plan-stop:first-child .w:first-child .wagon-x');
await addWagon(p, 0, 'beer');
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
