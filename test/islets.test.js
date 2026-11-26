// Islands smaller than about a square and a half (the Wadden islands at 12 km a square, say) are no land squares on
// the grid: their outlines are kept, smoothed, to be painted at full detail, and they are left out of the shore
// estimate of the sea squares around them (which made pale specks on the water).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateReal, mapFrame } from '../src/maps/real.js';
import { EU } from '../src/maps/eu.js';
import { T } from '../src/world.js';

const world = generateReal(EU, { islets: true });
const frame = mapFrame(EU);
const ISLANDS = { Texel: [53.06, 4.80], Vlieland: [53.25, 4.97], Terschelling: [53.40, 5.35], Ameland: [53.45, 5.77] };
const inside = (ring, x, y) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

test('the Wadden islands are kept as outlines, smoothed, with no land squares under them', () => {
  assert.ok(Array.isArray(world.islets) && world.islets.length > 20, `small islands all over (${world.islets?.length})`);
  for (const [name, [lat, lon]] of Object.entries(ISLANDS)) {
    const p = frame.project(lat, lon);
    const ring = world.islets.find(r => inside(r, p[0], p[1]));
    assert.ok(ring, `${name} is an islet`);
    assert.ok(ring.length >= 20, `${name}: smoothed (${ring.length} points)`);
    const i = Math.floor(p[1]) * world.w + Math.floor(p[0]);
    assert.equal(world.terrain[i], T.OCEAN, `${name}: no land square`);
  }
});

test('no specks: sea squares around them are not taken for shore', () => {
  for (const [name, [lat, lon]] of Object.entries(ISLANDS)) {
    const [px, py] = frame.project(lat, lon);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = Math.floor(px) + dx, y = Math.floor(py) + dy, i = y * world.w + x;
      if (world.terrain[i] !== T.OCEAN) continue;
      // (a square next to the mainland is shore all right)
      const nextToLand = [-1, 0, 1].some(ey => [-1, 0, 1].some(ex => world.terrain[(y + ey) * world.w + x + ex] !== T.OCEAN));
      if (nextToLand) continue;
      assert.ok(world.shore[i] <= -0.5 || Math.abs(world.shore[i]) > 3, `${name} ${dx},${dy}: shore ${world.shore[i]}`);
    }
  }
});

test('the mainland is untouched: Amsterdam, Paris and Rome still on land', () => {
  for (const name of ['Amsterdam', 'Paris', 'Rome']) {
    const c = world.cities.find(c => c.name === name);
    assert.ok(c && world.terrain[c.y * world.w + c.x] !== T.OCEAN, name);
  }
});

test('saved games from before keep their map exactly: islands as they were', () => {
  const old = generateReal(EU);
  assert.equal(old.islets, undefined);
  const [px, py] = frame.project(...ISLANDS.Texel);
  assert.notEqual(old.terrain[Math.floor(py) * old.w + Math.floor(px)], T.OCEAN, 'Texel a land square, as it was');
});
