// Towns close together, on the map of the Netherlands: no two names run through each other, however far out. The larger
// town keeps its name (or the main one, of two as large); the other's comes back closer by, or when it is in focus. Names
// that only touch (Haarlem's and Amsterdam's) both stay.
import assert from 'node:assert/strict';
import { PAGE, launch, startGame, collectErrors } from '../browser.mjs';

const browser = await launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } });
const errors = collectErrors(page);
await page.goto(PAGE);
await startGame(page, { map: 'nl' });

// the names shown at a zoom, and which of them run through each other (their letters, a little trimmed)
const namesAt = async zoom => {
  await page.evaluate(zoom => { const at = window.__game.game.world.cities.find(town => town.name === 'Rotterdam'); window.__game.scene.centerOn(at.x * 32, at.y * 32, zoom); }, zoom);
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const { scene, game } = window.__game, towns = new Set(game.world.cities.map(town => town.name)), shown = [];
    const walk = node => { if (!node.visible) return; if (towns.has(node.text) && node.style.fontWeight === '700') shown.push(node); node.children?.forEach(walk); };
    walk(scene.app.stage);
    const boxes = shown.map(({ text, position, width, scale, style }) => { const size = style.fontSize * scale.x; return { text, left: position.x - width / 2 + size * 0.4, right: position.x + width / 2 - size * 0.4, top: position.y - size * 0.8, bottom: position.y }; });
    const through = boxes.flatMap((a, i) => boxes.slice(i + 1).filter(b => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom).map(b => `${a.text} through ${b.text}`));
    return { names: boxes.map(box => box.text), through };
  });
};

const towns = await page.evaluate(() => window.__game.game.world.cities.length);
const closeBy = async when => { const { names, through } = await namesAt(2); assert.equal(names.length, towns, `from close by, every name (${when})`); assert.deepEqual(through, []); };
await closeBy('at the start');

// Rotterdam's neighbours, grown as large as it is
await page.evaluate(() => {
  const { game, scene } = window.__game;
  for (const name of ['Rotterdam', 'Vlaardingen', 'Schiedam']) { const town = game.world.cities.find(town => town.name === name); town.size = 3; scene.growCity(town.id, []); }
});
for (const zoom of [0.2, 0.36, 0.6]) {
  const { names, through } = await namesAt(zoom);
  assert.deepEqual(through, [], `at zoom ${zoom}`);
  assert.ok(['Rotterdam', 'Amsterdam', 'Haarlem'].every(name => names.includes(name)) && !names.includes('Vlaardingen'), `at zoom ${zoom}: ${names.length} names`);
}
await closeBy('its neighbours grown');

// in focus, a town has its name, and has the room
await namesAt(0.36);
await page.evaluate(() => { const { game, scene } = window.__game, town = game.world.cities.find(town => town.name === 'Vlaardingen'); scene.setFocus({ kind: 'tile', x: town.x, y: town.y }); });
const inFocus = await namesAt(0.36);
assert.ok(inFocus.names.includes('Vlaardingen'), 'the name of the town in focus');
assert.deepEqual(inFocus.through, []);

assert.deepEqual(errors, []);
await browser.close();
console.log('town-names ok');
