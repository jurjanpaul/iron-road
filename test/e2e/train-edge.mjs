// A train is drawn while any part of it is in view: an engine running off the edge of the screen leaves its wagons
// in view; a train wholly out of view is not drawn (that saves the work).
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, clickPast } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { pause: false });
const line = await buildLine(page, { ranges: [[7, 10], [10, 16]], cars: ['mail', 'passengers', 'passengers', 'passengers', 'mail', 'passengers'], zoom: 2.2 });
await clickPast(page, '#speed [data-speed="1"]'); // (news may come over the speed buttons: answered first)
// under way, every vehicle out of the station
await page.waitForFunction(id => { const { game, scene } = window.__game; const train = game.trains.find(candidate => candidate.id === id); const vs = scene.vehicles(id); return train.state === 'moving' && vs.length && vs.every(vehicle => vehicle.visible); }, line.train, { timeout: 60000 });
await clickPast(page, '#speed [data-speed="0"]');

// the camera moved along the train's heading until its engine is just out of view (beyond the margin)
const placed = await page.evaluate(id => {
  const { scene } = window.__game;
  const head = scene.trainHead(id), vs = scene.vehicles(id), tail = vs.at(-1);
  const direction = [Math.cos(head.a), Math.sin(head.a)];
  const z = 2.2, margin = 80 / z + 6;
  const outside = (centre, pt) => { const screen = { w: scene.app.screen.width / z, h: scene.app.screen.height / z }; return Math.abs(pt.x - centre.x) > screen.w / 2 + margin || Math.abs(pt.y - centre.y) > screen.h / 2 + margin; };
  let centre = { x: head.x, y: head.y };
  for (let distance = 0; distance < 2000 && !outside(centre, head); distance += 2) centre = { x: head.x - direction[0] * distance, y: head.y - direction[1] * distance };
  scene.centerOn(centre.x, centre.y, z);
  const view = scene.viewport(), inView = pt => pt.x > view.x && pt.x < view.x + view.w && pt.y > view.y && pt.y < view.y + view.h;
  return { tailInView: inView(tail) };
}, line.train);
assert.ok(placed.tailInView, 'the last wagon is in view (the test is set up right)');
await page.waitForTimeout(300);
const shown = await page.evaluate(id => {
  const { scene } = window.__game;
  const view = scene.viewport(), inView = pt => pt.x > view.x && pt.x < view.x + view.w && pt.y > view.y && pt.y < view.y + view.h;
  return scene.vehicles(id).filter(inView).map(vehicle => vehicle.visible);
}, line.train);
assert.ok(shown.length >= 2, `wagons in view (${shown.length})`);
assert.ok(shown.every(Boolean), `the wagons in view are drawn: ${shown}`);
await page.screenshot({ path: 'shots/train-edge.png' });

// wholly out of view: not drawn
await page.evaluate(id => { const { scene } = window.__game; const head = scene.trainHead(id); scene.centerOn(head.x + 3000, head.y + 3000, 2.2); }, line.train);
await page.waitForTimeout(300);
assert.ok(await page.evaluate(id => window.__game.scene.vehicles(id).every(vehicle => !vehicle.visible), line.train), 'a train out of view is not drawn');

assert.deepEqual(errors, []);
await browser.close();
console.log('train-edge ok');
