// The Netherlands, 1839: offered on the title screen; it starts in 1839 in guilders, the Zuiderzee open sea; a
// line runs and earns. Screenshots of Holland, Zeeland and the Ruhr, to look at.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, buildLine, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await p.waitForSelector('.intro');
assert.match(await p.textContent('.maps'), /The Netherlands, 1839/, 'on the title screen');
await startGame(p, { map: 'nl' });
await closeModals(p);

const at = await p.evaluate(() => { const { game } = window.__game; return { year: game.date.year, map: game.world.region, w: game.world.w, h: game.world.h }; });
assert.deepEqual([at.year, at.map, at.w, at.h], [1839, 'nl', 135, 158], 'just the Netherlands');
assert.match(await p.textContent('#cash'), /ƒ/, 'in guilders');

// the pixel colour at a place, after centring the map on it
const look = async (lat, lon, zoom, name) => {
  const pt = await p.evaluate(([lat, lon, zoom]) => {
    const { game, scene } = window.__game, b = { west: 3.32, north: 53.58 }, kmLon = 111.32 * Math.cos(52.1 * Math.PI / 180);
    const x = ((lon - b.west) * kmLon) / 2, y = ((b.north - lat) * 111.2) / 2;
    scene.centerOn(x * 32, y * 32, zoom);
    const v = scene.viewport();
    return { x: (x * 32 - v.x) * scene.view.z, y: (y * 32 - v.y) * scene.view.z, terrain: game.world.terrain[Math.floor(y) * game.world.w + Math.floor(x)] };
  }, [lat, lon, zoom]);
  await p.waitForTimeout(900);
  await p.screenshot({ path: `shots/netherlands-${name}.png` });
  const png = await p.screenshot({ clip: { x: pt.x - 3, y: pt.y - 3, width: 6, height: 6 } });
  const rgb = await p.evaluate(async b64 => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(6, 6), ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, 6, 6).data, s = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { s[0] += d[i]; s[1] += d[i + 1]; s[2] += d[i + 2]; }
    return s.map(v => v / 36);
  }, png.toString('base64'));
  return { ...pt, rgb };
};
const water = ([r, g, bl]) => bl > r + 20 && bl > g;
const flevo = await look(52.45, 5.45, 0.6, 'zuiderzee');
assert.ok(water(flevo.rgb), `Flevoland: the Zuiderzee (${flevo.rgb.map(Math.round)})`);
const meer = await look(52.29, 4.68, 1.2, 'haarlemmermeer');
assert.ok(water(meer.rgb), `the Haarlemmermeer (${meer.rgb.map(Math.round)})`);
await look(51.6, 3.95, 0.7, 'zeeland');
await look(51.45, 7.1, 0.7, 'ruhr');

// a line, and a year of it
await buildLine(p, { ranges: [[8, 14]] });
await p.evaluate(() => window.__game.advance(window.__game.game, 360));
const revenue = await p.evaluate(() => window.__game.game.ledger.revenue + window.__game.game.reports.reduce((n, r) => n + r.revenue, 0));
assert.ok(revenue > 0, 'it earns');
assert.deepEqual(errors, []);
await b.close();
console.log('netherlands ok');
