// Town names are drawn over the industries' badges and names, not under them: a farm's badge on a town's name hid it.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p);

const order = await p.evaluate(() => {
  const { scene, game } = window.__game;
  const find = (c, label) => c.label === label ? c : c.children?.map(k => find(k, label)).find(Boolean);
  const labels = find(scene.app.stage, 'labels');
  const names = new Set(game.world.cities.map(c => c.name));
  const kids = labels.children;
  return {
    markers: kids.findIndex(k => k.label === 'industry markers'),
    towns: kids.map((k, i) => (names.has(k.text) ? i : -1)).filter(i => i >= 0),
    industries: game.world.industries.length,
    inMarkers: kids.find(k => k.label === 'industry markers')?.children.length,
  };
});
assert.ok(order.markers >= 0, 'the industries have a layer of their own');
assert.equal(order.inMarkers, order.industries, 'every industry in it');
assert.ok(order.towns.length > 0 && order.towns.every(i => i > order.markers), 'every town name over the industries');

assert.deepEqual(errors, []);
await b.close();
console.log('label-order ok');
