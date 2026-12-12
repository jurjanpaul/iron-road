import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOCOS, LOCOS_GB, LOCOS_EU } from '../src/game.js';
import { locoArt, LOCO_LOOKS } from '../src/render/locoart.js';

const all = [...LOCOS, ...LOCOS_GB, ...LOCOS_EU];
const count = (svg, cls) => (svg.match(new RegExp(`class="wheel ${cls}"`, 'g')) ?? []).length;
const radii = (svg, cls) => [...svg.matchAll(new RegExp(`class="wheel ${cls}" cx="[\\d.]+" cy="[\\d.]+" r="([\\d.]+)"`, 'g'))].map(match => +match[1]);

test('every engine on both maps has its own picture', () => {
  const svgs = all.map(loco => locoArt(loco));
  for (const [i, svg] of svgs.entries()) assert.match(svg, /^<svg[^>]*viewBox="0 0 200 80"/, all[i].id);
  assert.equal(new Set(svgs).size, all.length, 'all different');
});

// the steam engines with their wheels showing (a streamliner's casing hides them; electrics and diesels have bogies)
const steam = all.filter(loco => !LOCO_LOOKS[loco.id].special);

test("the engine's wheels follow its Whyte notation: leading, driving, trailing", () => {
  for (const loco of steam) {
    const [lead, drv, trail] = loco.wheels.split('-').map(count => +count / 2); // one side of the engine
    const svg = locoArt(loco);
    assert.deepEqual([count(svg, 'lead'), count(svg, 'drv'), count(svg, 'trail')], [lead, drv, trail], `${loco.name} ${loco.wheels}`);
  }
});

test('driving wheels are bigger than carrying wheels, and the singles have the biggest of all', () => {
  for (const loco of steam) {
    const svg = locoArt(loco);
    const drv = Math.min(...radii(svg, 'drv'));
    for (const radius of [...radii(svg, 'lead'), ...radii(svg, 'trail')]) assert.ok(radius < drv, loco.name);
  }
  const drv = id => radii(locoArt(all.find(loco => loco.id === id)), 'drv')[0];
  assert.ok(drv('ironduke') > drv('dxgoods') && drv('stirling') > drv('gladstone'), '8-foot singles');
  assert.ok(drv('consolidation') < drv('american'), 'a freight engine has small drivers');
});

test('period features: a vertical boiler on the Grasshopper, cowcatchers in America, no cab on the early engines', () => {
  assert.match(locoArt(all.find(loco => loco.id === 'grasshopper')), /class="vboiler"/);
  for (const id of ['american', 'mogul', 'tenwheeler', 'consolidation']) assert.match(locoArt(all.find(loco => loco.id === id)), /class="pilot"/, id);
  for (const id of ['planet', 'patentee', 'ironduke', 'dxgoods', 'stirling', 'gladstone']) assert.doesNotMatch(locoArt(all.find(loco => loco.id === id)), /class="pilot"/, id);
  for (const id of ['planet', 'patentee', 'ironduke', 'grasshopper']) assert.doesNotMatch(locoArt(all.find(loco => loco.id === id)), /class="cab"/, id);
  for (const id of ['american', 'stirling', 'gladstone']) assert.match(locoArt(all.find(loco => loco.id === id)), /class="cab"/, id);
  assert.equal(Object.keys(LOCO_LOOKS).length, all.length);
});

test('electrics and diesels stand on bogies, the electrics with a pantograph', () => {
  for (const loco of LOCOS_EU.filter(loco => loco.traction)) {
    const art = locoArt(loco), wheels = (art.match(/class="wheel drv"/g) ?? []).length;
    assert.equal(wheels, LOCO_LOOKS[loco.id].bogies.reduce((a, b) => a + b, 0), `${loco.name}: its bogies' wheels`);
    if (loco.traction === 'electric') assert.ok(LOCO_LOOKS[loco.id].pantograph, `${loco.name}: a pantograph`);
  }
});

test('every steam engine stands on a frame: plates behind the wheels, down from the running board', () => {
  const steam = [...new Set([...LOCOS, ...LOCOS_GB, ...LOCOS_EU])].filter(loco => LOCO_LOOKS[loco.id].special !== 'modern');
  for (const loco of steam) assert.match(locoArt(loco), /class="frame-plate"/, loco.name);
});

test('an engine set moving: turning wheels, rods driven by the cranks, steam; still by default', () => {
  const american = all.find(loco => loco.id === 'american');
  const still = locoArt(american), moving = locoArt(american, { moving: true });
  assert.doesNotMatch(still, /animation|steam|<style/, 'the train dialog\'s pictures stand still');
  // every wheel turns: 4 bogie + 4 driver + 8 tender wheels, the smaller ones faster
  const spins = [...moving.matchAll(/animation:lw-spin ([\d.]+)s/g)].map(match => +match[1]);
  assert.equal(spins.length, 2 + 2 + 4);
  assert.ok(Math.min(...spins) < Math.max(...spins), 'small wheels turn faster');
  for (const k of ['lw-rod', 'lw-main', 'lw-head', 'lw-puff']) assert.match(moving, new RegExp(`@keyframes ${k}\\{`), k);
  assert.ok((moving.match(/class="steam"/g) ?? []).length >= 4, 'puffs of steam');
  for (const puff of moving.match(/<circle class="steam"[^>]*>/g)) assert.doesNotMatch(puff, /stroke=/, 'soft steam: no outlined puffs');
  assert.equal(count(moving, 'drv'), count(still, 'drv'), 'the same engine');
});

// (a browser drops an animation whose times are not plain seconds, and the engine stands still: no error anywhere)
test('a moving engine\'s animations are valid CSS: name, a time in seconds, timing, an optional delay, infinite', () => {
  const moving = locoArt(all.find(loco => loco.id === 'american'), { moving: true });
  const animations = [...moving.matchAll(/animation:([^;"]+)/g)].map(match => match[1].trim());
  assert.ok(animations.length >= 8, `${animations.length} animations`);
  for (const value of animations) assert.match(value, /^[\w-]+ -?\d+(\.\d+)?s (linear|ease-out) (-?\d+(\.\d+)?s )?infinite$/, value);
});
