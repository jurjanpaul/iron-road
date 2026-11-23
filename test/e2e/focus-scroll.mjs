// Bringing something into focus (a train in the list, a place named in the panel, a click on the map)
// scrolls the panel back to the top, where the focused item's details begin.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals, buildLine, pickTrain } from '../browser.mjs';

const browser = await launch();
const p = await browser.newPage({ viewport: { width: 1280, height: 520 } });
const errors = collectErrors(p, { console: true });
await p.goto(PAGE);
await startGame(p);
const line = await buildLine(p, { zoom: 1.3 });
await p.evaluate(id => { const { game, api } = window.__game; for (let k = 0; k < 9; k++) api.buyTrain(game, api.availableLocos(game)[0].id, ['mail'], k % 2 ? [1, 0] : [0, 1]); }, line.train);
await closeModals(p);
const scrolled = () => p.evaluate(() => document.querySelector('#side .scroll').scrollTop);
const toBottom = async () => {
  await p.evaluate(() => { const s = document.querySelector('#side .scroll'); s.scrollTop = s.scrollHeight; });
  await p.waitForTimeout(100);
  assert.ok(await scrolled() > 50, 'the panel is scrolled down (the case being tested)');
};

// (a station, whose details are long enough to scroll)
const pos = await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations[0]; scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 1.3); return null; });
await p.waitForTimeout(150);
const at0 = await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations[0]; const v = scene.viewport(); const r = scene.app.canvas.getBoundingClientRect(); return { x: r.left + ((s.x + 0.5) * 32 - v.x) * scene.view.z, y: r.top + ((s.y + 0.5) * 32 - v.y) * scene.view.z }; });
await p.mouse.click(at0.x, at0.y);
assert.ok(pos === null);

// 1. a train from the Trains pop-up
await toBottom();
await pickTrain(p, await p.evaluate(() => window.__game.game.trains.at(-1).id));
await p.waitForTimeout(150);
assert.equal(await scrolled(), 0, 'a train from the list: back at the top');
assert.match(await p.textContent('#context'), /No\. \d/);

// 2. a place named in the panel (the train's route)
await p.locator('#context [data-place]').first().click();
await p.waitForTimeout(150);
await toBottom();
await p.locator('#context [data-place]').last().click();
await p.waitForTimeout(150);
assert.equal(await scrolled(), 0, 'a place link: back at the top');

// 3. a station on the map
await toBottom();
const s0 = await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations[1]; const v = scene.viewport(); const r = scene.app.canvas.getBoundingClientRect(); scene.centerOn((s.x + 0.5) * 32, (s.y + 0.5) * 32, 1.3); return null; });
await p.waitForTimeout(150);
const pt = await p.evaluate(() => { const { game, scene } = window.__game; const s = game.stations[1]; const v = scene.viewport(); const r = scene.app.canvas.getBoundingClientRect(); return { x: r.left + ((s.x + 0.5) * 32 - v.x) * scene.view.z, y: r.top + ((s.y + 0.5) * 32 - v.y) * scene.view.z }; });
await p.mouse.click(pt.x, pt.y);
await p.waitForTimeout(150);
assert.equal(await scrolled(), 0, 'a station on the map: back at the top');
assert.ok(s0 === null);

assert.deepEqual(errors, []);
await browser.close();
console.log('focus scroll ok');
