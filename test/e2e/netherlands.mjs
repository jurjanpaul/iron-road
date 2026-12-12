// The Netherlands, 1839: offered on the title screen; it starts in 1839 in guilders, the Zuiderzee open sea; a
// line runs and earns. Screenshots of Holland, Zeeland and the Ruhr, to look at.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await page.waitForSelector('.intro');
assert.match(await page.textContent('.maps'), /The Netherlands, 1839/, 'on the title screen');
await startGame(page, { map: 'nl' });
await closeModals(page);

const at = await page.evaluate(() => { const { game } = window.__game; return { year: game.date.year, map: game.world.region, w: game.world.w, h: game.world.h }; });
assert.deepEqual([at.year, at.map, at.w, at.h], [1839, 'nl', 135, 158], 'just the Netherlands');
assert.match(await page.textContent('#cash'), /ƒ/, 'in guilders');

// the pixel colour at a place, after centring the map on it
const look = async (lat, lon, zoom, name) => {
  const pt = await page.evaluate(([lat, lon, zoom]) => {
    const { game, scene } = window.__game, bounds = { west: 3.32, north: 53.58 }, kmLon = 111.32 * Math.cos(52.1 * Math.PI / 180);
    const x = ((lon - bounds.west) * kmLon) / 2, y = ((bounds.north - lat) * 111.2) / 2;
    scene.centerOn(x * 32, y * 32, zoom);
    const view = scene.viewport();
    return { x: (x * 32 - view.x) * scene.view.z, y: (y * 32 - view.y) * scene.view.z, terrain: game.world.terrain[Math.floor(y) * game.world.w + Math.floor(x)] };
  }, [lat, lon, zoom]);
  await page.waitForTimeout(900);
  await page.screenshot({ path: `shots/netherlands-${name}.png` });
  const png = await page.screenshot({ clip: { x: pt.x - 3, y: pt.y - 3, width: 6, height: 6 } });
  const rgb = await page.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const canvas = new OffscreenCanvas(6, 6), ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, 6, 6).data, sum = [0, 0, 0];
    for (let i = 0; i < data.length; i += 4) { sum[0] += data[i]; sum[1] += data[i + 1]; sum[2] += data[i + 2]; }
    return sum.map(value => value / 36);
  }, png.toString('base64'));
  return { ...pt, rgb };
};
const water = ([red, green, blue]) => blue > red + 20 && blue > green;
const flevo = await look(52.45, 5.45, 0.6, 'zuiderzee');
assert.ok(water(flevo.rgb), `Flevoland: the Zuiderzee (${flevo.rgb.map(Math.round)})`);
const meer = await look(52.29, 4.68, 1.2, 'haarlemmermeer');
assert.ok(water(meer.rgb), `the Haarlemmermeer (${meer.rgb.map(Math.round)})`);
await look(51.6, 3.95, 0.7, 'zeeland');
await look(51.45, 7.1, 0.7, 'ruhr');

// a line, and a year of it
await buildLine(page, { ranges: [[8, 14]] });
await page.evaluate(() => window.__game.advance(window.__game.game, 360));
const revenue = await page.evaluate(() => window.__game.game.ledger.revenue + window.__game.game.reports.reduce((sum, report) => sum + report.revenue, 0));
assert.ok(revenue > 0, 'it earns');
assert.deepEqual(errors, []);
await browser.close();
console.log('netherlands ok');
