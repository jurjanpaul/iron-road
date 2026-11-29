// Your first station can go anywhere, also when a rival has built stations before you (it used to be refused once
// any railroad had a station: "Stations must be built on your track").
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'gb' });
await closeModals(p);
// a year goes by without a station of ours, and a rival arrives
const town = await p.evaluate(() => {
  const { game: g, advance, scene } = window.__game;
  advance(g, 400);
  g.speed = 0;
  scene.redrawStations();
  const ok = c => !g.stations.some(s => Math.max(Math.abs(s.x - c.x), Math.abs(s.y - c.y)) < 6) && c.size >= 2;
  const c = g.world.cities.find(ok);
  return { x: c.x, y: c.y, name: c.name, rivals: g.stations.filter(s => s.owner !== 0).length };
});
await closeModals(p, { max: 200, wait: 10 });
assert.ok(town.rivals >= 1, 'a rival has a station');
// the panel says the first station can go anywhere
await p.click('#tools [data-tool="depot"]');
await p.waitForTimeout(200);
const pt = await p.evaluate(([x, y]) => { const { scene } = window.__game; scene.centerOn((x + 0.5) * 32, (y + 0.5) * 32, 1.2); const v = scene.viewport(); return { x: ((x + 0.5) * 32 - v.x) * scene.view.z, y: ((y + 0.5) * 32 - v.y) * scene.view.z }; }, [town.x, town.y]);
await p.waitForTimeout(300);
await p.mouse.move(pt.x, pt.y);
await p.mouse.move(pt.x + 1, pt.y);
await p.waitForFunction(() => document.querySelector('#context')?.textContent.includes('New Station'), null, { timeout: 5000 });
const panel = await p.textContent('#context');
assert.match(panel, /Your first one can go anywhere/);
assert.doesNotMatch(panel, /must be built on your track/i);
await p.mouse.click(pt.x, pt.y);
await p.waitForTimeout(400);
const mine = await p.evaluate(() => window.__game.game.stations.filter(s => s.owner === 0).map(s => s.name));
assert.equal(mine.length, 1, `our first station built in ${town.name}`);
assert.deepEqual(errors, []);
console.log('first-station ok');
await b.close();
