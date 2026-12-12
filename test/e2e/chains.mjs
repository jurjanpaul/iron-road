// Each map's own cargo (December 2026): a mill's panel says what it takes and makes; Buy a Train offers the map's
// wagons; oil struck in Pennsylvania in 1859 comes onto the map then, with the news, its badge shown and the
// landscape painted again there.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals, tileOnScreen, setRoute, takeOff, addWagon, planOnPage } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { map: 'gb' });
await closeModals(page);

// a textile mill: click it
const mill = await page.evaluate(() => { const { game, scene } = window.__game; const mill = game.world.industries.find(candidate => candidate.type === 'textilemill'); scene.centerOn((mill.x + .5) * 32, (mill.y + .5) * 32, 1.6); return { x: mill.x, y: mill.y, name: mill.name }; });
await page.waitForTimeout(400);
const pt = await tileOnScreen(page, mill);
await page.mouse.click(pt.x, pt.y);
await page.waitForTimeout(400);
const panel = await page.textContent('#context');
assert.match(await page.textContent('#focus-name'), new RegExp(mill.name), 'the mill in focus');
assert.match(panel, /Turns cotton and wool into textiles, which towns and cities buy/);
assert.match(panel, /Deliver 12 loads of cotton or wool/);

// Buy a Train offers Britain's wagons, not others'
await buildLine(page);
await closeModals(page);
await page.evaluate(() => { window.__game.game.speed = 0; });
await page.click('#tools [data-tool="train"]');
await page.waitForSelector('#modal .buy');
// a route of the line's two stations; the wagon picker of its first stop
await setRoute(page, [0, 1]);
await page.click('#modal [data-pick-wagon="0"]');
// every kind of wagon Britain has, in one list, A to Z; those that suit this stop's wagons marked, saying where they go
// (here mail and passengers, loaded at the first station for the second); the others plain
const kinds = await page.$$eval('#modal .wagons-pop [data-wagon-choice]', bs => bs.map(button => ({ add: button.dataset.wagonChoice, name: button.querySelector('.name').textContent.trim(), fits: button.closest('li').classList.contains('fits'), why: button.querySelector('small')?.textContent ?? '' })));
assert.deepEqual(kinds.map(kind => kind.add).sort(), ['beer', 'chemicals', 'coal', 'cotton', 'fertiliser', 'goods', 'hops', 'livestock', 'mail', 'nitrate', 'passengers', 'salt', 'steel', 'textiles', 'wool']);
assert.deepEqual(kinds.map(kind => kind.name), kinds.map(kind => kind.name).slice().sort((a, b) => a.localeCompare(b)), 'one list, A to Z');
assert.equal(await page.locator('#modal .wagons-pop .group').count(), 0, 'no groups');
const names = await page.evaluate(() => window.__game.game.stations.slice(0, 2).map(station => station.name));
for (const cargo of ['mail', 'passengers']) assert.deepEqual(kinds.find(kind => kind.add === cargo), { ...kinds.find(kind => kind.add === cargo), fits: true, why: `${names[0]} → ${names[1]}` }, cargo);
assert.ok(kinds.filter(kind => !kind.fits).every(kind => kind.why === ''), 'the others plain');
await page.click('#modal [data-pick-close]'); // (closed)
const wagons = () => page.locator('#modal .plan-stop:first-child .w').count();
const set = async () => (await planOnPage(page))[0].wagons;
const had = await wagons();
await addWagon(page, 0, 'beer');
await addWagon(page, 0, 'beer');
assert.equal((await set()).filter(cargo => cargo === 'beer').length, 2);
assert.equal(await wagons(), had + 2, 'drawn in the train');
// a wagon tapped shows its name with a ×; the leftmost is the last added
await takeOff(page, 0);
assert.equal((await set()).filter(cargo => cargo === 'beer').length, 1, '× takes that wagon off');
await takeOff(page, 0);
assert.equal(await wagons(), had);
// the train on one line, however many wagons
while (await wagons() < 8) await addWagon(page, 0, 'passengers');
const tops = await page.$$eval('#modal .plan-stop:first-child .train > *', es => es.map(element => Math.round(element.getBoundingClientRect().bottom)));
assert.equal(new Set(tops).size, 1, `eight wagons and the engine on one line (${tops})`);
assert.equal(await page.locator('#modal [data-pick-wagon="0"]').count(), 0, 'no ninth wagon: no ghost wagon to add one');
while (await wagons() > had) await takeOff(page, 0);
await addWagon(page, 0, 'beer');
await page.screenshot({ path: 'shots/chains-buy-gb.png' });
await page.click('#modal [data-close]');

// America, 1858: oil is struck when 1859 begins
await page.goto(PAGE);
await startGame(page, { map: 'us' });
await closeModals(page);
const before = await page.evaluate(() => {
  const { game, scene } = window.__game, world = game.world, well = world.industries.find(industry => industry.type === 'oilwell');
  scene.centerOn((well.x + .5) * 32, (well.y + .5) * 32, 1.6);
  game.date.year = 1858; game.date.month = 11;
  return { open: world.industryAt[well.y * world.w + well.x] === well.id, id: well.id };
});
assert.equal(before.open, false, 'no well in 1858');
await page.waitForTimeout(600);
const shot0 = await page.screenshot({ clip: { x: 300, y: 250, width: 360, height: 300 } });
await page.evaluate(() => window.__game.advance(window.__game.game, 40));
await page.waitForTimeout(1200);
const after = await page.evaluate(id => { const { game } = window.__game, world = game.world, well = world.industries[id]; return { open: world.industryAt[well.y * world.w + well.x] === well.id, year: game.date.year, news: game.news.map(item => item.headline) }; }, before.id);
assert.equal(after.year, 1859);
assert.ok(after.open, 'the well is open in 1859');
assert.ok(after.news.some(line => /Oil struck/.test(line)), 'with the news');
await closeModals(page);
await page.evaluate(id => { const { game, scene } = window.__game, well = game.world.industries[id]; scene.centerOn((well.x + .5) * 32, (well.y + .5) * 32, 1.6); }, before.id);
await page.waitForTimeout(600);
const shot1 = await page.screenshot({ clip: { x: 300, y: 250, width: 360, height: 300 } });
assert.notDeepEqual(shot1, shot0, 'the well drawn on the map');
await page.screenshot({ path: 'shots/chains-oil.png' });

assert.deepEqual(errors, []);
console.log('chains ok');
await browser.close();
