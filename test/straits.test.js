// No train across the sea: an island's land squares never touch the mainland's (or another island's), not even
// diagonally, and named straits within one coastline (the Bosporus, the Dardanelles) are open water; where a railway
// crossed by the map's start (Anglesey, by the Britannia Bridge, in 1900) the land stays joined. New games only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateReal, mapFrame } from '../src/maps/real.js';
import { EU } from '../src/maps/eu.js';
import { GB } from '../src/maps/gb.js';
import { US } from '../src/maps/us.js';
import { NL, NL_SNUG } from '../src/maps/nl.js';
import { isWater } from '../src/world.js';

const now = generateReal(EU, { islets: true, straits: true });
const frame = mapFrame(EU);
const square = ([lat, lon]) => frame.latLonToTile(lat, lon);
const town = (w, name) => w.cities.find(c => c.name === name);
// can track get from a to b over land (squares side by side or diagonal)?
function reach(w, a, b) {
  const seen = new Uint8Array(w.w * w.h), start = a.y * w.w + a.x, goal = b.y * w.w + b.x, todo = [start];
  if (isWater(w.terrain[start]) || isWater(w.terrain[goal])) return false;
  seen[start] = 1;
  while (todo.length) {
    const i = todo.pop();
    if (i === goal) return true;
    const x = i % w.w, y = Math.floor(i / w.w);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy, j = ny * w.w + nx;
      if (nx < 0 || ny < 0 || nx >= w.w || ny >= w.h || seen[j] || isWater(w.terrain[j])) continue;
      seen[j] = 1; todo.push(j);
    }
  }
  return false;
}

test('Sicily: no track to the mainland (the Strait of Messina)', () => {
  assert.equal(reach(now, town(now, 'Palermo'), town(now, 'Naples')), false);
  assert.equal(reach(now, town(now, 'Catania'), town(now, 'Naples')), false);
  assert.ok(reach(now, town(now, 'Palermo'), town(now, 'Catania')), 'across Sicily, yes');
});

test('nor from Zealand to Jutland, nor across the Bosporus', () => {
  assert.equal(reach(now, town(now, 'Copenhagen'), town(now, 'Hamburg')), false);
  assert.equal(reach(now, town(now, 'Constantinople'), square([40.19, 29.06])), false, 'Asia Minor (Bursa)');
  assert.ok(reach(now, town(now, 'Constantinople'), town(now, 'Adrianople')), 'Thrace, yes');
});

test('Anglesey stays joined to Wales (a railway bridge since 1850)', () => {
  assert.ok(reach(now, square([53.28, -4.4]), town(now, 'London')));
});

test('no island touches other land, anywhere (but Anglesey)', () => {
  for (const [name, def] of [['Europe', EU], ['Great Britain', GB], ['the US', US], ['the Netherlands', NL], ['the Netherlands (new games)', NL_SNUG]]) {
    const w = generateReal(def, { islets: true, straits: true });
    assert.ok(Array.isArray(w.coastOf), `${name}: each land square's coast is known`);
    for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
      const i = y * w.w + x;
      if (isWater(w.terrain[i])) continue;
      for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) {
        const nx = x + dx, ny = y + dy, j = ny * w.w + nx;
        if (nx < 0 || nx >= w.w || ny >= w.h || isWater(w.terrain[j])) continue;
        assert.equal(w.coastOf[i], w.coastOf[j], `${name}: ${x},${y} and ${nx},${ny} are on different coasts`);
      }
    }
    for (const c of w.cities) assert.ok(!isWater(w.terrain[c.y * w.w + c.x]), `${name}: ${c.name} on land`);
  }
});

test('saved games keep their map: there, Sicily still touched the mainland', () => {
  const old = generateReal(EU, { islets: true });
  assert.ok(reach(old, town(old, 'Palermo'), town(old, 'Naples')));
});
