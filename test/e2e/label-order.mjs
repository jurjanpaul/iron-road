// Town names are drawn over the industries' badges and names, not under them: a farm's badge on a town's name hid it.
// And whatever is in focus (an industry, a town, a station) has its badge and name over all the others. An industry's
// name shows only while it is in focus (crowded towns stacked them unreadably); its panel says what kind it is.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, clickTile } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page);

const order = await page.evaluate(() => {
  const { scene, game } = window.__game;
  const find = (node, label) => node.label === label ? node : node.children?.map(child => find(child, label)).find(Boolean);
  const labels = find(scene.app.stage, 'labels');
  const names = new Set(game.world.cities.map(city => city.name));
  const kids = labels.children;
  return {
    markers: kids.findIndex(child => child.label === 'industry markers'),
    towns: kids.map((child, i) => (names.has(child.text) ? i : -1)).filter(i => i >= 0),
    industries: game.world.industries.length,
    inMarkers: kids.find(child => child.label === 'industry markers')?.children.length,
  };
});
assert.ok(order.markers >= 0, 'the industries have a layer of their own');
assert.equal(order.inMarkers, order.industries, 'every industry in it');
assert.ok(order.towns.length > 0 && order.towns.every(i => i > order.markers), 'every town name over the industries');

// in focus: on top of every other label, and back in its place when something else is
const top = () => page.evaluate(() => {
  const { scene } = window.__game;
  const find = (node, label) => node.label === label ? node : node.children?.map(child => find(child, label)).find(Boolean);
  const labels = find(scene.app.stage, 'labels');
  const last = labels.children.at(-1);
  const shown = last.label === 'in focus' ? last.children.map(child => child.text ?? child.children?.find(node => node.text)?.text) : [];
  return { shown, markers: find(scene.app.stage, 'industry markers').children.length };
});
const { ind, town } = await page.evaluate(() => {
  const { game, scene } = window.__game;
  const ind = game.world.industries.find(industry => game.world.industryAt[industry.y * game.world.w + industry.x] === industry.id);
  scene.centerOn((ind.x + 0.5) * 32, (ind.y + 0.5) * 32, 1.5);
  const town = game.world.cities.slice().sort((a, b) => Math.hypot(a.x - ind.x, a.y - ind.y) - Math.hypot(b.x - ind.x, b.y - ind.y))[0];
  return { ind: { x: ind.x, y: ind.y, name: ind.name }, town: { x: town.x, y: town.y, name: town.name } };
});
await page.waitForTimeout(300);
const namesShown = () => page.evaluate(() => {
  const { scene } = window.__game;
  const find = (node, label) => node.label === label ? node : node.children?.map(child => find(child, label)).find(Boolean);
  const all = [...find(scene.app.stage, 'industry markers').children, ...find(scene.app.stage, 'in focus').children];
  return all.filter(label => label.children?.[1]?.visible).map(label => label.children[1].text);
});
assert.deepEqual(await namesShown(), [], 'no industry names while none is in focus');
await clickTile(page, ind);
assert.deepEqual(await namesShown(), [ind.name], 'the name of the one in focus');
const sub = await page.textContent('#context .sub');
assert.match(sub, /^(Mill · .+ → .+|Industry · .+)$/, `says what kind of industry: ${sub}`);
let now = await top();
assert.deepEqual(now.shown, [ind.name], 'the industry in focus is on top');
assert.equal(now.markers, order.industries - 1);
await page.evaluate(tile => window.__game.scene.centerOn((tile.x + 0.5) * 32, (tile.y + 0.5) * 32, 1.5), town);
await page.waitForTimeout(300);
await clickTile(page, town);
now = await top();
assert.deepEqual(now.shown, [town.name], 'then the town in focus');
assert.equal(now.markers, order.industries, 'the industry back with the others');
assert.deepEqual(await namesShown(), [], 'its name gone again');

assert.deepEqual(errors, []);
await browser.close();
console.log('label-order ok');
