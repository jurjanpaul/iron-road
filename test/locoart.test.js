import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCOS, LOCOS_GB, LOCOS_EU } from '../src/game.js';
import { locoArt, LOCO_LOOKS } from '../src/render/locoart.js';

const all = [...LOCOS, ...LOCOS_GB, ...LOCOS_EU];
const count = (svg, cls) => (svg.match(new RegExp(`class="wheel ${cls}"`, 'g')) ?? []).length;
const radii = (svg, cls) => [...svg.matchAll(new RegExp(`class="wheel ${cls}" cx="[\\d.]+" cy="[\\d.]+" r="([\\d.]+)"`, 'g'))].map(m => +m[1]);

test('every engine on both maps has its own picture', () => {
  const svgs = all.map(l => locoArt(l));
  for (const [i, svg] of svgs.entries()) assert.match(svg, /^<svg[^>]*viewBox="0 0 200 80"/, all[i].id);
  assert.equal(new Set(svgs).size, all.length, 'all different');
});

// the steam engines with their wheels showing (a streamliner's casing hides them; electrics and diesels have bogies)
const steam = all.filter(l => !LOCO_LOOKS[l.id].special);

test("the engine's wheels follow its Whyte notation: leading, driving, trailing", () => {
  for (const l of steam) {
    const [lead, drv, trail] = l.wheels.split('-').map(n => +n / 2); // one side of the engine
    const svg = locoArt(l);
    assert.deepEqual([count(svg, 'lead'), count(svg, 'drv'), count(svg, 'trail')], [lead, drv, trail], `${l.name} ${l.wheels}`);
  }
});

test('driving wheels are bigger than carrying wheels, and the singles have the biggest of all', () => {
  for (const l of steam) {
    const svg = locoArt(l);
    const drv = Math.min(...radii(svg, 'drv'));
    for (const r of [...radii(svg, 'lead'), ...radii(svg, 'trail')]) assert.ok(r < drv, l.name);
  }
  const drv = id => radii(locoArt(all.find(l => l.id === id)), 'drv')[0];
  assert.ok(drv('ironduke') > drv('dxgoods') && drv('stirling') > drv('gladstone'), '8-foot singles');
  assert.ok(drv('consolidation') < drv('american'), 'a freight engine has small drivers');
});

test('period features: a vertical boiler on the Grasshopper, cowcatchers in America, no cab on the early engines', () => {
  assert.match(locoArt(all.find(l => l.id === 'grasshopper')), /class="vboiler"/);
  for (const id of ['american', 'mogul', 'tenwheeler', 'consolidation']) assert.match(locoArt(all.find(l => l.id === id)), /class="pilot"/, id);
  for (const id of ['planet', 'patentee', 'ironduke', 'dxgoods', 'stirling', 'gladstone']) assert.doesNotMatch(locoArt(all.find(l => l.id === id)), /class="pilot"/, id);
  for (const id of ['planet', 'patentee', 'ironduke', 'grasshopper']) assert.doesNotMatch(locoArt(all.find(l => l.id === id)), /class="cab"/, id);
  for (const id of ['american', 'stirling', 'gladstone']) assert.match(locoArt(all.find(l => l.id === id)), /class="cab"/, id);
  assert.equal(Object.keys(LOCO_LOOKS).length, all.length);
});

test('electrics and diesels stand on bogies, the electrics with a pantograph', () => {
  for (const l of LOCOS_EU.filter(l => l.traction)) {
    const art = locoArt(l), wheels = (art.match(/class="wheel drv"/g) ?? []).length;
    assert.equal(wheels, LOCO_LOOKS[l.id].bogies.reduce((a, b) => a + b, 0), `${l.name}: its bogies' wheels`);
    if (l.traction === 'electric') assert.ok(LOCO_LOOKS[l.id].pantograph, `${l.name}: a pantograph`);
  }
});

test('every steam engine stands on a frame: plates behind the wheels, down from the running board', () => {
  const steam = [...new Set([...LOCOS, ...LOCOS_GB, ...LOCOS_EU])].filter(l => LOCO_LOOKS[l.id].special !== 'modern');
  for (const l of steam) assert.match(locoArt(l), /class="frame-plate"/, l.name);
});
