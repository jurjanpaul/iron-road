// Islands smaller than about a square and a half (the Wadden islands at 12 km a square, say) are no land squares on
// the grid: their outlines are kept, smoothed, to be painted at full detail, and they are left out of the shore
// estimate of the sea squares around them (which made pale specks on the water).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateReal, mapFrame } from '../src/maps/real.js';
import { EU } from '../src/maps/eu.js';
import { T } from '../src/world.js';
import { tileIndex, tileIndexOf } from '../src/grid.js';

const world = generateReal(EU);
const frame = mapFrame(EU);
const ISLANDS = { Texel: [53.06, 4.80], Vlieland: [53.25, 4.97], Terschelling: [53.40, 5.35], Ameland: [53.45, 5.77] };
const inside = (ring, x, y) => { let within = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) within = !within; } return within; };

test('the Wadden islands are kept as outlines, smoothed, with no land squares under them', () => {
  assert.ok(Array.isArray(world.islets) && world.islets.length > 20, `small islands all over (${world.islets?.length})`);
  for (const [name, [lat, lon]] of Object.entries(ISLANDS)) {
    const point = frame.project(lat, lon);
    const ring = world.islets.find(ring => inside(ring, point[0], point[1]));
    assert.ok(ring, `${name} is an islet`);
    assert.ok(ring.length >= 20, `${name}: smoothed (${ring.length} points)`);
    const i = tileIndex(world, Math.floor(point[0]), Math.floor(point[1]));
    assert.equal(world.terrain[i], T.OCEAN, `${name}: no land square`);
  }
});

test('no specks: sea squares around them are not taken for shore', () => {
  for (const [name, [lat, lon]] of Object.entries(ISLANDS)) {
    const [px, py] = frame.project(lat, lon);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = Math.floor(px) + dx, y = Math.floor(py) + dy, i = tileIndex(world, x, y);
      if (world.terrain[i] !== T.OCEAN) continue;
      // (a square next to the mainland is shore all right)
      const nextToLand = [-1, 0, 1].some(ey => [-1, 0, 1].some(ex => world.terrain[tileIndex(world, x + ex, y + ey)] !== T.OCEAN));
      if (nextToLand) continue;
      assert.ok(world.shore[i] <= -0.5 || Math.abs(world.shore[i]) > 3, `${name} ${dx},${dy}: shore ${world.shore[i]}`);
    }
  }
});

test('the mainland is untouched: Amsterdam, Paris and Rome still on land', () => {
  for (const name of ['Amsterdam', 'Paris', 'Rome']) {
    const city = world.cities.find(city => city.name === name);
    assert.ok(city && world.terrain[tileIndexOf(world, city)] !== T.OCEAN, name);
  }
});
