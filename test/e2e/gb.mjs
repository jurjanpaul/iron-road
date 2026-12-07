// Great Britain in the browser: choosing the map gives the British game, in pounds, with British engines.
// (Building and running a line is the same on both maps; test/e2e/main.mjs does that through the UI.)
import assert from 'node:assert/strict';
import { PAGE, launch, ready, collectErrors } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = collectErrors(page, { console: true });
await page.goto(PAGE);
await page.waitForSelector('.intro', { timeout: 90000 });
await page.click('[data-map="gb"]');
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/gb-01-intro.png' });
await page.click('text=Begin');
await ready(page);
await page.click('#speed [data-speed="0"]');
assert.equal(await page.evaluate(() => window.__game.game.world.region), 'gb');
assert.match(await page.textContent('#cash'), /^£1,000,000$/);
// a track preview's cost tag, in pounds too
const tag = await page.evaluate(() => {
  const { game, scene, api: m } = window.__game;
  const [a, b] = game.world.cities;
  const path = m.findBuildPath(game.world, a, b);
  scene.setPreview({ path, cost: path.cost, affordable: true });
  const texts = [];
  (function walk(o) { if (typeof o.text === 'string') texts.push(o.text); for (const c of o.children ?? []) walk(c); })(scene.app.stage);
  scene.setPreview(null);
  return texts.find(t => /\d,\d{3}/.test(t));
});
assert.match(tag, /^£\d/, `the cost tag in pounds: ${tag}`);

// Manchester – Liverpool, as in 1830, laid directly: only the dialog is under test here
await page.evaluate(() => {
  const { game, scene, api: m } = window.__game;
  const [liv, man] = ['Liverpool', 'Manchester'].map(n => game.world.cities.find(c => c.name === n));
  m.placeStation(game, liv.x, liv.y);
  m.layTrack(game, m.findBuildPath(game.world, liv, man));
  m.placeStation(game, man.x, man.y);
  scene.redrawTrack(); scene.redrawStations();
  scene.centerOn(((liv.x + man.x) / 2 + 0.5) * 32, ((liv.y + man.y) / 2 + 0.5) * 32, 1.1);
});
await page.waitForTimeout(400);
await page.screenshot({ path: 'shots/gb-02-line.png' });

await page.keyboard.press('b');
await page.waitForSelector('.buy');
assert.match(await page.textContent('.buy .engine-pick'), /Locomotion No. 1/, 'British engines: in 1828, the Locomotion');
assert.match(await page.textContent('.buy footer'), /Price £/, 'priced in pounds');
await page.screenshot({ path: 'shots/gb-03-buy.png' });

console.log('gb ok');
assert.deepEqual(errors, []);
await browser.close();
