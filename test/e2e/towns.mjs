// Towns are drawn from a small set of town-square pictures, one placed on each square a town covers (streets as lines
// between them), on top of a landscape that never changes; so the landscape's pictures need no copy in memory once
// they are on the GPU, and are painted again if the GPU loses them. Growing towns get more squares; the minimap
// shows towns too.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors, closeModals } from '../browser.mjs';

const b = await launch();
const p = await b.newPage({ viewport: { width: 900, height: 600 } });
const errors = collectErrors(p);
await p.goto(PAGE);
await startGame(p, { map: 'gb', vary: 'towns' });
await closeModals(p);

// the average colour of a patch of the screen (via a screenshot, read in the page)
const pixel = async (x, y, size = 60) => {
  const png = await p.screenshot({ clip: { x, y, width: size, height: size } });
  return p.evaluate(async ([b64, size]) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const c = new OffscreenCanvas(size, size), ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, size, size).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) { sum[0] += d[i]; sum[1] += d[i + 1]; sum[2] += d[i + 2]; }
    return sum.map(v => Math.round(v / (d.length / 4)));
  }, [png.toString('base64'), size]);
};
const centre = async (name, z = 2) => p.evaluate(([n, z]) => { const { game, scene } = window.__game; const c = game.world.cities.find(c => c.name === n); scene.centerOn((c.x + 0.5) * 32, (c.y + 0.5) * 32, z); return c.id; }, [name, z]);

// every town square has its picture, and few pictures make all towns
const towns = await p.evaluate(() => {
  const { game, scene } = window.__game;
  return { squares: game.world.cities.reduce((n, c) => n + c.tiles.length, 0), ...scene.townStats() };
});
assert.equal(towns.houses, towns.squares, `a picture for each town square (${towns.squares})`);
assert.ok(towns.designs <= 64, `from a small set of designs (${towns.designs})`);
assert.ok(towns.atlasMB < 4, `the set of designs is small in memory (${towns.atlasMB.toFixed(1)} MB)`);

// the landscape: no copy in memory once on the GPU
await p.waitForTimeout(500);
const copies = await p.evaluate(() => window.__game.terrain.chunks.filter(c => c.canvas).length);
assert.equal(copies, 0, 'no landscape pictures kept in memory');
// …and it is still on screen: open country north of London is green, not the background colour
const london = await centre('London');
const land = await pixel(400, 230); // (below the top bar, which sits under the logo in a window this narrow)
assert.ok(land[1] > 90 && land[1] > land[2], `land drawn: ${land}`);

// a town grows: a new square, with its picture and a street to it
const grown = await p.evaluate(id => {
  const { game, scene } = window.__game;
  const city = game.world.cities[id];
  const [x, y] = city.tiles.find(([x, y]) => game.world.cityAt[y * game.world.w + x + 1] < 0 && game.world.terrain[y * game.world.w + x + 1] !== 0);
  city.tiles.push([x + 1, y]); game.world.cityAt[y * game.world.w + x + 1] = id;
  const before = scene.townStats(id);
  scene.growCity(id, [[x + 1, y]]);
  return { before, after: scene.townStats(id) };
}, london);
assert.equal(grown.after.houses, grown.before.houses + 1, 'one more square of houses');
assert.ok(grown.after.streets > grown.before.streets, 'and a street to it');

// the minimap shows towns: London's spot is town-coloured, not green
const mini = await p.evaluate(() => {
  const { game, terrain } = window.__game;
  const c = game.world.cities.find(c => c.name === 'London');
  const k = terrain.mini.width / game.world.w;
  const d = terrain.mini.getContext('2d').getImageData(Math.floor((c.x + 0.5) * k), Math.floor((c.y + 0.5) * k), 1, 1).data;
  return [d[0], d[1], d[2]];
});
assert.ok(mini[0] > mini[1], `a town on the minimap: ${mini}`);

// the GPU loses everything (as a phone may when the browser is in the background): painted again
const before = await pixel(400, 230);
await p.evaluate(() => { const ext = window.__game.scene.app.renderer.gl.getExtension('WEBGL_lose_context'); window.__lose = ext; ext.loseContext(); });
await p.waitForTimeout(300);
await p.evaluate(() => window.__lose.restoreContext());
await p.waitForFunction(() => !window.__game.scene.landscapeBusy() && window.__game.terrain.chunks.every(c => !c.canvas), null, { timeout: 60000 });
await p.waitForTimeout(800);
assert.equal(await p.evaluate(() => window.__game.scene.landscapeRepaints()), 1, 'painted again');
const after = await pixel(400, 230);
assert.ok(Math.abs(after[1] - before[1]) < 12 && after[1] > 90, `the landscape back: ${before} → ${after}`);
const houses = await p.evaluate(() => window.__game.scene.townStats().houses);
assert.equal(houses, towns.houses + 1, 'towns still there');
await p.screenshot({ path: 'shots/towns-restored.png' });

assert.deepEqual(errors, []);
await b.close();
console.log('towns ok');
