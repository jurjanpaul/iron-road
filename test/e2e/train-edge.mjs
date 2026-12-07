// A train is drawn while any part of it is in view: an engine running off the edge of the screen leaves its wagons
// in view; a train wholly out of view is not drawn (that saves the work).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, clickPast } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 900, height: 700 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { pause: false });
const line = await buildLine(p, { ranges: [[7, 10], [10, 16]], cars: ['mail', 'passengers', 'passengers', 'passengers', 'mail', 'passengers'], zoom: 2.2 });
await clickPast(p, '#speed [data-speed="1"]'); // (news may come over the speed buttons: answered first)
// under way, every vehicle out of the station
await p.waitForFunction(id => { const { game, scene } = window.__game; const t = game.trains.find(t => t.id === id); const vs = scene.vehicles(id); return t.state === 'moving' && vs.length && vs.every(v => v.visible); }, line.train, { timeout: 60000 });
await clickPast(p, '#speed [data-speed="0"]');

// the camera moved along the train's heading until its engine is just out of view (beyond the margin)
const placed = await p.evaluate(id => {
  const { scene } = window.__game;
  const head = scene.trainHead(id), vs = scene.vehicles(id), tail = vs.at(-1);
  const u = [Math.cos(head.a), Math.sin(head.a)];
  const z = 2.2, margin = 80 / z + 6;
  const outside = (c, pt) => { const v = { w: scene.app.screen.width / z, h: scene.app.screen.height / z }; return Math.abs(pt.x - c.x) > v.w / 2 + margin || Math.abs(pt.y - c.y) > v.h / 2 + margin; };
  let c = { x: head.x, y: head.y };
  for (let t = 0; t < 2000 && !outside(c, head); t += 2) c = { x: head.x - u[0] * t, y: head.y - u[1] * t };
  scene.centerOn(c.x, c.y, z);
  const v = scene.viewport(), inView = pt => pt.x > v.x && pt.x < v.x + v.w && pt.y > v.y && pt.y < v.y + v.h;
  return { tailInView: inView(tail) };
}, line.train);
assert.ok(placed.tailInView, 'the last wagon is in view (the test is set up right)');
await p.waitForTimeout(300);
const shown = await p.evaluate(id => {
  const { scene } = window.__game;
  const v = scene.viewport(), inView = pt => pt.x > v.x && pt.x < v.x + v.w && pt.y > v.y && pt.y < v.y + v.h;
  return scene.vehicles(id).filter(inView).map(x => x.visible);
}, line.train);
assert.ok(shown.length >= 2, `wagons in view (${shown.length})`);
assert.ok(shown.every(Boolean), `the wagons in view are drawn: ${shown}`);
await p.screenshot({ path: 'shots/train-edge.png' });

// wholly out of view: not drawn
await p.evaluate(id => { const { scene } = window.__game; const h = scene.trainHead(id); scene.centerOn(h.x + 3000, h.y + 3000, 2.2); }, line.train);
await p.waitForTimeout(300);
assert.ok(await p.evaluate(id => window.__game.scene.vehicles(id).every(v => !v.visible), line.train), 'a train out of view is not drawn');

assert.deepEqual(errors, []);
await b.close();
console.log('train-edge ok');
